import { Readable } from "node:stream";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { exportLines } from "../services/exporters.js";
import type { InteractionStore } from "../storage/store.js";
import { NDJSON_CONTENT_TYPE } from "../utils/ndjson.js";

const ExportQuerySchema = z.object({
  format: z.enum(["raw", "sft", "dpo"]),
  min_rating: z.coerce.number().int().min(1).max(5).default(4),
  model: z.string().optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  include_thinking: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  dry_run: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

export function registerExport(app: FastifyInstance, store: InteractionStore): void {
  app.get("/api/export", async (request, reply) => {
    const query = ExportQuerySchema.parse(request.query);
    let interactions = await store.all();
    if (query.model) interactions = interactions.filter((i) => i.model.name === query.model);
    if (query.from) interactions = interactions.filter((i) => i.created_at >= (query.from as string));
    if (query.to) interactions = interactions.filter((i) => i.created_at <= (query.to as string));

    const lines = exportLines(query.format, interactions, query.min_rating, query.include_thinking);
    if (query.dry_run) return { count: lines.length };

    const date = new Date().toISOString().slice(0, 10);
    reply.header("Content-Type", NDJSON_CONTENT_TYPE);
    reply.header("Content-Disposition", `attachment; filename="localchat-${query.format}-${date}.jsonl"`);
    reply.header("X-Record-Count", String(lines.length));
    return reply.send(Readable.from(lines));
  });
}
