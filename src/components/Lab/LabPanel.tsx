import { ConnectionsPanel } from "./ConnectionsPanel";
import { ParametersPanel } from "./ParametersPanel";
import { LabChat } from "./LabChat";
import { LiveMetricsPanel } from "./LiveMetricsPanel";

export function LabPanel() {
  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "18px" }}>
      <div style={{ marginBottom: "16px" }}>
        <h2 style={{ fontSize: "18px", color: "#eee", margin: 0 }}>Pruebas / Entrenamiento</h2>
        <p style={{ fontSize: "12px", color: "#888", margin: "4px 0 0" }}>
          Configura la captura, auditoriza las respuestas y prepara datasets. Los parámetros se aplican también a la pestaña Chat.
        </p>
      </div>
      <ConnectionsPanel />
      <ParametersPanel />
      <LabChat />
      <LiveMetricsPanel />
    </div>
  );
}
