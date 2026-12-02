import type { KeepAlive, Think } from "@contract/schema";

/** Parámetros enviados en cada petición, tanto desde Chat como desde Pruebas / Entrenamiento. */
export interface ModelParams {
  think: Think;
  num_ctx: number;
  temperature: number;
  top_p: number;
  top_k: number;
  min_p: number;
  repeat_penalty: number;
  seed: number;
  num_predict: number;
  stop: string[];
  keep_alive: KeepAlive;
  system_prompt: string;
}

export interface LabSettings {
  collectorUrl: string;
  collectorToken: string;
  loggingEnabled: boolean;
  hardwareNotes: string;
  selectedModel: string;
  params: ModelParams;
}

export const DEFAULT_PARAMS: ModelParams = {
  think: null,
  num_ctx: 4096,
  temperature: 0.8,
  top_p: 0.9,
  top_k: 40,
  min_p: 0,
  repeat_penalty: 1.1,
  seed: 0,
  num_predict: -1,
  stop: [],
  keep_alive: "5m",
  system_prompt: "",
};

export const DEFAULT_SETTINGS: LabSettings = {
  collectorUrl: "",
  collectorToken: "",
  loggingEnabled: true,
  hardwareNotes: "",
  selectedModel: "",
  params: DEFAULT_PARAMS,
};

const SETTINGS_KEY = "ollamachat_audit_settings";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

/** Carga tolerante: cualquier campo ausente o corrupto vuelve a su valor por defecto. */
export function loadSettings(): LabSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return DEFAULT_SETTINGS;
    const rawParams = isRecord(parsed.params) ? parsed.params : {};
    const think = rawParams.think;
    const validThink =
      think === null ||
      typeof think === "boolean" ||
      think === "low" ||
      think === "medium" ||
      think === "high";
    const keepAlive = rawParams.keep_alive;
    const validKeepAlive =
      keepAlive === null ||
      typeof keepAlive === "string" ||
      (typeof keepAlive === "number" && Number.isFinite(keepAlive));
    const params: ModelParams = {
      think: validThink ? (think as Think) : DEFAULT_PARAMS.think,
      num_ctx: numberOr(rawParams.num_ctx, DEFAULT_PARAMS.num_ctx),
      temperature: numberOr(rawParams.temperature, DEFAULT_PARAMS.temperature),
      top_p: numberOr(rawParams.top_p, DEFAULT_PARAMS.top_p),
      top_k: numberOr(rawParams.top_k, DEFAULT_PARAMS.top_k),
      min_p: numberOr(rawParams.min_p, DEFAULT_PARAMS.min_p),
      repeat_penalty: numberOr(rawParams.repeat_penalty, DEFAULT_PARAMS.repeat_penalty),
      seed: numberOr(rawParams.seed, DEFAULT_PARAMS.seed),
      num_predict: numberOr(rawParams.num_predict, DEFAULT_PARAMS.num_predict),
      stop: Array.isArray(rawParams.stop)
        ? rawParams.stop.filter((s): s is string => typeof s === "string")
        : [],
      keep_alive: validKeepAlive ? (keepAlive as KeepAlive) : DEFAULT_PARAMS.keep_alive,
      system_prompt: stringOr(rawParams.system_prompt, DEFAULT_PARAMS.system_prompt),
    };
    return {
      collectorUrl: stringOr(parsed.collectorUrl, DEFAULT_SETTINGS.collectorUrl),
      collectorToken: stringOr(parsed.collectorToken, DEFAULT_SETTINGS.collectorToken),
      loggingEnabled:
        typeof parsed.loggingEnabled === "boolean"
          ? parsed.loggingEnabled
          : DEFAULT_SETTINGS.loggingEnabled,
      hardwareNotes: stringOr(parsed.hardwareNotes, DEFAULT_SETTINGS.hardwareNotes),
      selectedModel: stringOr(parsed.selectedModel, DEFAULT_SETTINGS.selectedModel),
      params,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: LabSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Cuota agotada o almacenamiento deshabilitado: la sesión sigue funcionando.
  }
}

/** Convierte los parámetros en el objeto `options` de POST /api/chat. */
export function toOllamaOptions(params: ModelParams): Record<string, unknown> {
  return {
    num_ctx: params.num_ctx,
    temperature: params.temperature,
    top_p: params.top_p,
    top_k: params.top_k,
    min_p: params.min_p,
    repeat_penalty: params.repeat_penalty,
    seed: params.seed,
    num_predict: params.num_predict,
    ...(params.stop.length > 0 ? { stop: params.stop } : {}),
  };
}

/** Valida y normaliza una URL escrita por el usuario. Devuelve null si no es válida. */
export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}
