import { afterEach, describe, expect, it, vi } from "vitest";
import { buildInteraction } from "../audit/recorder";
import { DEFAULT_PARAMS } from "../audit/settings";
import { sendChatMessageWithMetrics } from "../networking/Networking";
import type { OllamaChatResponse } from "../types/ollama";

const config = { host: "127.0.0.1", port: 11434 };

function chunk(partial: Partial<OllamaChatResponse>): string {
  return JSON.stringify({
    model: "modelo:prueba",
    created_at: "2026-01-15T10:30:00.000Z",
    message: { role: "assistant", content: "" },
    done: false,
    ...partial,
  }) + "\n";
}

function mockStream(lines: string[]): void {
  const encoder = new TextEncoder();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            for (const line of lines) controller.enqueue(encoder.encode(line));
            controller.close();
          },
        }),
        { status: 200, headers: { "Content-Type": "application/x-ndjson" } }
      )
    )
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("captura de métricas", () => {
  it("lee el chunk final y calcula tokens/s y duraciones", async () => {
    mockStream([
      chunk({ message: { role: "assistant", content: "Hola" } }),
      chunk({ message: { role: "assistant", content: " mundo" } }),
      chunk({
        message: { role: "assistant", content: "" },
        done: true,
        done_reason: "stop",
        total_duration: 2e9,
        load_duration: 1e8,
        prompt_eval_count: 10,
        prompt_eval_duration: 1e9,
        eval_count: 5,
        eval_duration: 5e8,
      }),
    ]);

    const result = await sendChatMessageWithMetrics(config, "modelo:prueba", [], {}, () => {});
    expect(result.content).toBe("Hola mundo");
    expect(result.chunks).toBe(3);
    expect(result.done).toBe(true);

    const interaction = buildInteraction({
      tabOrigin: "lab",
      browserSessionId: "22222222-2222-4222-8222-222222222222",
      conversationId: "33333333-3333-4333-8333-333333333333",
      modelName: "modelo:prueba",
      metadata: null,
      hardwareNotes: "",
      params: DEFAULT_PARAMS,
      turnIndex: 0,
      parentInteractionId: null,
      messagesSent: [{ role: "user", content: "Hola mundo" }],
      userPrompt: "Hola mundo",
      requestOptions: {},
      result,
    });
    expect(interaction).not.toBeNull();
    if (!interaction) return;
    expect(interaction.metrics.total_duration_ms).toBe(2000);
    expect(interaction.metrics.load_duration_ms).toBe(100);
    expect(interaction.metrics.tokens_per_s).toBe(10);
    expect(interaction.metrics.prompt_tokens_per_s).toBe(10);
    expect(interaction.metrics.chunks).toBe(3);
    expect(interaction.metrics.prompt_chars).toBe("Hola mundo".length);
    expect(interaction.response.done_reason).toBe("stop");
  });

  it("guarda null en tasas cuando falta el conteo o hay división por cero", async () => {
    mockStream([
      chunk({
        done: true,
        prompt_eval_duration: 0,
        eval_count: 0,
        eval_duration: 0,
      }),
    ]);
    const result = await sendChatMessageWithMetrics(config, "modelo:prueba", [], {}, () => {});
    const interaction = buildInteraction({
      tabOrigin: "chat",
      browserSessionId: "22222222-2222-4222-8222-222222222222",
      conversationId: "33333333-3333-4333-8333-333333333333",
      modelName: "modelo:prueba",
      metadata: null,
      hardwareNotes: "",
      params: DEFAULT_PARAMS,
      turnIndex: 0,
      parentInteractionId: null,
      messagesSent: [{ role: "user", content: "prueba" }],
      userPrompt: "prueba",
      requestOptions: {},
      result,
    });
    expect(interaction?.metrics.tokens_per_s).toBeNull();
    expect(interaction?.metrics.prompt_tokens_per_s).toBeNull();
  });

  it("registra el error con métricas parciales cuando falla la petición", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("sin modelo", { status: 404 })));
    let partial: Awaited<ReturnType<typeof sendChatMessageWithMetrics>> | undefined;
    try {
      await sendChatMessageWithMetrics(config, "modelo:prueba", [], {}, () => {});
    } catch (error: unknown) {
      if (error instanceof Error && "result" in error) {
        partial = (error as Error & { result: typeof partial }).result;
      }
    }
    expect(partial?.chunks).toBe(0);
    expect(partial?.content).toBe("");

    const interaction = buildInteraction({
      tabOrigin: "chat",
      browserSessionId: "22222222-2222-4222-8222-222222222222",
      conversationId: "33333333-3333-4333-8333-333333333333",
      modelName: "modelo:prueba",
      metadata: null,
      hardwareNotes: "",
      params: DEFAULT_PARAMS,
      turnIndex: 0,
      parentInteractionId: null,
      messagesSent: [{ role: "user", content: "prueba" }],
      userPrompt: "prueba",
      requestOptions: {},
      error: "404 Not Found",
    });
    expect(interaction?.response.error).toBe("404 Not Found");
  });
});
