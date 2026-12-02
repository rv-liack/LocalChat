import { useState } from "react";
import { useAudit } from "../../audit/useAudit";
import { Section } from "../ui";

export function HistoryPanel() {
  const { localInteractions } = useAudit();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = localInteractions.find((i) => i.interaction_id === selectedId) ?? null;

  return (
    <Section title="Historial de interacciones">
      {localInteractions.length === 0 ? (
        <p style={{ fontSize: "13px", color: "#777", margin: 0 }}>Todavía no hay interacciones registradas.</p>
      ) : (
        <>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ color: "#888", textAlign: "left" }}>
                  <th style={thStyle}>Fecha</th>
                  <th style={thStyle}>Modelo</th>
                  <th style={thStyle}>Prompt</th>
                  <th style={thStyle}>Tokens/s</th>
                  <th style={thStyle}>Latencia</th>
                  <th style={thStyle}>Valoración</th>
                </tr>
              </thead>
              <tbody>
                {localInteractions.map((i) => (
                  <tr
                    key={i.interaction_id}
                    onClick={() => setSelectedId(i.interaction_id)}
                    style={{
                      cursor: "pointer",
                      background: i.interaction_id === selectedId ? "#2a3a4a" : "transparent",
                      borderTop: "1px solid #333",
                      color: "#ccc",
                    }}
                  >
                    <td style={tdStyle}>{new Date(i.created_at).toLocaleString("es-ES")}</td>
                    <td style={tdStyle}>{i.model.name}</td>
                    <td style={{ ...tdStyle, maxWidth: "260px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {i.request.user_prompt}
                    </td>
                    <td style={tdStyle}>{i.metrics.tokens_per_s?.toFixed(2) ?? "—"}</td>
                    <td style={tdStyle}>{Math.round(i.metrics.wall_clock_ms)} ms</td>
                    <td style={tdStyle}>
                      {i.feedback?.rating ? `${i.feedback.rating} ★` : "—"}
                      {i.response.error ? <span style={{ color: "#e74c3c" }}> · error</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected && (
            <div style={{ marginTop: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                <strong style={{ fontSize: "12px", color: "#9fc5e8" }}>Detalle de la interacción</strong>
                <button onClick={() => setSelectedId(null)} style={{ background: "none", border: "none", color: "#999", cursor: "pointer" }}>Cerrar ✕</button>
              </div>
              <pre style={{
                margin: 0,
                maxHeight: "360px",
                overflow: "auto",
                background: "#141414",
                border: "1px solid #333",
                borderRadius: "6px",
                padding: "12px",
                color: "#bbb",
                fontSize: "11px",
                lineHeight: 1.5,
              }}>
                {JSON.stringify(selected, null, 2)}
              </pre>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

const thStyle = { padding: "8px 6px", fontWeight: 600 as const, whiteSpace: "nowrap" as const };
const tdStyle = { padding: "8px 6px", verticalAlign: "top" as const };
