import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { makeApp, sampleFeedback, sampleInteraction } from "./helpers.js";

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (cleanup) await cleanup();
  cleanup = undefined;
});

describe("PATCH /api/interactions/:id/feedback", () => {
  it("reemplaza la valoración y añade updated_at", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const interaction = await sampleInteraction();
    await test.app.inject({ method: "POST", url: "/api/interactions", payload: interaction });

    const first = await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${interaction.interaction_id}/feedback`,
      payload: await sampleFeedback({ rating: 2, outcome: "partial", corrected_response: null }),
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().feedback).toMatchObject({ rating: 2, outcome: "partial" });
    expect(first.json().feedback.updated_at).toBeDefined();

    const second = await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${interaction.interaction_id}/feedback`,
      payload: await sampleFeedback({ rating: 4 }),
    });
    expect(second.json().feedback.rating).toBe(4);
    const detail = await test.app.inject({ method: "GET", url: `/api/interactions/${interaction.interaction_id}` });
    expect(detail.json().feedback.rating).toBe(4);
  });

  it("404 si la interacción no existe y 422 si el cuerpo está vacío", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const missing = await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${randomUUID()}/feedback`,
      payload: await sampleFeedback(),
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe("interaction_not_found");

    const interaction = await sampleInteraction();
    await test.app.inject({ method: "POST", url: "/api/interactions", payload: interaction });
    const empty = await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${interaction.interaction_id}/feedback`,
      payload: { submitted_at: new Date().toISOString() },
    });
    expect(empty.statusCode).toBe(422);
    expect(empty.json().error.code).toBe("validation_error");
  });
});
