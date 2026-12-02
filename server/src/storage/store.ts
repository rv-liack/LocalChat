import type { Feedback, Interaction, Outcome, TabOrigin } from "../../../contract/schema.js";

export interface Summary {
  interaction_id: string;
  created_at: string;
  model_name: string;
  user_prompt_preview: string;
  tokens_per_s: number | null;
  wall_clock_ms: number;
  ttft_ms: number;
  has_error: boolean;
  outcome: Outcome | null;
  rating: number | null;
}

export interface QueryFilters {
  model?: string;
  from?: string;
  to?: string;
  outcome?: Outcome;
  minRating?: number;
  maxRating?: number;
  hasFeedback?: boolean;
  tabOrigin?: TabOrigin;
  sessionId?: string;
  conversationId?: string;
  q?: string;
  sort: "created_at" | "tokens_per_s" | "wall_clock_ms";
  order: "asc" | "desc";
  limit: number;
  offset: number;
}

export interface InteractionStore {
  init(): Promise<void>;
  count(): number;
  get(id: string): Promise<Interaction | null>;
  upsert(interaction: Interaction): Promise<{ created: boolean }>;
  patchFeedback(id: string, feedback: Feedback): Promise<Feedback | null>;
  remove(id: string): Promise<boolean>;
  query(filters: QueryFilters): Promise<{ items: Summary[]; total: number }>;
  all(): Promise<Interaction[]>;
}
