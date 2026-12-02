import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { OllamaHostConfig } from "../networking/Networking";
import { buildBaseUrl, parseOllamaUrl } from "../networking/Networking";
import type { ConnectionTestResult } from "../networking/Networking";
import { fetchAvailableModels, checkConnection, testOllamaConnection } from "../networking/Networking";
import { Model } from "../models/Model";
import { ChatSession } from "../models/ChatSession";
import type { ChatMessage } from "../models/ChatSession";

const URL_STORAGE_KEY = "ollamachat_ollama_url";
const HOST_STORAGE_KEY = "ollamachat_host";
const SESSIONS_STORAGE_KEY = "ollamachat_sessions";
const LAB_SESSION_STORAGE_KEY = "ollamachat_lab_session";
const LAST_MODEL_KEY = "ollamachat_last_model";
const DEFAULT_URL = "http://localhost:11434";

export interface OllamaContextValue {
  ollamaUrl: string;
  setOllamaUrl: (url: string) => void;
  hostConfig: OllamaHostConfig;
  setHostConfig: (config: OllamaHostConfig) => void;
  connectionOk: boolean | null;
  checkConnectionStatus: () => Promise<void>;
  testConnection: () => Promise<ConnectionTestResult>;
  availableModels: Model[];
  refreshModels: () => Promise<void>;
  sessions: ChatSession[];
  activeSessionId: string | null;
  setActiveSessionId: (id: string | null) => void;
  createSession: (modelName: string) => ChatSession;
  deleteSession: (id: string) => void;
  addMessageToSession: (sessionId: string, message: ChatMessage) => void;
  updateMessageInSession: (
    sessionId: string,
    messageIndex: number,
    content: string,
    extra?: Pick<ChatMessage, "interactionId" | "error">
  ) => void;
  updateSessionTitle: (sessionId: string, title: string) => void;
  labSession: ChatSession | null;
  ensureLabSession: (modelName: string) => ChatSession;
  resetLabSession: () => void;
  addMessageToLabSession: (message: ChatMessage) => void;
  updateLabMessage: (
    messageIndex: number,
    content: string,
    extra?: Pick<ChatMessage, "interactionId" | "error">
  ) => void;
  lastModel: string;
  setLastModel: (model: string) => void;
  getActiveSession: () => ChatSession | undefined;
}

function loadUrl(): string {
  try {
    const raw = localStorage.getItem(URL_STORAGE_KEY);
    if (raw) return raw;
    const legacy = localStorage.getItem(HOST_STORAGE_KEY);
    if (legacy) {
      const config = JSON.parse(legacy) as OllamaHostConfig;
      if (config.host) return buildBaseUrl(config);
    }
  } catch {
    // Configuración corrupta: se usa el valor por defecto.
  }
  return DEFAULT_URL;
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
  } catch {
    // Se descartan las sesiones ilegibles.
  }
  return [];
}

function loadLabSession(): ChatSession | null {
  try {
    const raw = localStorage.getItem(LAB_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      id: string;
      modelName: string;
      host: OllamaHostConfig;
      title: string;
      messages: ChatMessage[];
      createdAt: number;
    };
    const session = new ChatSession(parsed.modelName, parsed.host, parsed.title);
    session.id = parsed.id;
    session.messages = parsed.messages;
    session.createdAt = parsed.createdAt;
    return session;
  } catch {
    return null;
  }
}

function loadLastModel(): string {
  try {
    return localStorage.getItem(LAST_MODEL_KEY) || "";
  } catch {
    return "";
  }
}

const OllamaContext = createContext<OllamaContextValue | null>(null);
export { OllamaContext };

