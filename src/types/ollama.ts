export interface OllamaTagResponseItem {
  name: string;
  modified_at: string;
  size: number;
  digest: string;
  details: {
    format: string;
    family: string;
    families: string[];
    parameter_size: string;
    quantization_level: string;
  };
}

export interface OllamaTagResponse {
  models: OllamaTagResponseItem[];
}

export interface OllamaChatRequest {
  model: string;
  messages: { role: string; content: string }[];
  stream: boolean;
  think?: boolean | "low" | "medium" | "high";
  keep_alive?: string | number;
  options?: Record<string, unknown>;
}

export interface OllamaChatResponse {
  model: string;
  created_at: string;
  message: {
    role: string;
    content: string;
    thinking?: string | null;
  };
  done: boolean;
  done_reason?: string | null;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

export interface OllamaShowResponse {
  details?: {
    family?: string;
    families?: string[];
    parameter_size?: string;
    quantization_level?: string;
  };
  capabilities?: string[];
  modelfile?: string;
}

export class ConnectionError extends Error {
  readonly name = "ConnectionError";
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
  }
}

export class TimeoutError extends Error {
  readonly name = "TimeoutError";
  constructor(message: string) {
    super(message);
  }
}
