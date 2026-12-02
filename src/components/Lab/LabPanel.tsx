import { useAudit } from "../../audit/useAudit";
import { ConnectionsPanel } from "./ConnectionsPanel";
import { ParametersPanel } from "./ParametersPanel";
import { LabChat } from "./LabChat";
import { LiveMetricsPanel } from "./LiveMetricsPanel";
import { HistoryPanel } from "./HistoryPanel";
import { StatsPanel } from "./StatsPanel";
import { ExportPanel } from "./ExportPanel";

export function LabPanel() {
  const { notice, setNotice } = useAudit();

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "18px" }}>
      <div style={{ marginBottom: "16px" }}>
        <h2 style={{ fontSize: "18px", color: "#eee", margin: 0 }}>Pruebas / Entrenamiento</h2>
        <p style={{ fontSize: "12px", color: "#888", margin: "4px 0 0" }}>
          Configura la captura, auditoriza las respuestas y prepara datasets. Los parámetros se aplican también a la pestaña Chat.
        </p>
      </div>

      {notice && (
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          gap: "12px",
          marginBottom: "14px",
          padding: "8px 12px",
          background: "#1e2a1e",
          border: "1px solid #3a6e3b",
          borderRadius: "6px",
          color: "#b7d8b0",
          fontSize: "12px",
        }}>
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} style={{ background: "none", border: "none", color: "#b7d8b0", cursor: "pointer" }}>✕</button>
        </div>
      )}

      <ConnectionsPanel />
      <ParametersPanel />
      <LabChat />
      <LiveMetricsPanel />
      <HistoryPanel />
      <StatsPanel />
      <ExportPanel />
    </div>
  );
}
