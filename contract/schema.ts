import { z } from "zod";

/** Única fuente de verdad del contrato, compartida por la página y el servidor. */

export const SCHEMA_VERSION = 1;
export const SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [SCHEMA_VERSION];

export const RoleSchema = z.enum(["system", "user", "assistant"]);
export const TabOriginSchema = z.enum(["chat", "lab"]);
export const ThinkSchema = z.union([z.boolean(), z.enum(["low", "medium", "high"])]).nullable();
export const KeepAliveSchema = z.union([z.string(), z.number()]).nullable();

export const MessageSchema = z.object({
  role: RoleSchema,
  content: z.string(),
});

export const ModelInfoSchema = z.object({
  name: z.string(),
  digest: z.string(),
  family: z.string(),
  parameter_size: z.string(),
  quantization: z.string(),
  ollama_version: z.string(),
  capabilities: z.array(z.string()),
});

export const RequestSchema = z.object({
  system_prompt: z.string(),
  messages_sent: z.array(MessageSchema),
  user_prompt: z.string(),
  think: ThinkSchema,
  keep_alive: KeepAliveSchema,
  options: z.record(z.string(), z.json()),
});

export const ResponseSchema = z.object({
  content: z.string(),
  thinking: z.string().nullable(),
  done_reason: z.string().nullable(),
  error: z.string().nullable(),
});

export const MetricsSchema = z.object({
  total_duration_ms: z.number().finite().nonnegative(),
  load_duration_ms: z.number().finite().nonnegative(),
  prompt_eval_count: z.number().finite().nonnegative(),
  prompt_eval_duration_ms: z.number().finite().nonnegative(),
  prompt_tokens_per_s: z.number().finite().nonnegative().nullable(),
  eval_count: z.number().finite().nonnegative(),
  eval_duration_ms: z.number().finite().nonnegative(),
  tokens_per_s: z.number().finite().nonnegative().nullable(),
  ttft_ms: z.number().finite().nonnegative(),
  wall_clock_ms: z.number().finite().nonnegative(),
  chunks: z.number().int().nonnegative(),
  prompt_chars: z.number().int().nonnegative(),
  response_chars: z.number().int().nonnegative(),
  thinking_chars: z.number().int().nonnegative().nullable(),
  thinking_ms: z.number().finite().nonnegative().nullable(),
  thinking_tokens_estimated: z.number().int().nonnegative().nullable(),
});

export const OutcomeSchema = z.enum(["satisfactory", "partial", "unsatisfactory"]);
export const ReasonSchema = z.enum([
  "incorrect",
  "incomplete",
  "hallucinated",
  "ignored_instructions",
  "bad_format",
  "wrong_tone_or_language",
  "too_slow",
  "too_long",
  "too_short",
  "other",
]);
export const WouldUseAsIsSchema = z.enum(["yes", "with_changes", "no"]);
export const TaskCategorySchema = z.enum([
  "code",
  "reasoning",
  "summarization",
  "translation",
  "qa",
  "creative",
  "other",
]);

/**
 * Feedback. `updated_at` lo añade el servidor al guardar; el cliente nunca lo envía.
 * Los enums están en inglés (estables); la UI los traduce.
 */
export const FeedbackSchema = z
  .object({
    outcome: OutcomeSchema.nullable().optional(),
    rating: z.int().min(1).max(5).nullable().optional(),
    reasons: z.array(ReasonSchema).optional(),
    would_use_as_is: WouldUseAsIsSchema.nullable().optional(),
    corrected_response: z.string().nullable().optional(),
    task_category: TaskCategorySchema.nullable().optional(),
    comment: z.string().nullable().optional(),
    submitted_at: z.iso.datetime(),
    updated_at: z.iso.datetime().optional(),
  })
  .superRefine((value, ctx) => {
    const hasValue =
      value.outcome != null ||
      value.rating != null ||
      (value.reasons?.length ?? 0) > 0 ||
      value.would_use_as_is != null ||
      value.corrected_response != null ||
      value.task_category != null ||
      value.comment != null;
    if (!hasValue) {
      ctx.addIssue({
        code: "custom",
        message: "Debe aportar al menos un campo de valoración además de submitted_at",
        path: [],
      });
    }
  });

export const InteractionSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  interaction_id: z.uuid(),
  session_id: z.uuid(),
  conversation_id: z.uuid(),
  turn_index: z.int().nonnegative(),
  parent_interaction_id: z.uuid().nullable(),
  created_at: z.iso.datetime(),
  tab_origin: TabOriginSchema,
  model: ModelInfoSchema,
  hardware_notes: z.string(),
  request: RequestSchema,
  response: ResponseSchema,
  metrics: MetricsSchema,
  feedback: FeedbackSchema.nullable(),
});

export const ErrorCodeSchema = z.enum([
  "unauthorized",
  "not_found",
  "interaction_not_found",
  "payload_too_large",
  "validation_error",
  "unsupported_schema_version",
  "internal_error",
]);

export const ApiErrorSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

export const HealthSchema = z.object({
  status: z.literal("ok"),
  server_version: z.string(),
  schema_versions_supported: z.array(z.number()),
  auth_required: z.boolean(),
  interactions_count: z.number().int().nonnegative(),
  time: z.iso.datetime(),
});

export type Role = z.infer<typeof RoleSchema>;
export type TabOrigin = z.infer<typeof TabOriginSchema>;
export type Think = z.infer<typeof ThinkSchema>;
export type KeepAlive = z.infer<typeof KeepAliveSchema>;
export type Message = z.infer<typeof MessageSchema>;
export type ModelInfo = z.infer<typeof ModelInfoSchema>;
export type InteractionRequest = z.infer<typeof RequestSchema>;
export type InteractionResponse = z.infer<typeof ResponseSchema>;
export type InteractionMetrics = z.infer<typeof MetricsSchema>;
export type Outcome = z.infer<typeof OutcomeSchema>;
export type Reason = z.infer<typeof ReasonSchema>;
export type WouldUseAsIs = z.infer<typeof WouldUseAsIsSchema>;
export type TaskCategory = z.infer<typeof TaskCategorySchema>;
export type Feedback = z.infer<typeof FeedbackSchema>;
export type Interaction = z.infer<typeof InteractionSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
export type Health = z.infer<typeof HealthSchema>;
