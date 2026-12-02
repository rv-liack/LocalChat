import { useAudit } from "../../audit/useAudit";
import { Section } from "../ui";

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: "#161616", border: "1px solid #333", borderRadius: "6px", padding: "8px 10px" }}>
      <div style={{ fontSize: "10px", color: "#888", textTransform: "uppercase", letterSpacing: "0.5px" }}>{label}</div>
      <div style={{ fontSize: "15px", color: "#ddd", marginTop: "2px" }}>{value}</div>
    </div>
  );
}

export function LiveMetricsPanel() {
  const { localInteractions } = useAudit();
  const latest = localInteractions[0];

  if (!latest) {
    return (
      <Section title="C. Métricas en vivo">
        <p style={{ fontSize: "13px", color: "#777", margin: 0 }}>
          Envía un mensaje desde cualquier pestaña para ver aquí sus métricas.
        </p>
      </Section>
    );
  }

  const m = latest.metrics;
  const fmt = (n: number | null, digits = 1) => (n === null ? "—" : n.toFixed(digits));

  return (
    <Section title="C. Métricas en vivo">
      <p style={{ fontSize: "11px", color: "#888", margin: "0 0 10px" }}>
        Última interacción · {new Date(latest.created_at).toLocaleString("es-ES")} · {latest.model.name} ·{" "}
        {latest.tab_origin === "chat" ? "Chat" : "Pruebas"}
        {latest.response.error ? <span style={{ color: "#e74c3c" }}> · error: {latest.response.error}</span> : null}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "8px" }}>
        <Metric label="Latencia total" value={`${fmt(m.wall_clock_ms, 0)} ms`} />
        <Metric label="Hasta primer token" value={`${fmt(m.ttft_ms, 0)} ms`} />
        <Metric label="Tokens/s generación" value={fmt(m.tokens_per_s, 2)} />
        <Metric label="Tokens/s prompt" value={fmt(m.prompt_tokens_per_s, 2)} />
        <Metric label="Chunks" value={String(m.chunks)} />
        <Metric label="Tokens generados" value={String(m.eval_count)} />
        <Metric label="Caracteres prompt/respuesta" value={`${m.prompt_chars}/${m.response_chars}`} />
        <Metric label="Razonamiento" value={m.thinking_chars === null ? "—" : `${m.thinking_chars} car. · ${fmt(m.thinking_ms, 0)} ms · ~${m.thinking_tokens_estimated} tok.`} />
      </div>
      <details style={{ marginTop: "10px", fontSize: "11px", color: "#999" }}>
        <summary style={{ cursor: "pointer" }}>Detalles de duración de Ollama</summary>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "6px", marginTop: "8px" }}>
          <Metric label="total_duration" value={`${fmt(m.total_duration_ms)} ms`} />
          <Metric label="load_duration" value={`${fmt(m.load_duration_ms)} ms`} />
          <Metric label="prompt_eval_duration" value={`${fmt(m.prompt_eval_duration_ms)} ms`} />
          <Metric label="eval_duration" value={`${fmt(m.eval_duration_ms)} ms`} />
          <Metric label="prompt_eval_count" value={String(m.prompt_eval_count)} />
          <Metric label="done_reason" value={latest.response.done_reason ?? "—"} />
        </div>
        <p style={{ margin: "8px 0 0", lineHeight: 1.5 }}>
          El contrato guarda las duraciones en milisegundos (ns / 1e6, sin redondear); los nanosegundos crudos no
          se incluyen como campos adicionales para no alterar el esquema versionado. Los tokens de razonamiento son
          estimados: Ollama no los reporta por separado.
        </p>
      </details>
    </Section>
  );
}
