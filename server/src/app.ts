import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import type { ServerConfig } from "./config.js";
import { registerAuth } from "./plugins/auth.js";
import { registerErrors } from "./plugins/errors.js";
import { registerExport } from "./routes/export.js";
import { registerHealth } from "./routes/health.js";
import { registerInteractionRoutes } from "./routes/interactions.js";
import { registerStats } from "./routes/stats.js";
import { FileStore } from "./storage/fileStore.js";

/** Construye la aplicación sin abrir puertos: apta para fastify.inject en pruebas. */
export async function buildApp(config: ServerConfig): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: config.logLevel },
    bodyLimit: config.bodyLimitBytes,
  });

  await app.register(cors, {
    origin: config.corsOrigins,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  registerErrors(app);
  registerAuth(app, config);

  const store = new FileStore(config.dataDir, (message) => app.log.warn(message));
  await store.init();

  registerHealth(app, store, config);
  registerInteractionRoutes(app, store);
  registerStats(app, store);
  registerExport(app, store);

  return app;
}
