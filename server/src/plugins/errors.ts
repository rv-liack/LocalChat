import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";

export interface ErrorDetail {
  path: string;
  message: string;
}

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: ErrorDetail[];

  constructor(statusCode: number, code: string, message: string, details?: ErrorDetail[]) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join(".") : "(raíz)",
    message: issue.message,
  }));
}

export function registerErrors(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      const body: Record<string, unknown> = {
        code: error.code,
        message: error.message,
      };
      if (error.details) body.details = error.details;
      return reply.status(error.statusCode).send({ error: body });
    }
    if (error instanceof ZodError) {
      return reply.status(422).send({
        error: {
          code: "validation_error",
          message: "El cuerpo o los parámetros no son válidos",
          details: zodDetails(error),
        },
      });
    }
    const code = (error as { code?: string }).code;
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode === 413 || code === "FST_ERR_CTP_BODY_TOO_LARGE") {
      return reply.status(413).send({
        error: { code: "payload_too_large", message: "El cuerpo de la petición supera el límite permitido" },
      });
    }
    request.log.error(error);
    return reply.status(500).send({
      error: { code: "internal_error", message: "Error interno del servidor" },
    });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({ error: { code: "not_found", message: "Recurso no encontrado" } })
  );
}
