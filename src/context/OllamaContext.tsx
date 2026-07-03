import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import type { OllamaHostConfig } from "../networking/Networking";
import { Model } from "../models/Model";
import { ChatSession } from "../models/ChatSession";
import type { ChatMessage } from "../models/ChatSession";
import { fetchAvailableModels, checkConnection } from "../networking/Networking";

const HOST_STORAGE_KEY = "ollamachat_host";
const SESSIONS_STORAGE_KEY = "ollamachat_sessions";
const LAST_MODEL_KEY = "ollamachat_last_model";

interface OllamaContextValue {
  hostConfig: OllamaHostConfig;
  setHostConfig: (config: OllamaHostConfig) => void;
  connectionOk: boolean | null;
  checkConnectionStatus: () => Promise<void>;
  availableModels: Model[];
  refreshModels: () => Promise<void>;
  sessions: ChatSession[];
  activeSessionId: string | null;
  setActiveSessionId: (id: string | null) => void;
  createSession: (modelName: string) => ChatSession;
  deleteSession: (id: string) => void;
  addMessageToSession: (sessionId: string, message: ChatMessage) => void;
  updateMessageInSession: (sessionId: string, messageIndex: number, content: string) => void;
  updateSessionTitle: (sessionId: string, title: string) => void;
  lastModel: string;
  setLastModel: (model: string) => void;
  getActiveSession: () => ChatSession | undefined;
}

const defaultHost: OllamaHostConfig = { host: "127.0.0.1", port: 11434 };

function loadHost(): OllamaHostConfig {
  try {
    const raw = localStorage.getItem(HOST_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as OllamaHostConfig;
  } catch { /* ignore */ }
  return defaultHost;
}

function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Array<{
        id: string;
        modelName: string;
        host: OllamaHostConfig;
        title: string;
        messages: ChatMessage[];
        createdAt: number;
      }>;
      return parsed.map(
        (s) => {
          const session = new ChatSession(s.modelName, s.host, s.title);
          session.id = s.id;
          session.messages = s.messages;
          session.createdAt = s.createdAt;
          return session;
        }
      );
    }
  } catch { /* ignore */ }
  return [];
}

function loadLastModel(): string {
  try {
    return localStorage.getItem(LAST_MODEL_KEY) || "";
  } catch {
    return "";
  }
}

const OllamaContext = createContext<OllamaContextValue | null>(null);

export function OllamaProvider({ children }: { children: ReactNode }) {
  const [hostConfig, setHostConfigState] = useState<OllamaHostConfig>(loadHost);
  const [connectionOk, setConnectionOk] = useState<boolean | null>(null);
  const [availableModels, setAvailableModels] = useState<Model[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>(loadSessions);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [lastModel, setLastModelState] = useState<string>(loadLastModel);

  useEffect(() => {
    localStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(hostConfig));
  }, [hostConfig]);

  useEffect(() => {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem(LAST_MODEL_KEY, lastModel);
  }, [lastModel]);

  const setHostConfig = useCallback((config: OllamaHostConfig) => {
    setHostConfigState(config);
    setConnectionOk(null);
    setAvailableModels([]);
  }, []);

  const checkConnectionStatus = useCallback(async () => {
    const ok = await checkConnection(hostConfig);
    setConnectionOk(ok);
  }, [hostConfig]);

  const refreshModels = useCallback(async () => {
    const models = await fetchAvailableModels(hostConfig);
    setAvailableModels(models);
    setConnectionOk(true);
  }, [hostConfig]);

  const createSession = useCallback((modelName: string): ChatSession => {
    const session = new ChatSession(modelName, hostConfig);
    setSessions((prev) => [session, ...prev]);
    setActiveSessionId(session.id);
    return session;
  }, [hostConfig]);

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    setActiveSessionId((prev) => (prev === id ? null : prev));
  }, []);

  const addMessageToSession = useCallback((sessionId: string, message: ChatMessage) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        const newTitle =
          s.title === "Nueva conversación" && message.role === "user"
            ? message.content.slice(0, 50) +
              (message.content.length > 50 ? "…" : "")
            : s.title;
        const newSession = new ChatSession(s.modelName, s.host, newTitle);
        newSession.id = s.id;
        newSession.createdAt = s.createdAt;
        newSession.messages = [...s.messages, message];
        return newSession;
      })
    );
  }, []);

  const updateMessageInSession = useCallback(
    (sessionId: string, messageIndex: number, content: string) => {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          const newMessages = s.messages.map((m, i) =>
            i === messageIndex ? { ...m, content } : m
          );
          const newSession = new ChatSession(s.modelName, s.host, s.title);
          newSession.id = s.id;
          newSession.createdAt = s.createdAt;
          newSession.messages = newMessages;
          return newSession;
        })
      );
    },
    []
  );

  const updateSessionTitle = useCallback((sessionId: string, title: string) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        const updated = new ChatSession(s.modelName, s.host, title);
        updated.id = s.id;
        updated.messages = s.messages;
        updated.createdAt = s.createdAt;
        return updated;
      })
    );
  }, []);

  const setLastModel = useCallback((model: string) => {
    setLastModelState(model);
  }, []);

  const getActiveSession = useCallback((): ChatSession | undefined => {
    return sessions.find((s) => s.id === activeSessionId);
  }, [sessions, activeSessionId]);

  return (
    <OllamaContext.Provider
      value={{
        hostConfig,
        setHostConfig,
        connectionOk,
        checkConnectionStatus,
        availableModels,
        refreshModels,
        sessions,
        activeSessionId,
        setActiveSessionId,
        createSession,
        deleteSession,
        addMessageToSession,
        updateMessageInSession,
        updateSessionTitle,
        lastModel,
        setLastModel,
        getActiveSession,
      }}
    >
      {children}
    </OllamaContext.Provider>
  );
}

export function useOllamaContext(): OllamaContextValue {
  const ctx = useContext(OllamaContext);
  if (!ctx) throw new Error("useOllamaContext must be used within OllamaProvider");
  return ctx;
}
