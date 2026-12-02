import { useState } from "react";
import { useAudit } from "../../audit/useAudit";
import { collectorHeaders } from "../../audit/collector";
import { normalizeUrl } from "../../audit/settings";
import { Field, Section } from "../ui";
import { buttonStyle, inputStyle } from "../styles";

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ExportPanel() {
  const { localInteractions, settings, setNotice } = useAudit();
  const [minRating, setMinRating] = useState(4);
  const [modelFilter, setModelFilter] = useState("");
  const [count, setCount] = useState<string | null>(null);

  const downloadLocal = () => {
    const blob = new Blob([JSON.stringify(localInteractions, null, 2)], { type: "application/json" });
    downloadBlob(blob, `localchat-historial-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const exportUrl = (format: string, dryRun = false) => {
    const base = normalizeUrl(settings.collectorUrl);
    if (!base) throw new Error("Configura la dirección del colector en A. Conexiones.");
    const params = new URLSearchParams({ format });
    if (format !== "raw") params.set("min_rating", String(minRating));
    if (modelFilter.trim()) params.set("model", modelFilter.trim());
    if (dryRun) params.set("dry_run", "true");
    return `${base}/api/export?${params.toString()}`;
  };

  const fetchExport = async (format: string, dryRun = false) => {
    try {
      const response = await fetch(exportUrl(format, dryRun), {
        headers: collectorHeaders(settings.collectorToken),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      if (dryRun) {
        const data = (await response.json()) as { count: number };
        setCount(`${data.count} registros`);
        return;
      }
      const blob = await response.blob();
      downloadBlob(blob, `localchat-${format}-${new Date().toISOString().slice(0, 10)}.jsonl`);
      setNotice(`Exportación ${format} descargada.`);
    } catch (error: unknown) {
      setNotice(`No se pudo exportar: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  return (
    <Section title="E. Exportación">
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "12px" }}>
        <button style={buttonStyle} onClick={downloadLocal} disabled={localInteractions.length === 0}>
          Descargar historial local (JSON)
        </button>
        <span style={{ fontSize: "12px", color: "#888", alignSelf: "center" }}>
          {localInteractions.length} interacciones en este navegador
        </span>
      </div>

      <Field label="Valoración mínima para sft/dpo" hint="Por defecto 4. Las respuestas corregidas se exportan como preferencia aunque no tengan nota.">
        <input
          style={{ ...inputStyle, maxWidth: "120px" }}
          type="number"
          min={1}
          max={5}
          value={minRating}
          onChange={(e) => setMinRating(Math.min(5, Math.max(1, Number(e.target.value))))}
          aria-label="Valoración mínima"
        />
      </Field>
      <Field label="Filtrar por modelo (opcional)">
        <input
          style={inputStyle}
          value={modelFilter}
          onChange={(e) => setModelFilter(e.target.value)}
          placeholder="qwen3:8b"
          aria-label="Filtrar por modelo"
        />
      </Field>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <button style={{ ...buttonStyle, background: "#3a3a3a" }} onClick={() => void fetchExport("raw")}>Exportar raw</button>
        <button style={buttonStyle} onClick={() => void fetchExport("sft")}>Exportar sft</button>
        <button style={buttonStyle} onClick={() => void fetchExport("dpo")}>Exportar dpo</button>
        <button style={{ ...buttonStyle, background: "#3a3a3a" }} onClick={() => void fetchExport("sft", true)}>Contar sft</button>
        {count && <span style={{ fontSize: "12px", color: "#7bc86c", alignSelf: "center" }}>{count}</span>}
      </div>
      <p style={{ fontSize: "11px", color: "#777", margin: "10px 0 0", lineHeight: 1.5 }}>
        Las exportaciones se descargan desde el colector configurado (JSONL). El historial local es el registro de
        este navegador; el servidor puede tener más interacciones de otros equipos.
      </p>
    </Section>
  );
}
