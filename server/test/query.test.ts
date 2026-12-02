import { afterEach, describe, expect, it } from "vitest";
import { makeApp, sampleFeedback, sampleInteraction } from "./helpers.js";

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (cleanup) await cleanup();
  cleanup = undefined;
});

describe("GET /api/interactions", () => {
  it("filtra, ordena y pagina", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const base = await sampleInteraction();
    const metrics = base.metrics;

    const a = await sampleInteraction({
      created_at: "2026-01-01T10:00:00.000Z",
      model: { ...base.model, name: "modelo:a" },
      tab_origin: "chat",
      metrics: { ...metrics, tokens_per_s: 10, wall_clock_ms: 500 },
    });
    const b = await sampleInteraction({
      created_at: "2026-02-01T10:00:00.000Z",
      model: { ...base.model, name: "modelo:b" },
      tab_origin: "lab",
      metrics: { ...metrics, tokens_per_s: 20, wall_clock_ms: 100 },
      response: { ...base.response, error: "fallo" },
    });
    const c = await sampleInteraction({
      created_at: "2026-03-01T10:00:00.000Z",
      model: { ...base.model, name: "modelo:a" },
      tab_origin: "chat",
      metrics: { ...metrics, tokens_per_s: 30, wall_clock_ms: 300 },
    });
    for (const item of [a, b, c]) {
      const response = await test.app.inject({ method: "POST", url: "/api/interactions", payload: item });
      expect(response.statusCode).toBe(201);
    }
    await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${c.interaction_id}/feedback`,
      payload: await sampleFeedback({ rating: 5, outcome: "satisfactory" }),
    });

    const all = (await test.app.inject({ method: "GET", url: "/api/interactions" })).json();
    expect(all.total).toBe(3);
    expect(all.items[0].interaction_id).toBe(c.interaction_id);

    const byModel = (await test.app.inject({ method: "GET", url: "/api/interactions?model=modelo:a" })).json();
    expect(byModel.total).toBe(2);

    const byRating = (await test.app.inject({ method: "GET", url: "/api/interactions?min_rating=4" })).json();
    expect(byRating.total).toBe(1);

    const byOutcome = (await test.app.inject({ method: "GET", url: "/api/interactions?outcome=satisfactory" })).json();
    expect(byOutcome.total).toBe(1);

    const withFeedback = (await test.app.inject({ method: "GET", url: "/api/interactions?has_feedback=true" })).json();
    expect(withFeedback.total).toBe(1);

    const byOrigin = (await test.app.inject({ method: "GET", url: "/api/interactions?tab_origin=lab" })).json();
    expect(byOrigin.total).toBe(1);

    const byDate = (await test.app.inject({
      method: "GET",
      url: "/api/interactions?from=2026-02-01T00:00:00.000Z&to=2026-02-28T00:00:00.000Z",
    })).json();
    expect(byDate.total).toBe(1);

    const byText = (await test.app.inject({ method: "GET", url: "/api/interactions?q=temperatura" })).json();
    expect(byText.total).toBe(3);

    const sorted = (await test.app.inject({
      method: "GET",
      url: "/api/interactions?sort=tokens_per_s&order=asc",
    })).json();
    expect(sorted.items.map((i: { interaction_id: string }) => i.interaction_id)).toEqual([
      a.interaction_id,
      b.interaction_id,
      c.interaction_id,
    ]);

    const paged = (await test.app.inject({
      method: "GET",
      url: "/api/interactions?limit=2&offset=1",
    })).json();
    expect(paged.total).toBe(3);
    expect(paged.items).toHaveLength(2);
    expect(paged.limit).toBe(2);
    expect(paged.offset).toBe(1);
  });
});
