import type { Interaction } from "../../../contract/schema.js";

export interface Percentiles {
  avg: number | null;
  p50: number | null;
  p95: number | null;
}

export interface StatsSummary {
  count: number;
  with_feedback: number;
  satisfactory_rate: number | null;
  avg_tokens_per_s: number | null;
  wall_clock_ms: Percentiles;
  ttft_ms: Percentiles;
}

export interface StatsGroup extends StatsSummary {
  key: string;
}

export interface StatsResult {
  group_by: "model" | "session";
  overall: StatsSummary;
  groups: StatsGroup[];
}

/** Percentil lineal (mismo método que numpy): interpola entre los dos valores vecinos. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const rank = (sorted.length - 1) * p;
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}

function distribution(values: number[]): Percentiles {
  return {
    avg: values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
  };
}

export function summarize(interactions: Interaction[]): StatsSummary {
  const withOutcome = interactions.filter((i) => i.feedback?.outcome != null);
  const satisfactory = withOutcome.filter((i) => i.feedback?.outcome === "satisfactory").length;
  const tokens = interactions
    .map((i) => i.metrics.tokens_per_s)
    .filter((value): value is number => value !== null);
  return {
    count: interactions.length,
    with_feedback: interactions.filter((i) => i.feedback !== null).length,
    satisfactory_rate:
      withOutcome.length > 0 ? satisfactory / withOutcome.length : null,
    avg_tokens_per_s: tokens.length > 0 ? tokens.reduce((a, b) => a + b, 0) / tokens.length : null,
    wall_clock_ms: distribution(interactions.map((i) => i.metrics.wall_clock_ms)),
    ttft_ms: distribution(interactions.map((i) => i.metrics.ttft_ms)),
  };
}

export function computeStats(
  interactions: Interaction[],
  groupBy: "model" | "session"
): StatsResult {
  const groups = new Map<string, Interaction[]>();
  for (const interaction of interactions) {
    const key = groupBy === "model" ? interaction.model.name : interaction.session_id;
    const bucket = groups.get(key) ?? [];
    bucket.push(interaction);
    groups.set(key, bucket);
  }
  const resultGroups = [...groups.entries()]
    .map(([key, items]) => ({ key, ...summarize(items) }))
    .sort((a, b) => a.key.localeCompare(b.key));
  return {
    group_by: groupBy,
    overall: summarize(interactions),
    groups: resultGroups,
  };
}
