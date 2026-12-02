import { createContext } from "react";
import type { Feedback, Interaction } from "@contract/schema";
import type { ConnectionTest } from "./collector";
import type { LabSettings, ModelParams } from "./settings";

export type CollectorStatus = "unknown" | "connected" | "offline" | "pending";

export interface AuditContextValue {
  settings: LabSettings;
  updateSettings: (patch: Partial<LabSettings>) => void;
  updateParams: (patch: Partial<ModelParams>) => void;
  resetParams: () => void;
  collectorStatus: CollectorStatus;
  setCollectorStatus: (status: CollectorStatus) => void;
  pendingCount: number;
  setPendingCount: (count: number) => void;
  notice: string | null;
  setNotice: (notice: string | null) => void;
  testCollector: () => Promise<ConnectionTest>;
  retryPending: () => Promise<void>;
  enqueueInteraction: (interaction: Interaction) => void;
  enqueueFeedback: (interactionId: string, feedback: Feedback) => void;
  localInteractions: Interaction[];
  addLocalInteraction: (interaction: Interaction) => void;
  updateLocalFeedback: (id: string, feedback: Feedback) => void;
  clearLocalInteractions: () => void;
  browserSessionId: string;
}

export const AuditContext = createContext<AuditContextValue | null>(null);
