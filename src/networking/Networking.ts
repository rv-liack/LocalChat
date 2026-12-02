import type { KeepAlive, Think } from "@contract/schema";
import type {
  OllamaChatResponse,
  OllamaShowResponse,
  OllamaTagResponse,
} from "../types/ollama";
import { ConnectionError, TimeoutError } from "../types/ollama";
import { Model } from "../models/Model";
import { normalizeUrl } from "../audit/settings";

export interface OllamaHostConfig {
  host: string;
  port: number;
  protocol?: "http" | "https";
}

export function buildBaseUrl(config: OllamaHostConfig): string {
  const proto = config.protocol || "http";
  return `${proto}://${config.host}:${config.port}`;
}

/** Convierte la URL base configurable en la configuración de host usada por el resto de la app. */
export function parseOllamaUrl(raw: string): OllamaHostConfig {
  const normalized = normalizeUrl(raw) ?? "http://localhost:11434";
  const url = new URL(normalized);
  const protocol: "http" | "https" = url.protocol === "https:" ? "https" : "http";
  const port = url.port ? Number(url.port) : protocol === "https" ? 443 : 80;
  return { host: url.hostname, port, protocol };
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
    return await fetch(input, { ...rest, signal });
  } catch (err: unknown) {
    if (rest.signal?.aborted) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new TimeoutError(
        `La solicitud tardó más de ${timeout / 1000}s y fue cancelada. Verifica que el servidor Ollama esté accesible en ${input}`
      );
    }
    throw new ConnectionError(
      `No se pudo conectar con el servidor Ollama en ${input}. Verifica que esté corriendo y que CORS esté configurado (OLLAMA_ORIGINS=*)`,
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
  const result = await testOllamaConnection(config);
  return result.ok;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  models?: Model[];
}

/** Prueba explícita desde el panel de conexiones, con mensajes útiles para el usuario. */
export async function testOllamaConnection(config: OllamaHostConfig): Promise<ConnectionTestResult> {
  try {
    const models = await fetchAvailableModels(config);
    return {
      ok: true,
      message: `Conectado · ${models.length} ${models.length === 1 ? "modelo disponible" : "modelos disponibles"}`,
      models,
    };
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `No se pudo conectar con Ollama en ${buildBaseUrl(config)}. ${detail} Si es un error de CORS, arranca Ollama con OLLAMA_ORIGINS=* (o el origen de esta página).`,
    };
  }
}

export interface ModelMetadata {
  digest: string;
  family: string;
  parameter_size: string;
  quantization: string;
  ollama_version: string;
  capabilities: string[];
  thinkSupport: "supported" | "unsupported" | "unknown";
}

const metadataCache = new Map<string, Promise<ModelMetadata>>();

async function loadModelMetadata(
  config: OllamaHostConfig,
  modelName: string,
  known?: Model
): Promise<ModelMetadata> {
  const baseUrl = buildBaseUrl(config);
  let show: OllamaShowResponse | null = null;
  let ollamaVersion = "";

  try {
    const response = await fetchWithTimeout(`${baseUrl}/api/show`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: modelName }),
      timeout: 5000,
    });
    if (response.ok) show = (await response.json()) as OllamaShowResponse;
  } catch {
    // Sin capacidades: se marca como desconocido, nunca se inventa soporte.
  }

  try {
    const response = await fetchWithTimeout(`${baseUrl}/api/version`, { timeout: 5000 });
    if (response.ok) {
      const data = (await response.json()) as { version?: string };
      ollamaVersion = typeof data.version === "string" ? data.version : "";
    }
  } catch {
    // La versión es opcional en el registro.
  }

  const capabilities = Array.isArray(show?.capabilities)
    ? show.capabilities.filter((c): c is string => typeof c === "string")
    : [];
  const thinkSupport: ModelMetadata["thinkSupport"] =
    capabilities.length === 0
      ? "unknown"
      : capabilities.some((c) => c === "think" || c === "thinking")
        ? "supported"
        : "unsupported";

  return {
    digest: known?.digest ?? "",
    family: show?.details?.family ?? known?.family ?? "",
    parameter_size: show?.details?.parameter_size ?? known?.parameterSize ?? "",
    quantization: show?.details?.quantization_level ?? known?.quantization ?? "",
    ollama_version: ollamaVersion,
    capabilities,
    thinkSupport,
  };
}

