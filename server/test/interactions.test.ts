import { afterEach, describe, expect, it } from "vitest";
import { sampleFeedback, sampleInteraction } from "./helpers.js";
import { makeApp } from "./helpers.js";

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (cleanup) await cleanup();
  cleanup = undefined;
});

describe("POST /api/interactions", () => {
  it("devuelve 201 y luego 200 en un reintento (upsert)", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const interaction = await sampleInteraction();
    const first = await test.app.inject({ method: "POST", url: "/api/interactions", payload: interaction });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ id: interaction.interaction_id, created: true });

    const second = await test.app.inject({ method: "POST", url: "/api/interactions", payload: interaction });
    expect(second.statusCode).toBe(200);
    expect(second.json().created).toBe(false);
    expect((await test.app.inject({ method: "GET", url: "/health" })).json().interactions_count).toBe(1);
  });

  it("un reintento con feedback null conserva la valoración existente", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const interaction = await sampleInteraction({ feedback: await sampleFeedback() });
    await test.app.inject({ method: "POST", url: "/api/interactions", payload: interaction });

    await test.app.inject({
      method: "POST",
      url: "/api/interactions",
      payload: { ...interaction, feedback: null },
    });
    const detail = await test.app.inject({
      method: "GET",
      url: `/api/interactions/${interaction.interaction_id}`,
    });
    expect(detail.json().feedback).toMatchObject({ rating: 5, outcome: "satisfactory" });
  });

  it("rechaza cuerpos inválidos y versiones no soportadas", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const invalid = await test.app.inject({ method: "POST", url: "/api/interactions", payload: { hola: 1 } });
    expect(invalid.statusCode).toBe(422);
    expect(invalid.json().error.code).toBe("validation_error");
    expect(invalid.json().error.details).toBeDefined();

    const interaction = await sampleInteraction();
    const oldVersion = await test.app.inject({
      method: "POST",
      url: "/api/interactions",
      payload: { ...interaction, schema_version: 2 },
    });
    expect(oldVersion.statusCode).toBe(422);
    expect(oldVersion.json().error.code).toBe("unsupported_schema_version");
  });

  it("valida UUID, devuelve el detalle y borra con DELETE", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const bad = await test.app.inject({ method: "GET", url: "/api/interactions/no-es-un-uuid" });
    expect(bad.statusCode).toBe(422);

    const interaction = await sampleInteraction();
    await test.app.inject({ method: "POST", url: "/api/interactions", payload: interaction });
    const detail = await test.app.inject({ method: "GET", url: `/api/interactions/${interaction.interaction_id}` });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().model.name).toBe(interaction.model.name);

    const deleted = await test.app.inject({ method: "DELETE", url: `/api/interactions/${interaction.interaction_id}` });
    expect(deleted.statusCode).toBe(204);
    expect((await test.app.inject({ method: "GET", url: `/api/interactions/${interaction.interaction_id}` })).statusCode).toBe(404);
  });
});
