import { afterEach, describe, expect, it } from "vitest";
import { FeedbackSchema, InteractionSchema } from "../../contract/schema.js";
import { makeApp, readFixture } from "./helpers.js";

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (cleanup) await cleanup();
  cleanup = undefined;
});

describe("fixtures del contrato", () => {
  it("el fixture de interacción valida en el esquema compartido y en el servidor", async () => {
    const fixture = await readFixture<Record<string, unknown>>("interaction.example.json");
    expect(InteractionSchema.safeParse(fixture).success).toBe(true);

    const test = await makeApp();
    cleanup = test.cleanup;
    const response = await test.app.inject({
      method: "POST",
      url: "/api/interactions",
      payload: fixture,
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().id).toBe((fixture as { interaction_id: string }).interaction_id);

    const detail = await test.app.inject({
      method: "GET",
      url: `/api/interactions/${(fixture as { interaction_id: string }).interaction_id}`,
    });
    expect(detail.statusCode).toBe(200);
    expect(InteractionSchema.safeParse(detail.json()).success).toBe(true);
  });

  it("el fixture de valoración valida y se aplica con PATCH", async () => {
    const fixture = await readFixture<Record<string, unknown>>("feedback.example.json");
    expect(FeedbackSchema.safeParse(fixture).success).toBe(true);

    const test = await makeApp();
    cleanup = test.cleanup;
    const interaction = await readFixture<Record<string, unknown>>("interaction.example.json");
    const posted = await test.app.inject({ method: "POST", url: "/api/interactions", payload: interaction });
    expect(posted.statusCode).toBe(201);

    const patched = await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${interaction.interaction_id}/feedback`,
      payload: fixture,
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json().feedback.updated_at).toBeDefined();
  });
});
