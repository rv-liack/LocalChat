import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FeedbackSchema, InteractionSchema } from "@contract/schema";

function fixture(name: string): Record<string, unknown> {
  const url = new URL(`../../contract/fixtures/${name}`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")) as Record<string, unknown>;
}

describe("contrato compartido (cliente)", () => {
  it("valida el fixture de interacción", () => {
    expect(InteractionSchema.safeParse(fixture("interaction.example.json")).success).toBe(true);
  });

  it("valida el fixture de valoración", () => {
    expect(FeedbackSchema.safeParse(fixture("feedback.example.json")).success).toBe(true);
  });

  it("rechaza una versión de esquema no soportada", () => {
    const raw = fixture("interaction.example.json");
    expect(InteractionSchema.safeParse({ ...raw, schema_version: 2 }).success).toBe(false);
  });
});
