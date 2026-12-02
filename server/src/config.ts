import { resolve } from "node:path";

export interface ServerConfig {
  host: string;
  port: number;
  dataDir: string;
  authToken: string;
  corsOrigins: string[];
  bodyLimitBytes: number;
  logLevel: string;
}

function intEnv(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} debe ser un entero positivo (recibido: ${raw})`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const corsRaw = (env.CORS_ORIGINS ?? "*").trim();
  const corsOrigins =
    corsRaw === "*" || corsRaw === ""
      ? ["*"]
      : corsRaw.split(",").map((origin) => origin.trim()).filter(Boolean);
  return {
    host: (env.HOST ?? "0.0.0.0").trim() || "0.0.0.0",
    port: intEnv("PORT", env.PORT, 8787),
    dataDir: resolve(process.cwd(), (env.DATA_DIR ?? "./data").trim() || "./data"),
    authToken: (env.AUTH_TOKEN ?? "").trim(),
    corsOrigins,
    bodyLimitBytes: intEnv("BODY_LIMIT_BYTES", env.BODY_LIMIT_BYTES, 2097152),
    logLevel: (env.LOG_LEVEL ?? "info").trim() || "info",
  };
}

/** Aviso de seguridad cuando el servidor queda expuesto sin autenticación ni CORS restrictivo. */
export function securityWarning(config: ServerConfig): string | null {
  if (config.host === "127.0.0.1" || config.authToken) return null;
  if (!config.corsOrigins.includes("*")) return null;
  return "HOST no es 127.0.0.1, AUTH_TOKEN está vacío y CORS_ORIGINS=*. Cualquier equipo de la LAN podría enviar y leer datos: configura AUTH_TOKEN y una lista de orígenes.";
}
