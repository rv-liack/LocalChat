import { useEffect, useState } from "react";
import type { Think } from "@contract/schema";
import { useAudit } from "../../audit/useAudit";
import { useOllamaContext } from "../../context/useOllamaContext";
import { fetchModelMetadata, type ModelMetadata } from "../../networking/Networking";
import { Field, Section } from "../ui";
import { buttonStyle, inputStyle } from "../styles";

function thinkToValue(think: Think): string {
  if (think === null) return "";
  return String(think);
}

function valueToThink(value: string): Think {
  if (value === "") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "low" || value === "medium" || value === "high") return value;
  return null;
}

export function ParametersPanel() {
  const { settings, updateParams, resetParams } = useAudit();
  const { hostConfig, availableModels, lastModel } = useOllamaContext();
  const params = settings.params;
  const modelName = settings.selectedModel || lastModel;
  const [metadata, setMetadata] = useState<ModelMetadata | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMetadata(null);
    setMetadataError(null);
    if (!modelName) return;
    const known = availableModels.find((m) => m.name === modelName);
    void fetchModelMetadata(hostConfig, modelName, known).then(
      (result) => { if (!cancelled) setMetadata(result); },
      () => { if (!cancelled) setMetadataError("No se pudieron leer las capacidades del modelo."); }
    );
    return () => { cancelled = true; };
  }, [hostConfig, modelName, availableModels]);

  const thinkDisabled = metadata?.thinkSupport === "unsupported";
  const thinkHint =
    thinkDisabled
      ? "Este modelo no expone la capacidad think en POST /api/show; el control se deshabilita para no inventar soporte."
      : metadata?.thinkSupport === "unknown"
        ? "No se pudieron leer las capacidades (o el modelo no las expone). Puedes probar un valor, pero Ollama podría ignorarlo; se registrará el error si ocurre."
        : metadata?.thinkSupport === "supported"
          ? "Capacidad think detectada en /api/show."
          : metadataError ?? "Detectando capacidades del modelo…";

  const numberField = (label: string, key: "num_ctx" | "temperature" | "top_p" | "top_k" | "min_p" | "repeat_penalty" | "seed" | "num_predict") => (
    <Field key={key} label={label}>
      <input
        style={inputStyle}
        type="number"
        step={key === "temperature" || key === "top_p" || key === "min_p" || key === "repeat_penalty" ? "0.01" : "1"}
        value={params[key]}
        onChange={(e) => updateParams({ [key]: e.target.value === "" ? 0 : Number(e.target.value) })}
        aria-label={label}
      />
    </Field>
  );

  return (
    <Section
      title="B. Parámetros del modelo"
      actions={<button style={{ ...buttonStyle, background: "#3a3a3a" }} onClick={resetParams}>Restablecer</button>}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0 12px" }}>
        <Field label="Esfuerzo / razonamiento (think)" hint={thinkHint}>
          <select
            style={inputStyle}
            value={thinkToValue(params.think)}
            disabled={thinkDisabled}
            onChange={(e) => updateParams({ think: valueToThink(e.target.value) })}
            aria-label="Esfuerzo o razonamiento"
          >
            <option value="">No enviar</option>
            <option value="false">Desactivado (false)</option>
            <option value="true">Activado (true)</option>
            <option value="low">Bajo (low)</option>
            <option value="medium">Medio (medium)</option>
            <option value="high">Alto (high)</option>
          </select>
        </Field>
        {numberField("Ventana de contexto (num_ctx)", "num_ctx")}
        {numberField("Temperatura", "temperature")}
        {numberField("top_p", "top_p")}
        {numberField("top_k", "top_k")}
        {numberField("min_p", "min_p")}
        {numberField("Repetición (repeat_penalty)", "repeat_penalty")}
        {numberField("Semilla (seed)", "seed")}
        {numberField("Máx. tokens (num_predict)", "num_predict")}
        <Field label="keep_alive" hint="Tiempo que Ollama mantiene el modelo en memoria (p. ej. 5m) o número de minutos.">
          <input
            style={inputStyle}
            value={params.keep_alive ?? ""}
            onChange={(e) => {
              const value = e.target.value;
              if (value === "") updateParams({ keep_alive: null });
              else if (/^\d+$/.test(value)) updateParams({ keep_alive: Number(value) });
              else updateParams({ keep_alive: value });
            }}
            aria-label="keep_alive"
          />
        </Field>
      </div>

      <Field label="Stop (una secuencia por línea)">
        <textarea
          style={{ ...inputStyle, minHeight: "56px", resize: "vertical" }}
          value={params.stop.join("\n")}
          onChange={(e) => updateParams({ stop: e.target.value.split("\n").filter((s) => s.length > 0) })}
          placeholder="FIN"
          aria-label="Secuencias de parada"
        />
      </Field>

      <Field label="Prompt de sistema" hint="Se envía como mensaje system y se registra en request.system_prompt.">
        <textarea
          style={{ ...inputStyle, minHeight: "70px", resize: "vertical" }}
          value={params.system_prompt}
          onChange={(e) => updateParams({ system_prompt: e.target.value })}
          placeholder="Responde siempre en español…"
          aria-label="Prompt de sistema"
        />
      </Field>

      {metadata && (
        <p style={{ fontSize: "11px", color: "#777", margin: 0, lineHeight: 1.5 }}>
          Modelo: {metadata.family || "familia desconocida"} · cuantización: {metadata.quantization || "desconocida"} ·
          parámetros: {metadata.parameter_size || "desconocidos"} · Ollama: {metadata.ollama_version || "versión no disponible"} ·
          capacidades: {metadata.capabilities.length > 0 ? metadata.capabilities.join(", ") : "no reportadas"}
        </p>
      )}
    </Section>
  );
}
