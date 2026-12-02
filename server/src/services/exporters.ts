import type { Interaction, Message } from "../../../contract/schema.js";
import { ndjsonLine } from "../utils/ndjson.js";

export type ExportFormat = "raw" | "sft" | "dpo";

export interface DpoPair {
  prompt: Message[];
  chosen: Array<{ role: "assistant"; content: string }>;
  rejected: Array<{ role: "assistant"; content: string }>;
  metadata: { chosen_id: string; rejected_id: string };
}

function promptMessages(interaction: Interaction): Message[] {
  return interaction.request.messages_sent.filter((m) => m.role !== "assistant");
}

export function exportRaw(interactions: Interaction[]): string[] {
  return interactions.map((interaction) => ndjsonLine(interaction));
}

export function exportSft(
  interactions: Interaction[],
  minRating: number,
  includeThinking: boolean
): string[] {
  const lines: string[] = [];
  for (const interaction of interactions) {
    const feedback = interaction.feedback;
    const rating = feedback?.rating ?? null;
    const positive = feedback?.outcome === "satisfactory" || (rating !== null && rating >= minRating);
    const content = feedback?.corrected_response ?? interaction.response.content;
    if (!positive || interaction.response.error !== null || content.trim() === "") continue;
    const thinking = includeThinking ? interaction.response.thinking : null;
    const assistantContent = thinking ? `<thinking>${thinking}</thinking>\n${content}` : content;
    const messages: Message[] = [
      ...interaction.request.messages_sent,
      { role: "assistant", content: assistantContent },
    ];
    lines.push(ndjsonLine({ messages }));
  }
  return lines;
}

function rootIdOf(interaction: Interaction, byId: Map<string, Interaction>): string {
  let current = interaction;
  const seen = new Set<string>([interaction.interaction_id]);
  while (current.parent_interaction_id) {
    const parent = byId.get(current.parent_interaction_id);
    if (!parent || seen.has(parent.interaction_id)) break;
    seen.add(parent.interaction_id);
    current = parent;
  }
  return current.interaction_id;
}

export function exportDpo(interactions: Interaction[], minRating: number): string[] {
  const byId = new Map(interactions.map((i) => [i.interaction_id, i]));
  const pairs: DpoPair[] = [];
  const seen = new Set<string>();

  const addPair = (
    chosen: Interaction,
    chosenContent: string,
    rejected: Interaction,
    rejectedContent: string
  ) => {
    if (chosenContent === rejectedContent || chosenContent.trim() === "" || rejectedContent.trim() === "") return;
    const key = `${chosen.interaction_id}|${rejected.interaction_id}`;
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push({
      prompt: promptMessages(chosen),
      chosen: [{ role: "assistant", content: chosenContent }],
      rejected: [{ role: "assistant", content: rejectedContent }],
      metadata: { chosen_id: chosen.interaction_id, rejected_id: rejected.interaction_id },
    });
  };

  for (const interaction of interactions) {
    const corrected = interaction.feedback?.corrected_response;
    if (corrected != null && corrected !== interaction.response.content) {
      // Una corrección explícita es una preferencia, aunque no haya valoración numérica.
      addPair(interaction, corrected, interaction, interaction.response.content);
    }
  }

  const groups = new Map<string, Interaction[]>();
  for (const interaction of interactions) {
    const root = rootIdOf(interaction, byId);
    const bucket = groups.get(root) ?? [];
    bucket.push(interaction);
    groups.set(root, bucket);
  }
  for (const bucket of groups.values()) {
    const rated = bucket
      .filter((i) => i.feedback?.rating != null && i.response.error === null)
      .filter((i) => (i.feedback?.rating ?? 0) >= minRating)
      .sort((a, b) => (b.feedback?.rating ?? 0) - (a.feedback?.rating ?? 0));
    if (rated.length < 2) continue;
    const chosen = rated[0];
    const rejected = rated[rated.length - 1];
    if ((chosen.feedback?.rating ?? 0) - (rejected.feedback?.rating ?? 0) >= 1) {
      addPair(chosen, chosen.response.content, rejected, rejected.response.content);
    }
  }

  return pairs.map((pair) => ndjsonLine(pair));
}

export function exportLines(
  format: ExportFormat,
  interactions: Interaction[],
  minRating: number,
  includeThinking: boolean
): string[] {
  if (format === "raw") return exportRaw(interactions);
  if (format === "sft") return exportSft(interactions, minRating, includeThinking);
  return exportDpo(interactions, minRating);
}
