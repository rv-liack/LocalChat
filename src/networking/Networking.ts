import type { OllamaTagResponse, OllamaChatResponse } from "../types/ollama";
import { ConnectionError, TimeoutError } from "../types/ollama";
import { Model } from "../models/Model";

export interface OllamaHostConfig {
  host: string;
  port: number;
  protocol?: "http" | "https";
}

export function buildBaseUrl(config: OllamaHostConfig): string {
  const proto = config.protocol || "http";
  return `${proto}://${config.host}:${config.port}`;
}

async function fetchWithTimeout(
  input: RequestInfo,
  init: RequestInit & { timeout?: number } = {}
): Promise<Response> {
  const { timeout = 10000, ...rest } = init;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (timeout) {
    timer = setTimeout(() => controller.abort(), timeout);
  }
  const signal = rest.signal
    ? combineSignals(rest.signal, controller.signal)
    : controller.signal;

  try {
    const response = await fetch(input, { ...rest, signal });
    return response;
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new TimeoutError(
        `La solicitud tardÃ³ mÃ¡s de ${timeout / 1000}s y fue cancelada. Verifica que el servidor Ollama estÃ© accesible en ${input}`
      );
    }
    throw new ConnectionError(
      `No se pudo conectar con el servidor Ollama en ${input}. Verifica que el servidor estÃ© corriendo y que CORS estÃ© configurado (OLLAMA_ORIGINS=*)`,
      err
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function combineSignals(...signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      return controller.signal;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), {
      once: true,
    });
  }
  return controller.signal;
}

export async function fetchAvailableModels(config: OllamaHostConfig): Promise<Model[]> {
  const baseUrl = buildBaseUrl(config);
  const response = await fetchWithTimeout(`${baseUrl}/api/tags`, { timeout: 5000 });

  if (!response.ok) {
    throw new ConnectionError(
      `Error al obtener modelos: ${response.status} ${response.statusText}`
    );
  }

  const data = (await response.json()) as OllamaTagResponse;
  return data.models.map((m) => Model.fromApiResponse(m));
}

export async function checkConnection(config: OllamaHostConfig): Promise<boolean> {
  try {
    const models = await fetchAvailableModels(config);
    return Array.isArray(models);
  } catch {
    return false;
  }
}

export async function sendChatMessage(
  config: OllamaHostConfig,
  modelName: string,
  messages: { role: string; content: string }[],
  onToken: (partialText: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const baseUrl = buildBaseUrl(config);
  const payload = { model: modelName, messages, stream: true };

  const response = await fetchWithTimeout(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
    timeout: 0,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new ConnectionError(
      `Error en chat: ${response.status} ${response.statusText}. ${text}`
    );
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new ConnectionError("El cuerpo de la respuesta no es legible");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const chunk = JSON.parse(trimmed) as OllamaChatResponse;
        if (chunk.message?.content) {
          fullText += chunk.message.content;
          onToken(chunk.message.content);
        }
      } catch {
        // skip malformed lines
      }
    }
  }

  return fullText;
}

export async function sendChatMessageOnce(
  config: OllamaHostConfig,
  modelName: string,
  messages: { role: string; content: string }[]
): Promise<string> {
  const baseUrl = buildBaseUrl(config);
  const payload = { model: modelName, messages, stream: false };

  const response = await fetchWithTimeout(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    timeout: 60000,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new ConnectionError(
      `Error en chat: ${response.status} ${response.statusText}. ${text}`
    );
  }

  const data = (await response.json()) as OllamaChatResponse;
  return data.message?.content || "";
}
