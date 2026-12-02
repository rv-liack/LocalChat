import { InteractionSchema, type Interaction, type Message, type TabOrigin } from "@contract/schema";
import type { ChatRequestOptions, ChatResult, ModelMetadata } from "../networking/Networking";
import type { ModelParams } from "./settings";

export interface RecordInput {
  tabOrigin: TabOrigin;
  browserSessionId: string;
  conversationId: string;
  modelName: string;
  metadata: ModelMetadata | null;
  hardwareNotes: string;
  params: ModelParams;
  turnIndex: number;
  parentInteractionId: string | null;
  messagesSent: Message[];
  userPrompt: string;
  requestOptions: ChatRequestOptions;
  result?: ChatResult;
  error?: string | null;
}

function nsToMs(ns: number | undefined): number {
  return typeof ns === "number" && Number.isFinite(ns) ? ns / 1e6 : 0;
}

function rate(count: number | undefined, durationNs: number | undefined): number | null {
  if (typeof count !== "number" || count <= 0) return null;
  if (typeof durationNs !== "number" || durationNs <= 0) return null;
  return count / (durationNs / 1e9);
}

/** Construye y valida el JSON de una interacción. Nunca lanza: el chat no depende del registro. */
export function buildInteraction(input: RecordInput): Interaction | null {
  const finalChunk = input.result?.finalChunk ?? null;
  const content = input.result?.content ?? "";
  const thinking = input.result?.thinking ?? null;
  const startedAtMs = input.result?.startedAtMs ?? 0;
  const endedAtMs = input.result?.endedAtMs ?? 0;
  const wallClockMs = startedAtMs > 0 ? Math.max(0, endedAtMs - startedAtMs) : 0;

  const candidate = {
    schema_version: 1 as const,
    interaction_id: crypto.randomUUID(),
    session_id: input.browserSessionId,
    conversation_id: input.conversationId,
    turn_index: input.turnIndex,
    parent_interaction_id: input.parentInteractionId,
    created_at: new Date().toISOString(),
    tab_origin: input.tabOrigin,
    model: {
      name: input.modelName,
      digest: input.metadata?.digest ?? "",
      family: input.metadata?.family ?? "",
      parameter_size: input.metadata?.parameter_size ?? "",
      quantization: input.metadata?.quantization ?? "",
      ollama_version: input.metadata?.ollama_version ?? "",
      capabilities: input.metadata?.capabilities ?? [],
    },
    hardware_notes: input.hardwareNotes,
    request: {
      system_prompt: input.params.system_prompt,
      messages_sent: input.messagesSent,
      user_prompt: input.userPrompt,
      think: input.requestOptions.think ?? null,
      keep_alive: input.requestOptions.keep_alive ?? null,
      options: input.requestOptions.options ?? {},
    },
    response: {
      content,
      thinking,
      done_reason: input.result?.doneReason ?? null,
      error: input.error ?? null,
    },
    metrics: {
      total_duration_ms: nsToMs(finalChunk?.total_duration),
      load_duration_ms: nsToMs(finalChunk?.load_duration),
      prompt_eval_count: finalChunk?.prompt_eval_count ?? 0,
      prompt_eval_duration_ms: nsToMs(finalChunk?.prompt_eval_duration),
      prompt_tokens_per_s: rate(finalChunk?.prompt_eval_count, finalChunk?.prompt_eval_duration),
      eval_count: finalChunk?.eval_count ?? 0,
      eval_duration_ms: nsToMs(finalChunk?.eval_duration),
      tokens_per_s: rate(finalChunk?.eval_count, finalChunk?.eval_duration),
      ttft_ms: input.result?.ttftMs ?? 0,
      wall_clock_ms: wallClockMs,
      chunks: input.result?.chunks ?? 0,
      prompt_chars: input.userPrompt.length,
      response_chars: content.length,
      thinking_chars: thinking !== null ? thinking.length : null,
      thinking_ms: input.result?.thinkingMs ?? null,
      thinking_tokens_estimated:
        thinking !== null ? Math.max(1, Math.round(thinking.length / 4)) : null,
    },
    feedback: null,
  };

  const parsed = InteractionSchema.safeParse(candidate);
  if (!parsed.success) {
    console.warn("No se pudo registrar la interacción:", parsed.error.issues);
    return null;
  }
  return parsed.data;
}
