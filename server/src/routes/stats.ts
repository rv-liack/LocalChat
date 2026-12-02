import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { computeStats } from "../services/stats.js";
import type { InteractionStore } from "../storage/store.js";

const StatsQuerySchema = z.object({
  group_by: z.enum(["model", "session"]).default("model"),
  model: z.string().optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  session_id: z.string().optional(),
});

export function registerStats(app: FastifyInstance, store: InteractionStore): void {
  app.get("/api/stats", async (request) => {
    const query = StatsQuerySchema.parse(request.query);
    let interactions = await store.all();
    if (query.model) interactions = interactions.filter((i) => i.model.name === query.model);
    if (query.from) interactions = interactions.filter((i) => i.created_at >= (query.from as string));
    if (query.to) interactions = interactions.filter((i) => i.created_at <= (query.to as string));
    if (query.session_id) {
      interactions = interactions.filter((i) => i.session_id === query.session_id);
    }
    return computeStats(interactions, query.group_by);
  });
}