export function OllamaProvider({ children }: { children: ReactNode }) {
  const [ollamaUrl, setOllamaUrlState] = useState<string>(loadUrl);
  const hostConfig = useMemo(() => parseOllamaUrl(ollamaUrl), [ollamaUrl]);
  const [connectionOk, setConnectionOk] = useState<boolean | null>(null);
  const [availableModels, setAvailableModels] = useState<Model[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>(loadSessions);
  const [labSession, setLabSession] = useState<ChatSession | null>(loadLabSession);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [lastModel, setLastModelState] = useState<string>(loadLastModel);

  useEffect(() => {
    localStorage.setItem(URL_STORAGE_KEY, ollamaUrl);
  }, [ollamaUrl]);

  useEffect(() => {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem(LAB_SESSION_STORAGE_KEY, JSON.stringify(labSession));
  }, [labSession]);

  useEffect(() => {
    localStorage.setItem(LAST_MODEL_KEY, lastModel);
  }, [lastModel]);

  const setOllamaUrl = useCallback((url: string) => {
    setOllamaUrlState(url);
    setConnectionOk(null);
    setAvailableModels([]);
  }, []);

  const setHostConfig = useCallback(
    (config: OllamaHostConfig) => setOllamaUrl(buildBaseUrl(config)),
    [setOllamaUrl]
  );

  const checkConnectionStatus = useCallback(async () => {
    setConnectionOk(await checkConnection(hostConfig));
  }, [hostConfig]);

  const testConnection = useCallback(() => testOllamaConnection(hostConfig), [hostConfig]);

  const refreshModels = useCallback(async () => {
    const models = await fetchAvailableModels(hostConfig);
    setAvailableModels(models);
    setConnectionOk(true);
  }, [hostConfig]);

  const createSession = useCallback(
    (modelName: string): ChatSession => {
      const session = new ChatSession(modelName, hostConfig);
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
      return session;
    },
    [hostConfig]
  );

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
            ? message.content.slice(0, 50) + (message.content.length > 50 ? "…" : "")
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
    (
      sessionId: string,
      messageIndex: number,
      content: string,
      extra?: Pick<ChatMessage, "interactionId" | "error">
    ) => {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          const newMessages = s.messages.map((m, i) =>
            i === messageIndex ? { ...m, content, ...extra } : m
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

  const ensureLabSession = useCallback(
    (modelName: string): ChatSession => {
      if (labSession && labSession.modelName === modelName) return labSession;
      const session = new ChatSession(modelName, hostConfig, "Prueba de modelo");
      setLabSession(session);
      return session;
    },
    [labSession, hostConfig]
  );

  const resetLabSession = useCallback(() => setLabSession(null), []);

  const addMessageToLabSession = useCallback((message: ChatMessage) => {
    setLabSession((prev) => {
      if (!prev) return prev;
      const next = new ChatSession(prev.modelName, prev.host, prev.title);
      next.id = prev.id;
      next.createdAt = prev.createdAt;
      next.messages = [...prev.messages, message];
      return next;
    });
  }, []);

  const updateLabMessage = useCallback(
    (
      messageIndex: number,
      content: string,
      extra?: Pick<ChatMessage, "interactionId" | "error">
    ) => {
      setLabSession((prev) => {
        if (!prev) return prev;
        const next = new ChatSession(prev.modelName, prev.host, prev.title);
        next.id = prev.id;
        next.createdAt = prev.createdAt;
        next.messages = prev.messages.map((m, i) =>
          i === messageIndex ? { ...m, content, ...extra } : m
        );
        return next;
      });
    },
    []
  );

  const setLastModel = useCallback((model: string) => {
    setLastModelState(model);
  }, []);

  const getActiveSession = useCallback(
    (): ChatSession | undefined => sessions.find((s) => s.id === activeSessionId),
    [sessions, activeSessionId]
  );

  const value = useMemo(
    () => ({
      ollamaUrl,
      setOllamaUrl,
      hostConfig,
      setHostConfig,
      connectionOk,
      checkConnectionStatus,
      testConnection,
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
      labSession,
      ensureLabSession,
      resetLabSession,
      addMessageToLabSession,
      updateLabMessage,
      lastModel,
      setLastModel,
      getActiveSession,
    }),
    [
      ollamaUrl,
      setOllamaUrl,
      hostConfig,
      setHostConfig,
      connectionOk,
      checkConnectionStatus,
      testConnection,
      availableModels,
      refreshModels,
      sessions,
      activeSessionId,
      createSession,
      deleteSession,
      addMessageToSession,
      updateMessageInSession,
      updateSessionTitle,
      labSession,
      ensureLabSession,
      resetLabSession,
      addMessageToLabSession,
      updateLabMessage,
      lastModel,
      setLastModel,
      getActiveSession,
    ]
  );

  return <OllamaContext.Provider value={value}>{children}</OllamaContext.Provider>;
}
