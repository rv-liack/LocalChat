import type { FastifyInstance } from "fastify";
import { SUPPORTED_SCHEMA_VERSIONS } from "../../../contract/schema.js";
import type { ServerConfig } from "../config.js";
import type { InteractionStore } from "../storage/store.js";

export function registerHealth(
  app: FastifyInstance,
  store: InteractionStore,
  config: ServerConfig
): void {
  app.get("/health", async () => ({
    status: "ok" as const,
    server_version: "1.0.0",
    schema_versions_supported: [...SUPPORTED_SCHEMA_VERSIONS],
    auth_required: config.authToken.length > 0,
    interactions_count: store.count(),
    time: new Date().toISOString(),
  }));
}
