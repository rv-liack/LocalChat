import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  FeedbackSchema,
  InteractionSchema,
  OutcomeSchema,
  SUPPORTED_SCHEMA_VERSIONS,
  TabOriginSchema,
} from "../../../contract/schema.js";
import { ApiError } from "../plugins/errors.js";
import type { InteractionStore } from "../storage/store.js";

const UUID = z.uuid();

const ListQuerySchema = z.object({
  model: z.string().optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  outcome: OutcomeSchema.optional(),
  min_rating: z.coerce.number().int().min(1).max(5).optional(),
  max_rating: z.coerce.number().int().min(1).max(5).optional(),
  has_feedback: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),
  tab_origin: TabOriginSchema.optional(),
  session_id: z.string().optional(),
  conversation_id: z.string().optional(),
  q: z.string().optional(),
  sort: z.enum(["created_at", "tokens_per_s", "wall_clock_ms"]).default("created_at"),
  order: z.enum(["asc", "desc"]).default("desc"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

function requireUuid(raw: string): string {
  const parsed = UUID.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(422, "validation_error", "El identificador debe ser un UUID", [
      { path: "id", message: "Se esperaba un UUID válido" },
    ]);
  }
  return parsed.data;
}

export function registerInteractionRoutes(app: FastifyInstance, store: InteractionStore): void {
  app.post("/api/interactions", async (request, reply) => {
    const probe = z.object({ schema_version: z.number() }).safeParse(request.body);
    if (probe.success && !SUPPORTED_SCHEMA_VERSIONS.includes(probe.data.schema_version)) {
      throw new ApiError(422, "unsupported_schema_version", "Versión de esquema no soportada");
    }
    const interaction = InteractionSchema.parse(request.body);
    const { created } = await store.upsert(interaction);
    return reply.status(created ? 201 : 200).send({
      id: interaction.interaction_id,
      created,
      received_at: new Date().toISOString(),
    });
  });

  app.patch("/api/interactions/:id/feedback", async (request) => {
    const id = requireUuid(String((request.params as { id: string }).id));
    const feedback = FeedbackSchema.parse(request.body);
    const stored = await store.patchFeedback(id, feedback);
    if (!stored) {
      throw new ApiError(404, "interaction_not_found", "No existe la interacción indicada");
    }
    return { id, feedback: stored };
  });

  app.get("/api/interactions", async (request) => {
    const query = ListQuerySchema.parse(request.query);
    const result = await store.query({
      model: query.model,
      from: query.from,
      to: query.to,
      outcome: query.outcome,
      minRating: query.min_rating,
      maxRating: query.max_rating,
      hasFeedback: query.has_feedback,
      tabOrigin: query.tab_origin,
      sessionId: query.session_id,
      conversationId: query.conversation_id,
      q: query.q,
      sort: query.sort,
      order: query.order,
      limit: query.limit,
      offset: query.offset,
    });
    return { ...result, limit: query.limit, offset: query.offset };
  });

  app.get("/api/interactions/:id", async (request) => {
    const id = requireUuid(String((request.params as { id: string }).id));
    const interaction = await store.get(id);
    if (!interaction) throw new ApiError(404, "not_found", "No existe la interacción indicada");
    return interaction;
  });

  app.delete("/api/interactions/:id", async (request, reply) => {
    const id = requireUuid(String((request.params as { id: string }).id));
    if (!(await store.remove(id))) {
      throw new ApiError(404, "interaction_not_found", "No existe la interacción indicada");
    }
    return reply.status(204).send();
  });
}
