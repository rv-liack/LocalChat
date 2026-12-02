import { afterEach, describe, expect, it } from "vitest";
import { makeApp, sampleFeedback, sampleInteraction } from "./helpers.js";
import { percentile } from "../src/services/stats.js";

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (cleanup) await cleanup();
  cleanup = undefined;
});

describe("percentiles", () => {
  it("interpola y devuelve null sin datos", () => {
    expect(percentile([100, 200, 300], 0.5)).toBe(200);
    expect(percentile([100, 200, 300], 0.95)).toBe(290);
    expect(percentile([], 0.5)).toBeNull();
    expect(percentile([42], 0.95)).toBe(42);
  });
});

describe("GET /api/stats", () => {
  it("agrega por modelo con valores null excluidos", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const base = await sampleInteraction();
    const m = base.metrics;
    const sessionId = base.session_id;

    const items = [
      await sampleInteraction({
        session_id: sessionId,
        metrics: { ...m, wall_clock_ms: 100, ttft_ms: 50, tokens_per_s: 10 },
      }),
      await sampleInteraction({
        session_id: sessionId,
        metrics: { ...m, wall_clock_ms: 200, ttft_ms: 100, tokens_per_s: null },
      }),
      await sampleInteraction({
        session_id: sessionId,
        metrics: { ...m, wall_clock_ms: 300, ttft_ms: 150, tokens_per_s: 20 },
      }),
    ];
    for (const item of items) {
      await test.app.inject({ method: "POST", url: "/api/interactions", payload: item });
    }
    await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${items[0].interaction_id}/feedback`,
      payload: await sampleFeedback({ outcome: "satisfactory", rating: 5 }),
    });
    await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${items[1].interaction_id}/feedback`,
      payload: await sampleFeedback({ outcome: "partial", rating: 3 }),
    });

    const stats = (await test.app.inject({ method: "GET", url: "/api/stats" })).json();
    expect(stats.group_by).toBe("model");
    expect(stats.overall.count).toBe(3);
    expect(stats.overall.with_feedback).toBe(2);
    expect(stats.overall.satisfactory_rate).toBeCloseTo(0.5);
    expect(stats.overall.avg_tokens_per_s).toBe(15);
    expect(stats.overall.wall_clock_ms).toEqual({ avg: 200, p50: 200, p95: 290 });
    expect(stats.overall.ttft_ms).toEqual({ avg: 100, p50: 100, p95: 145 });
    expect(stats.groups).toHaveLength(1);

    const bySession = (await test.app.inject({ method: "GET", url: "/api/stats?group_by=session" })).json();
    expect(bySession.groups[0].key).toBe(sessionId);
    expect(bySession.groups[0].count).toBe(3);

    const filtered = (await test.app.inject({
      method: "GET",
      url: `/api/stats?session_id=${sessionId}&model=no-existe`,
    })).json();
    expect(filtered.overall.count).toBe(0);
    expect(filtered.overall.avg_tokens_per_s).toBeNull();
    expect(filtered.overall.wall_clock_ms.p95).toBeNull();
  });
});
