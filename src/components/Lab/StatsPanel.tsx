import { useMemo, useState } from "react";
import { useAudit } from "../../audit/useAudit";
import { collectorHeaders } from "../../audit/collector";
import { groupStats, summarize, type GroupStats } from "../../audit/stats";
import { normalizeUrl } from "../../audit/settings";
import { Section } from "../ui";
import { buttonStyle } from "../styles";

function fmt(value: number | null, digits = 1): string {
  return value === null ? "—" : value.toFixed(digits);
}

function Bars({ groups, field }: { groups: GroupStats[]; field: "avgTokensPerS" | "p50" }) {
  const values = groups.map((g) => (field === "avgTokensPerS" ? g.avgTokensPerS : g.wallClock.p50) ?? 0);
  const max = Math.max(1, ...values);
  return (
    <svg viewBox={`0 0 320 ${Math.max(24, groups.length * 24)}`} width="100%" height={Math.max(24, groups.length * 24)} role="img" aria-label={field === "avgTokensPerS" ? "Tokens por segundo por modelo" : "Latencia p50 por modelo"}>
      {groups.map((group, index) => {
        const value = field === "avgTokensPerS" ? group.avgTokensPerS : group.wallClock.p50;
        const width = ((value ?? 0) / max) * 220;
        return (
          <g key={group.key}>
            <text x="0" y={index * 24 + 15} fontSize="10" fill="#999">{group.key.slice(0, 18)}</text>
            <rect x="100" y={index * 24 + 5} width="220" height="12" fill="#2a2a2a" rx="2" />
            <rect x="100" y={index * 24 + 5} width={width} height="12" fill="#3a6ea5" rx="2" />
          </g>
        );
      })}
    </svg>
  );
}

export function StatsPanel() {
  const { localInteractions, settings, setNotice } = useAudit();
  const [groupBy, setGroupBy] = useState<"model" | "session">("model");
  const [serverSummary, setServerSummary] = useState<string | null>(null);
  const groups = useMemo(() => groupStats(localInteractions, groupBy), [localInteractions, groupBy]);
  const overall = useMemo(() => summarize(localInteractions, "Todas"), [localInteractions]);

  const fetchServerStats = async () => {
    const url = normalizeUrl(settings.collectorUrl);
    if (!url) {
      setNotice("Configura la dirección del colector antes de consultar sus estadísticas.");
      return;
    }
    try {
      const response = await fetch(`${url}/api/stats?group_by=${groupBy}`, {
        headers: collectorHeaders(settings.collectorToken),
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as {
        overall: { count: number; satisfactory_rate: number | null; avg_tokens_per_s: number | null };
      };
      setServerSummary(
        `Servidor: ${data.overall.count} interacciones · satisfactory_rate ${fmt(data.overall.satisfactory_rate, 2)} · ${fmt(data.overall.avg_tokens_per_s, 2)} tokens/s`
      );
      setNotice("Estadísticas del servidor actualizadas.");
    } catch (error: unknown) {
      setNotice(`No se pudieron obtener estadísticas del servidor: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  return (
    <Section
      title="Resumen agregado"
      actions={
        <div style={{ display: "flex", gap: "6px" }}>
          <button style={{ ...buttonStyle, background: groupBy === "model" ? "#3a6ea5" : "#3a3a3a" }} onClick={() => setGroupBy("model")}>Por modelo</button>
          <button style={{ ...buttonStyle, background: groupBy === "session" ? "#3a6ea5" : "#3a3a3a" }} onClick={() => setGroupBy("session")}>Por sesión</button>
          <button style={{ ...buttonStyle, background: "#3a3a3a" }} onClick={() => void fetchServerStats()}>Consultar servidor</button>
        </div>
      }
    >
      <p style={{ fontSize: "12px", color: "#999", margin: "0 0 10px" }}>
        Global: {overall.count} interacciones · {overall.withFeedback} con valoración · {fmt(overall.satisfactoryRate, 2)} satisfactorias · {fmt(overall.avgTokensPerS, 2)} tokens/s ·
        latencia avg/p50/p95 {fmt(overall.wallClock.avg, 0)}/{fmt(overall.wallClock.p50, 0)}/{fmt(overall.wallClock.p95, 0)} ms
      </p>
      {serverSummary && <p style={{ fontSize: "12px", color: "#7bc86c", margin: "0 0 10px" }}>{serverSummary}</p>}
      {groups.length === 0 ? (
        <p style={{ fontSize: "13px", color: "#777", margin: 0 }}>Sin datos para agregar.</p>
      ) : (
        <>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ color: "#888", textAlign: "left" }}>
                  <th style={th}>{groupBy === "model" ? "Modelo" : "Sesión"}</th>
                  <th style={th}>N</th>
                  <th style={th}>% satisf.</th>
                  <th style={th}>Tok/s</th>
                  <th style={th}>Lat. avg/p50/p95 (ms)</th>
                  <th style={th}>TTFT avg (ms)</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.key} style={{ color: "#ccc", borderTop: "1px solid #333" }}>
                    <td style={td}>{g.key.slice(0, 40)}</td>
                    <td style={td}>{g.count}</td>
                    <td style={td}>{g.satisfactoryRate === null ? "—" : `${(g.satisfactoryRate * 100).toFixed(0)}%`}</td>
                    <td style={td}>{fmt(g.avgTokensPerS, 2)}</td>
                    <td style={td}>{fmt(g.wallClock.avg, 0)} / {fmt(g.wallClock.p50, 0)} / {fmt(g.wallClock.p95, 0)}</td>
                    <td style={td}>{fmt(g.ttft.avg, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px", marginTop: "14px" }}>
            <div>
              <div style={{ fontSize: "11px", color: "#888", marginBottom: "4px" }}>Tokens/s promedio</div>
              <Bars groups={groups} field="avgTokensPerS" />
            </div>
            <div>
              <div style={{ fontSize: "11px", color: "#888", marginBottom: "4px" }}>Latencia p50 (ms)</div>
              <Bars groups={groups} field="p50" />
            </div>
          </div>
        </>
      )}
    </Section>
  );
}

const th = { padding: "8px 6px", fontWeight: 600 as const, whiteSpace: "nowrap" as const };
const td = { padding: "8px 6px", verticalAlign: "top" as const };
