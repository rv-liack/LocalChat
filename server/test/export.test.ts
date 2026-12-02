import { afterEach, describe, expect, it } from "vitest";
import { makeApp, sampleFeedback, sampleInteraction } from "./helpers.js";

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  if (cleanup) await cleanup();
  cleanup = undefined;
});

function parseNdjson(body: string): Array<Record<string, unknown>> {
  return body
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

describe("GET /api/export", () => {
  it("exporta raw, sft y dpo con los filtros y la cabecera de conteo", async () => {
    const test = await makeApp();
    cleanup = test.cleanup;
    const base = await sampleInteraction();

    const positive = await sampleInteraction();
    const corrected = await sampleInteraction();
    const high = await sampleInteraction({
      response: { ...base.response, content: "Respuesta valorada como mejor" },
    });
    const low = await sampleInteraction({
      parent_interaction_id: high.interaction_id,
      conversation_id: high.conversation_id,
      response: { ...base.response, content: "Respuesta valorada como peor" },
    });

    for (const item of [positive, corrected, high, low]) {
      await test.app.inject({ method: "POST", url: "/api/interactions", payload: item });
    }
    await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${positive.interaction_id}/feedback`,
      payload: await sampleFeedback({ outcome: "satisfactory", rating: 5, corrected_response: null }),
    });
    await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${corrected.interaction_id}/feedback`,
      payload: await sampleFeedback({
        outcome: "partial",
        rating: 3,
        corrected_response: "Respuesta corregida por el usuario",
      }),
    });
    await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${high.interaction_id}/feedback`,
      payload: await sampleFeedback({ outcome: "satisfactory", rating: 5, corrected_response: null }),
    });
    await test.app.inject({
      method: "PATCH",
      url: `/api/interactions/${low.interaction_id}/feedback`,
      payload: await sampleFeedback({ outcome: "unsatisfactory", rating: 2, corrected_response: null }),
    });

    const raw = await test.app.inject({ method: "GET", url: "/api/export?format=raw" });
    expect(raw.statusCode).toBe(200);
    expect(raw.headers["content-type"]).toContain("application/x-ndjson");
    expect(raw.headers["x-record-count"]).toBe("4");
    expect(raw.headers["content-disposition"]).toContain("localchat-raw-");
    expect(parseNdjson(raw.body)).toHaveLength(4);

    const dry = await test.app.inject({ method: "GET", url: "/api/export?format=sft&dry_run=true" });
    expect(dry.json()).toEqual({ count: 2 });

    const sft = await test.app.inject({ method: "GET", url: "/api/export?format=sft&min_rating=3" });
    const sftLines = parseNdjson(sft.body);
    expect(sftLines).toHaveLength(3);
    const correctedMessages = sftLines.find((line) =>
      JSON.stringify(line).includes("Respuesta corregida por el usuario")
    );
    expect(correctedMessages).toBeDefined();
    const messages = correctedMessages?.messages as Array<{ role: string; content: string }>;
    expect(messages.at(-1)?.role).toBe("assistant");
    expect(messages.at(-1)?.content).toBe("Respuesta corregida por el usuario");

    const thinking = await test.app.inject({
      method: "GET",
      url: "/api/export?format=sft&min_rating=3&include_thinking=true",
    });
    expect(parseNdjson(thinking.body).some((line) => JSON.stringify(line).includes("<thinking>"))).toBe(true);

    const dpo = await test.app.inject({ method: "GET", url: "/api/export?format=dpo&min_rating=2" });
    const pairs = parseNdjson(dpo.body);
    expect(pairs.length).toBeGreaterThanOrEqual(2);
    const correctedPair = pairs.find((pair) =>
      JSON.stringify(pair).includes("Respuesta corregida por el usuario")
    );
    expect(correctedPair).toBeDefined();
    if (!correctedPair) throw new Error("Falta el par DPO de la respuesta corregida");
    const metadata = correctedPair.metadata as { chosen_id: string; rejected_id: string };
    expect(metadata.chosen_id).toBe(corrected.interaction_id);
    const prompt = correctedPair.prompt as Array<{ role: string }>;
    expect(prompt.some((m) => m.role === "assistant")).toBe(false);

    const ratedPair = pairs.find((pair) =>
      (pair.metadata as { chosen_id: string }).chosen_id === high.interaction_id
    );
    expect(ratedPair).toBeDefined();

    const invalid = await test.app.inject({ method: "GET", url: "/api/export" });
    expect(invalid.statusCode).toBe(422);
    expect(base.interaction_id).toBeDefined();
  });
});
