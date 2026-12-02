import type { FastifyInstance } from "fastify";
import type { ServerConfig } from "../config.js";
import { ApiError } from "./errors.js";

export function registerAuth(app: FastifyInstance, config: ServerConfig): void {
  if (!config.authToken) return;
  app.addHook("onRequest", async (request) => {
    if (!request.url.startsWith("/api")) return;
    if (request.headers.authorization !== `Bearer ${config.authToken}`) {
      throw new ApiError(401, "unauthorized", "Token de autorización ausente o inválido");
    }
  });
}
