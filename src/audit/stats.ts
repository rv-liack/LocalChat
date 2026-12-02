import type { Interaction } from "@contract/schema";

export interface GroupStats {
  key: string;
  count: number;
  withFeedback: number;
  satisfactoryRate: number | null;
  avgTokensPerS: number | null;
  wallClock: { avg: number | null; p50: number | null; p95: number | null };
  ttft: { avg: number | null; p50: number | null; p95: number | null };
}

/** Percentil lineal, el mismo método que usa el servidor en /api/stats. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const rank = (sorted.length - 1) * p;
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}

function distribution(values: number[]) {
  return {
    avg: values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
  };
}

export function summarize(interactions: Interaction[], key: string): GroupStats {
  const withOutcome = interactions.filter((i) => i.feedback?.outcome != null);
  const satisfactory = withOutcome.filter((i) => i.feedback?.outcome === "satisfactory").length;
  const tokens = interactions
    .map((i) => i.metrics.tokens_per_s)
    .filter((value): value is number => value !== null);
  return {
    key,
    count: interactions.length,
    withFeedback: interactions.filter((i) => i.feedback !== null).length,
    satisfactoryRate: withOutcome.length > 0 ? satisfactory / withOutcome.length : null,
    avgTokensPerS: tokens.length > 0 ? tokens.reduce((a, b) => a + b, 0) / tokens.length : null,
    wallClock: distribution(interactions.map((i) => i.metrics.wall_clock_ms)),
    ttft: distribution(interactions.map((i) => i.metrics.ttft_ms)),
  };
}

export function groupStats(
  interactions: Interaction[],
  groupBy: "model" | "session"
): GroupStats[] {
  const groups = new Map<string, Interaction[]>();
  for (const interaction of interactions) {
    const key = groupBy === "model" ? interaction.model.name : interaction.session_id;
    const bucket = groups.get(key) ?? [];
    bucket.push(interaction);
    groups.set(key, bucket);
  }
  return [...groups.entries()]
    .map(([key, items]) => summarize(items, key))
    .sort((a, b) => b.count - a.count);
}
