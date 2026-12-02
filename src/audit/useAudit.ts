import { useContext } from "react";
import { AuditContext } from "./context";
import type { AuditContextValue } from "./context";

export function useAudit(): AuditContextValue {
  const ctx = useContext(AuditContext);
  if (!ctx) throw new Error("useAudit debe usarse dentro de AuditProvider");
  return ctx;
}
