export function ndjsonLine(value: unknown): string {
  return `${JSON.stringify(value)}\n`;
}

export const NDJSON_CONTENT_TYPE = "application/x-ndjson; charset=utf-8";
