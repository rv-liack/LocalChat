import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { InteractionSchema, type Feedback, type Interaction } from "@contract/schema";
import { testCollectorConnection, type ConnectionTest } from "./collector";
import { AuditContext, type CollectorStatus } from "./context";
import { getInteractionQueue } from "./queue";
import { DEFAULT_PARAMS, loadSettings, normalizeUrl, saveSettings } from "./settings";
import type { LabSettings, ModelParams } from "./settings";

const INTERACTIONS_KEY = "ollamachat_audit_interactions";
const MAX_LOCAL_INTERACTIONS = 300;

function loadLocalInteractions(): Interaction[] {
  try {
    const raw = localStorage.getItem(INTERACTIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item: unknown) => InteractionSchema.safeParse(item))
      .filter((result) => result.success)
      .map((result) => (result.success ? result.data : null))
      .filter((item): item is Interaction => item !== null)
      .slice(0, MAX_LOCAL_INTERACTIONS);
  } catch {
    return [];
  }
}

export function AuditProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<LabSettings>(loadSettings);
  const [collectorStatus, setCollectorStatusState] = useState<CollectorStatus>("unknown");
  const [pendingCount, setPendingCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [localInteractions, setLocalInteractions] = useState<Interaction[]>(loadLocalInteractions);
  const browserSessionId = useMemo(() => crypto.randomUUID(), []);

  useEffect(() => saveSettings(settings), [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(INTERACTIONS_KEY, JSON.stringify(localInteractions));
    } catch {
      // Si se agota la cuota se conserva solo lo más reciente.
      setLocalInteractions((prev) => prev.slice(0, 50));
    }
  }, [localInteractions]);

  const updateSettings = useCallback((patch: Partial<LabSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateParams = useCallback((patch: Partial<ModelParams>) => {
    setSettings((prev) => ({ ...prev, params: { ...prev.params, ...patch } }));
  }, []);

  const resetParams = useCallback(() => {
    setSettings((prev) => ({ ...prev, params: { ...DEFAULT_PARAMS } }));
  }, []);

  const setCollectorStatus = useCallback((status: CollectorStatus) => {
    setCollectorStatusState(status);
  }, []);

  const testCollector = useCallback(async (): Promise<ConnectionTest> => {
    const result = await testCollectorConnection(settings.collectorUrl, settings.collectorToken);
    setCollectorStatusState(result.ok ? "connected" : "offline");
    setNotice(result.message);
    return result;
  }, [settings.collectorUrl, settings.collectorToken]);

  useEffect(() => {
    const queue = getInteractionQueue();
    queue.setCallbacks({
      onChange: setPendingCount,
      onNotice: setNotice,
      onSuccess: () => setCollectorStatusState("connected"),
      onFailure: () => setCollectorStatusState("offline"),
    });
    queue.start();
    return () => queue.stop();
  }, []);

  const retryPending = useCallback(async () => {
    const queue = getInteractionQueue();
    if (queue.pending === 0) {
      setNotice("No hay elementos pendientes de envío.");
      return;
    }
    setNotice("Reintentando envío…");
    await queue.retryNow();
  }, []);

  const sendToCollector = useCallback(
    (send: (url: string, token: string) => void) => {
      const normalized = normalizeUrl(settings.collectorUrl);
      if (!settings.loggingEnabled || !normalized) return;
      send(normalized, settings.collectorToken);
      setCollectorStatusState("pending");
    },
    [settings.collectorUrl, settings.collectorToken, settings.loggingEnabled]
  );

  const enqueueInteraction = useCallback(
    (interaction: Interaction) => {
      sendToCollector((url, token) => getInteractionQueue().enqueuePost(interaction, url, token));
    },
    [sendToCollector]
  );

  const enqueueFeedback = useCallback(
    (interactionId: string, feedback: Feedback) => {
      sendToCollector((url, token) =>
        getInteractionQueue().enqueueFeedback(interactionId, feedback, url, token)
      );
    },
    [sendToCollector]
  );

  const addLocalInteraction = useCallback((interaction: Interaction) => {
    setLocalInteractions((prev) =>
      [interaction, ...prev.filter((i) => i.interaction_id !== interaction.interaction_id)].slice(
        0,
        MAX_LOCAL_INTERACTIONS
      )
    );
  }, []);

  const updateLocalFeedback = useCallback((id: string, feedback: Feedback) => {
    setLocalInteractions((prev) =>
      prev.map((i) => (i.interaction_id === id ? { ...i, feedback } : i))
    );
  }, []);

  const clearLocalInteractions = useCallback(() => setLocalInteractions([]), []);

  const value = useMemo(
    () => ({
      settings,
      updateSettings,
      updateParams,
      resetParams,
      collectorStatus,
      setCollectorStatus,
      pendingCount,
      setPendingCount,
      notice,
      setNotice,
      testCollector,
      retryPending,
      enqueueInteraction,
      enqueueFeedback,
      localInteractions,
      addLocalInteraction,
      updateLocalFeedback,
      clearLocalInteractions,
      browserSessionId,
    }),
    [
      settings,
      updateSettings,
      updateParams,
      resetParams,
      collectorStatus,
      setCollectorStatus,
      pendingCount,
      notice,
      testCollector,
      retryPending,
      enqueueInteraction,
      enqueueFeedback,
      localInteractions,
      addLocalInteraction,
      updateLocalFeedback,
      clearLocalInteractions,
      browserSessionId,
    ]
  );

  return <AuditContext.Provider value={value}>{children}</AuditContext.Provider>;
}
