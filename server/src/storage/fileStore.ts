import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { InteractionSchema, type Feedback, type Interaction, type TabOrigin } from "../../../contract/schema.js";
import { withLock } from "./lock.js";
import type { InteractionStore, QueryFilters, Summary } from "./store.js";

interface IndexEntry {
  path: string;
  summary: Summary;
  userPrompt: string;
  tabOrigin: TabOrigin;
  sessionId: string;
  conversationId: string;
  hasFeedback: boolean;
}

function makeEntry(path: string, interaction: Interaction): IndexEntry {
  const summary: Summary = {
    interaction_id: interaction.interaction_id,
    created_at: interaction.created_at,
    model_name: interaction.model.name,
    user_prompt_preview: interaction.request.user_prompt.slice(0, 200),
    tokens_per_s: interaction.metrics.tokens_per_s,
    wall_clock_ms: interaction.metrics.wall_clock_ms,
    ttft_ms: interaction.metrics.ttft_ms,
    has_error: interaction.response.error !== null,
    outcome: interaction.feedback?.outcome ?? null,
    rating: interaction.feedback?.rating ?? null,
  };
  return {
    path,
    summary,
    userPrompt: interaction.request.user_prompt,
    tabOrigin: interaction.tab_origin,
    sessionId: interaction.session_id,
    conversationId: interaction.conversation_id,
    hasFeedback: interaction.feedback !== null,
  };
}

export class FileStore implements InteractionStore {
  private readonly interactionsDir: string;
  private readonly quarantineDir: string;
  private readonly warn: (message: string) => void;
  private readonly index = new Map<string, IndexEntry>();

  constructor(dataDir: string, warn: (message: string) => void = () => {}) {
    this.interactionsDir = join(dataDir, "interactions");
    this.quarantineDir = join(dataDir, "quarantine");
    this.warn = warn;
  }

  async init(): Promise<void> {
    await mkdir(this.interactionsDir, { recursive: true });
    await mkdir(this.quarantineDir, { recursive: true });
    for (const month of await readdir(this.interactionsDir, { withFileTypes: true })) {
      if (!month.isDirectory()) continue;
      const monthDir = join(this.interactionsDir, month.name);
      for (const file of await readdir(monthDir, { withFileTypes: true })) {
        if (!file.isFile() || !file.name.endsWith(".json")) continue;
        const path = join(monthDir, file.name);
        try {
          const raw: unknown = JSON.parse(await readFile(path, "utf8"));
          const interaction = InteractionSchema.parse(raw);
          this.index.set(interaction.interaction_id, makeEntry(path, interaction));
        } catch (error: unknown) {
          const detail = error instanceof Error ? error.message : String(error);
          const quarantinePath = join(
            this.quarantineDir,
            `${basename(file.name, ".json")}-${randomUUID()}.json`
          );
          await rename(path, quarantinePath);
          this.warn(`Archivo ilegible ${path} movido a cuarentena: ${detail}`);
        }
      }
    }
  }

  count(): number {
    return this.index.size;
  }

  private pathFor(interaction: Interaction): string {
    const month = interaction.created_at.slice(0, 7).replace(/[^0-9-]/g, "") || "unknown";
    return join(this.interactionsDir, month, `${interaction.interaction_id}.json`);
  }

  private async writeAtomic(path: string, interaction: Interaction): Promise<void> {
    await mkdir(dirname(path), { recursive: true });
    const temp = `${path}.${randomUUID()}.tmp`;
    await writeFile(temp, `${JSON.stringify(interaction, null, 2)}\n`, "utf8");
    await rename(temp, path);
  }

  async get(id: string): Promise<Interaction | null> {
    const entry = this.index.get(id);
    if (!entry) return null;
    try {
      const raw: unknown = JSON.parse(await readFile(entry.path, "utf8"));
      const parsed = InteractionSchema.safeParse(raw);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async upsert(interaction: Interaction): Promise<{ created: boolean }> {
    return withLock(interaction.interaction_id, async () => {
      const existing = this.index.get(interaction.interaction_id);
      const previous = existing ? await this.get(interaction.interaction_id) : null;
      const merged: Interaction =
        interaction.feedback === null && previous?.feedback != null
          ? { ...interaction, feedback: previous.feedback }
          : interaction;
      const path = existing?.path ?? this.pathFor(merged);
      await this.writeAtomic(path, merged);
      this.index.set(merged.interaction_id, makeEntry(path, merged));
      return { created: existing === undefined };
    });
  }

  async patchFeedback(id: string, feedback: Feedback): Promise<Feedback | null> {
    return withLock(id, async () => {
      const interaction = await this.get(id);
      const entry = this.index.get(id);
      if (!interaction || !entry) return null;
      const stored: Feedback = { ...feedback, updated_at: new Date().toISOString() };
      const updated: Interaction = { ...interaction, feedback: stored };
      await this.writeAtomic(entry.path, updated);
      this.index.set(id, makeEntry(entry.path, updated));
      return stored;
    });
  }

  async remove(id: string): Promise<boolean> {
    return withLock(id, async () => {
      const entry = this.index.get(id);
      if (!entry) return false;
      await rm(entry.path, { force: true });
      this.index.delete(id);
      return true;
    });
  }

  async query(filters: QueryFilters): Promise<{ items: Summary[]; total: number }> {
    let entries = [...this.index.values()];
    const f = filters;
    if (f.model) entries = entries.filter((e) => e.summary.model_name === f.model);
    if (f.from) entries = entries.filter((e) => e.summary.created_at >= (f.from as string));
    if (f.to) entries = entries.filter((e) => e.summary.created_at <= (f.to as string));
    if (f.outcome) entries = entries.filter((e) => e.summary.outcome === f.outcome);
    if (f.minRating !== undefined) {
      entries = entries.filter((e) => e.summary.rating !== null && e.summary.rating >= (f.minRating as number));
    }
    if (f.maxRating !== undefined) {
      entries = entries.filter((e) => e.summary.rating !== null && e.summary.rating <= (f.maxRating as number));
    }
    if (f.hasFeedback !== undefined) entries = entries.filter((e) => e.hasFeedback === f.hasFeedback);
    if (f.tabOrigin) entries = entries.filter((e) => e.tabOrigin === f.tabOrigin);
    if (f.sessionId) entries = entries.filter((e) => e.sessionId === f.sessionId);
    if (f.conversationId) entries = entries.filter((e) => e.conversationId === f.conversationId);
    if (f.q) {
      const needle = f.q.toLocaleLowerCase();
      entries = entries.filter((e) => e.userPrompt.toLocaleLowerCase().includes(needle));
    }

    const factor = f.order === "asc" ? 1 : -1;
    entries.sort((a, b) => {
      if (f.sort === "created_at") {
        return factor * a.summary.created_at.localeCompare(b.summary.created_at);
      }
      const av = f.sort === "tokens_per_s" ? a.summary.tokens_per_s : a.summary.wall_clock_ms;
      const bv = f.sort === "tokens_per_s" ? b.summary.tokens_per_s : b.summary.wall_clock_ms;
      const an = av ?? Number.NEGATIVE_INFINITY;
      const bn = bv ?? Number.NEGATIVE_INFINITY;
      return factor * (an - bn);
    });

    return {
      items: entries.slice(f.offset, f.offset + f.limit).map((e) => e.summary),
      total: entries.length,
    };
  }

  async all(): Promise<Interaction[]> {
    const interactions = await Promise.all(
      [...this.index.values()].map((entry) => this.get(entry.summary.interaction_id))
    );
    return interactions.filter((item): item is Interaction => item !== null);
  }
}
