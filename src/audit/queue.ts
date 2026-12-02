import type { Feedback, Interaction } from "@contract/schema";
import { collectorHeaders } from "./collector";

export type QueueItem =
  | {
      kind: "post";
      id: string;
      url: string;
      token: string;
      body: Interaction;
      attempts: number;
      nextAttemptAt: number;
    }
  | {
      kind: "patch";
      id: string;
      url: string;
      token: string;
      interactionId: string;
      body: Feedback;
      attempts: number;
      nextAttemptAt: number;
    };

const QUEUE_KEY = "ollamachat_audit_queue";
const MAX_ATTEMPTS = 6;
const RETRY_INTERVAL_MS = 2500;

function loadQueue(): QueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueueItem =>
        typeof item === "object" &&
        item !== null &&
        (item.kind === "post" || item.kind === "patch") &&
        typeof item.id === "string" &&
        typeof item.url === "string"
    );
  } catch {
    return [];
  }
}

export interface QueueCallbacks {
  onChange: (pending: number) => void;
  onNotice: (message: string) => void;
  onSuccess: () => void;
  onFailure: () => void;
}

interface SendOutcome {
  ok: boolean;
  discard?: boolean;
  message?: string;
}

class InteractionQueue {
  private items: QueueItem[] = loadQueue();
  private callbacks: QueueCallbacks | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  setCallbacks(callbacks: QueueCallbacks): void {
    this.callbacks = callbacks;
    this.notify();
  }

  get pending(): number {
    return this.items.length;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.process(), RETRY_INTERVAL_MS);
    void this.process();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  enqueuePost(interaction: Interaction, url: string, token: string): void {
    this.items.push({
      kind: "post",
      id: crypto.randomUUID(),
      url,
      token,
      body: interaction,
      attempts: 0,
      nextAttemptAt: 0,
    });
    this.persist();
  }

  enqueueFeedback(interactionId: string, feedback: Feedback, url: string, token: string): void {
    this.items.push({
      kind: "patch",
      id: crypto.randomUUID(),
      url,
      token,
      interactionId,
      body: feedback,
      attempts: 0,
      nextAttemptAt: 0,
    });
    this.persist();
  }

  hasPendingPost(interactionId: string): boolean {
    return this.items.some((item) => item.kind === "post" && item.body.interaction_id === interactionId);
  }

  async retryNow(): Promise<void> {
    this.items = this.items.map((item) => ({ ...item, attempts: 0, nextAttemptAt: 0 }));
    this.persist();
    await this.process();
  }

  private persist(): void {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(this.items));
    } catch {
      this.callbacks?.onNotice("No se pudo guardar la cola en el navegador (almacenamiento lleno).");
    }
    this.notify();
  }

  private notify(): void {
    this.callbacks?.onChange(this.items.length);
  }

  private async process(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (const item of [...this.items]) {
        if (item.nextAttemptAt > Date.now()) continue;
        // FIFO estricto: un PATCH nunca adelanta al POST de su interacción.
        if (item.kind === "patch" && this.hasPendingPost(item.interactionId)) continue;
        const outcome = await this.send(item);
        if (outcome.ok || outcome.discard) {
          this.items = this.items.filter((queued) => queued.id !== item.id);
          if (outcome.message) this.callbacks?.onNotice(outcome.message);
          if (outcome.ok) this.callbacks?.onSuccess();
          this.persist();
        } else {
          item.attempts += 1;
          item.nextAttemptAt = Date.now() + Math.min(60000, 1000 * 2 ** Math.min(item.attempts, 6));
          if (outcome.message && (item.attempts === 1 || item.attempts >= MAX_ATTEMPTS)) {
            this.callbacks?.onNotice(outcome.message);
          }
          this.callbacks?.onFailure();
          this.persist();
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async send(item: QueueItem): Promise<SendOutcome> {
    const path = item.kind === "post" ? "/api/interactions" : `/api/interactions/${encodeURIComponent(item.interactionId)}/feedback`;
    const method = item.kind === "post" ? "POST" : "PATCH";
    try {
      const response = await fetch(`${item.url}${path}`, {
        method,
        headers: collectorHeaders(item.token),
        body: JSON.stringify(item.body),
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) return { ok: true };
      if (response.status === 404 && item.kind === "patch" && !this.hasPendingPost(item.interactionId)) {
        return { ok: false, discard: true, message: `Se descartó una valoración: el colector no encontró la interacción ${item.interactionId}.` };
      }
      if (response.status === 401) {
        return { ok: false, message: "El colector rechazó el token (401). Revisa el token configurado." };
      }
      if (response.status === 422) {
        return { ok: false, message: "El colector rechazó un registro por validación (422)." };
      }
      return { ok: false, message: `El colector respondió ${response.status} ${response.statusText}.` };
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      return { ok: false, message: `No se pudo enviar al colector (${detail}).` };
    }
  }
}

let singleton: InteractionQueue | null = null;

/** Cola única compartida por las dos pestañas. */
export function getInteractionQueue(): InteractionQueue {
  if (!singleton) singleton = new InteractionQueue();
  return singleton;
}
