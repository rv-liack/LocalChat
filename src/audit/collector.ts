import { HealthSchema, SCHEMA_VERSION, type Health } from "@contract/schema";
import { normalizeUrl } from "./settings";

export type ConnectionTest =
  | { ok: true; message: string; health: Health }
  | { ok: false; message: string };

export function collectorHeaders(token: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const trimmed = token.trim();
  if (trimmed) headers.Authorization = `Bearer ${trimmed}`;
  return headers;
}

export async function testCollectorConnection(url: string, token: string): Promise<ConnectionTest> {
  const normalized = normalizeUrl(url);
  if (!normalized) {
    return { ok: false, message: "Introduce una URL válida (http://host:puerto o https://host:puerto)." };
  }
  if (window.location.protocol === "https:" && normalized.startsWith("http://")) {
    return {
      ok: false,
      message:
        "Contenido mixto: la página se sirve por HTTPS y el colector por HTTP. El navegador bloqueará la petición; usa HTTPS en el colector o sirve la página por HTTP.",
    };
  }

  try {
    const response = await fetch(`${normalized}/health`, {
      headers: collectorHeaders(token),
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 401) {
      return {
        ok: false,
        message: "El colector exige autenticación. Introduce el token correcto (Authorization: Bearer).",
      };
    }
    if (!response.ok) {
      return { ok: false, message: `El colector respondió ${response.status} ${response.statusText}.` };
    }
    const parsed = HealthSchema.safeParse(await response.json());
    if (!parsed.success) {
      return { ok: false, message: "El colector no devuelve un /health compatible con este cliente." };
    }
    const health = parsed.data;
    if (!health.schema_versions_supported.includes(SCHEMA_VERSION)) {
      return {
        ok: false,
        message: `Versión de esquema incompatible: el servidor admite [${health.schema_versions_supported.join(", ")}] y el cliente usa ${SCHEMA_VERSION}.`,
      };
    }
    if (health.auth_required && !token.trim()) {
      return { ok: false, message: "El colector exige token Bearer; introdúcelo en la configuración." };
    }
    return {
      ok: true,
      message: `Conectado · ${health.interactions_count} interacciones almacenadas · versión ${health.server_version}`,
      health,
    };
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    if (error instanceof TypeError) {
      return {
        ok: false,
        message: `No se pudo contactar con el colector (${detail}). Revisa la URL, el firewall y CORS_ORIGINS en el servidor.`,
      };
    }
    return { ok: false, message: `No se pudo contactar con el colector: ${detail}` };
  }
}
