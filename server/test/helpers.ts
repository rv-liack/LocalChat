import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import type { Feedback, Interaction } from "../../contract/schema.js";
import { buildApp } from "../src/app.js";
import type { ServerConfig } from "../src/config.js";

export const FIXTURES = new URL("../../contract/fixtures/", import.meta.url);

export async function readFixture<T>(name: string): Promise<T> {
  const raw = await readFile(new URL(name, FIXTURES), "utf8");
  return JSON.parse(raw) as T;
}

export interface TestApp {
  app: FastifyInstance;
  dataDir: string;
  config: ServerConfig;
  cleanup: () => Promise<void>;
}

export async function makeApp(overrides: Partial<ServerConfig> = {}): Promise<TestApp> {
  const dataDir = await mkdtemp(join(tmpdir(), "localchat-test-"));
  const config: ServerConfig = {
    host: "127.0.0.1",
    port: 8787,
    dataDir,
    authToken: "",
    corsOrigins: ["*"],
    bodyLimitBytes: 2097152,
    logLevel: "silent",
    ...overrides,
  };
  const app = await buildApp(config);
  return {
    app,
    dataDir,
    config,
    cleanup: async () => {
      await app.close();
      await rm(dataDir, { recursive: true, force: true });
    },
  };
}

export async function sampleInteraction(overrides: Partial<Interaction> = {}): Promise<Interaction> {
  const base = await readFixture<Interaction>("interaction.example.json");
  const interaction = structuredClone(base);
  interaction.interaction_id = overrides.interaction_id ?? randomUUID();
  interaction.session_id = overrides.session_id ?? randomUUID();
  interaction.conversation_id = overrides.conversation_id ?? randomUUID();
  interaction.feedback = null;
  return { ...interaction, ...overrides };
}

export async function sampleFeedback(overrides: Partial<Feedback> = {}): Promise<Feedback> {
  const base = await readFixture<Feedback>("feedback.example.json");
  return { ...structuredClone(base), ...overrides };
}
