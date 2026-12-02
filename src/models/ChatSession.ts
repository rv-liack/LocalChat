import type { OllamaHostConfig } from "../networking/Networking";

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  /** Enlace con la interacción auditada, para poder valorarla bajo la respuesta. */
  interactionId?: string;
  error?: string | null;
}

export class ChatSession {
  public id: string;
  public messages: ChatMessage[] = [];
  public createdAt: number;
  public modelName: string;
  public host: OllamaHostConfig;
  public title: string;

  constructor(modelName: string, host: OllamaHostConfig, title: string = "Nueva conversación") {
    this.modelName = modelName;
    this.host = host;
    this.title = title;
    this.id = crypto.randomUUID();
    this.createdAt = Date.now();
  }

  addMessage(message: ChatMessage): void {
    this.messages.push(message);
    if (this.title === "Nueva conversación" && message.role === "user") {
      this.title = message.content.slice(0, 50) + (message.content.length > 50 ? "…" : "");
    }
  }

  toApiPayload(): { model: string; messages: { role: string; content: string }[]; stream: boolean } {
    return {
      model: this.modelName,
      messages: this.messages.map((m) => ({ role: m.role, content: m.content })),
      stream: true,
    };
  }
}