/** Cachea por (servidor, modelo) para no repetir /api/show en cada petición. */
export function fetchModelMetadata(
  config: OllamaHostConfig,
  modelName: string,
  known?: Model
): Promise<ModelMetadata> {
  const key = `${buildBaseUrl(config)}|${modelName}`;
  let pending = metadataCache.get(key);
  if (!pending) {
    pending = loadModelMetadata(config, modelName, known);
    metadataCache.set(key, pending);
    void pending.then(
      () => {},
      () => metadataCache.delete(key)
    );
  }
  return pending;
}

export interface ChatRequestOptions {
  think?: Think;
  keep_alive?: KeepAlive;
  options?: Record<string, unknown>;
}

export interface ChatResult {
  content: string;
  thinking: string | null;
  done: boolean;
  doneReason: string | null;
  chunks: number;
  ttftMs: number;
  thinkingMs: number | null;
  startedAtMs: number;
  endedAtMs: number;
  finalChunk: OllamaChatResponse | null;
}

/** Error con el estado parcial del streaming: permite registrar métricas aunque falle o se cancele. */
export class StreamFailure extends Error {
  readonly name = "StreamFailure";
  readonly result: ChatResult;
  constructor(result: ChatResult, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.result = result;
  }
}

/**
 * Igual que sendChatMessage, pero conserva el chunk final y mide cliente y servidor.
 * Nunca lanza un error sin antes adjuntar las métricas parciales.
 */
export async function sendChatMessageWithMetrics(
  config: OllamaHostConfig,
  modelName: string,
  messages: { role: string; content: string }[],
  requestOptions: ChatRequestOptions,
  onToken: (text: string) => void,
  onThinking?: (text: string) => void,
  signal?: AbortSignal
): Promise<ChatResult> {
  const baseUrl = buildBaseUrl(config);
  const payload: Record<string, unknown> = {
    model: modelName,
    messages,
    stream: true,
  };
  if (requestOptions.think != null) payload.think = requestOptions.think;
  if (requestOptions.keep_alive != null) payload.keep_alive = requestOptions.keep_alive;
  if (requestOptions.options && Object.keys(requestOptions.options).length > 0) {
    payload.options = requestOptions.options;
  }

  const startedAtMs = performance.now();
  const state = {
    content: "",
    thinking: "",
    chunks: 0,
    firstContentAt: null as number | null,
    firstThinkingAt: null as number | null,
    finalChunk: null as OllamaChatResponse | null,
  };
  const makeResult = (): ChatResult => {
    const endedAtMs = performance.now();
    const firstAt = state.firstContentAt ?? state.firstThinkingAt;
    let thinkingMs: number | null = null;
    if (state.firstThinkingAt !== null) {
      thinkingMs = Math.max(
        0,
        (state.firstContentAt ?? endedAtMs) - state.firstThinkingAt
      );
    }
    return {
      content: state.content,
      thinking: state.thinking.length > 0 ? state.thinking : null,
      done: state.finalChunk?.done === true,
      doneReason: state.finalChunk?.done_reason ?? null,
      chunks: state.chunks,
      ttftMs: firstAt === null ? 0 : Math.max(0, firstAt - startedAtMs),
      thinkingMs,
      startedAtMs,
      endedAtMs,
      finalChunk: state.finalChunk,
    };
  };

  try {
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
    if (!reader) throw new ConnectionError("El cuerpo de la respuesta no es legible");

    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let chunk: OllamaChatResponse;
        try {
          chunk = JSON.parse(trimmed) as OllamaChatResponse;
        } catch {
          continue;
        }
        state.chunks += 1;
        const now = performance.now();
        if (typeof chunk.message?.thinking === "string" && chunk.message.thinking.length > 0) {
          state.thinking += chunk.message.thinking;
          if (state.firstThinkingAt === null) state.firstThinkingAt = now;
          onThinking?.(chunk.message.thinking);
        }
        if (typeof chunk.message?.content === "string" && chunk.message.content.length > 0) {
          state.content += chunk.message.content;
          if (state.firstContentAt === null) state.firstContentAt = now;
          onToken(chunk.message.content);
        }
        if (chunk.done) state.finalChunk = chunk;
      }
    }
    const trailing = buffer.trim();
    if (trailing) {
      try {
        const chunk = JSON.parse(trailing) as OllamaChatResponse;
        state.chunks += 1;
        if (chunk.done) state.finalChunk = chunk;
      } catch {
        // Última línea incompleta: se descarta.
      }
    }
    return makeResult();
  } catch (error: unknown) {
    throw new StreamFailure(makeResult(), error);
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
        // Se omiten líneas mal formadas sin interrumpir el streaming.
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
