import { useEffect, useState } from "react";
import { normalizeUrl } from "../../audit/settings";
import { useAudit } from "../../audit/useAudit";
import { useOllamaContext } from "../../context/useOllamaContext";
import { Field, Section, StatusBadge } from "../ui";
import { buttonStyle, inputStyle } from "../styles";

export function ConnectionsPanel() {
  const {
    ollamaUrl,
    setOllamaUrl,
    testConnection,
    availableModels,
    lastModel,
    setLastModel,
    refreshModels,
  } = useOllamaContext();
  const {
    settings,
    updateSettings,
    collectorStatus,
    pendingCount,
    testCollector,
    retryPending,
  } = useAudit();

  const [urlDraft, setUrlDraft] = useState(ollamaUrl);
  const [ollamaMessage, setOllamaMessage] = useState<string | null>(null);
  const [collectorMessage, setCollectorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setUrlDraft(ollamaUrl), [ollamaUrl]);

  const selectedModel = settings.selectedModel || lastModel;

  const handleTestOllama = async () => {
    const normalized = normalizeUrl(urlDraft);
    if (!normalized) {
      setOllamaMessage("Introduce una URL válida, por ejemplo http://localhost:11434.");
      return;
    }
    setBusy(true);
    setOllamaMessage("Comprobando…");
    setOllamaUrl(normalized);
    const result = await testConnection();
    setOllamaMessage(result.message);
    if (result.ok) await refreshModels();
    setBusy(false);
  };

  const handleTestCollector = async () => {
    const result = await testCollector();
    setCollectorMessage(result.message);
  };

  const statusLabel =
    pendingCount > 0
      ? `${pendingCount} ${pendingCount === 1 ? "pendiente" : "pendientes"} en cola`
      : collectorStatus === "connected"
        ? "Conectado"
        : collectorStatus === "offline"
          ? "Sin conexión"
          : "Sin verificar";

  return (
    <Section title="A. Conexiones">
      <Field label="URL base de Ollama" hint="Ejemplo: http://localhost:11434. Si falla por CORS, arranca Ollama con OLLAMA_ORIGINS=*.">
        <div style={{ display: "flex", gap: "8px" }}>
          <input
            style={inputStyle}
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onBlur={() => {
              const normalized = normalizeUrl(urlDraft);
              if (normalized) setOllamaUrl(normalized);
            }}
            placeholder="http://localhost:11434"
            aria-label="URL base de Ollama"
          />
          <button style={buttonStyle} disabled={busy} onClick={() => void handleTestOllama()}>
            Probar conexión
          </button>
        </div>
      </Field>
      {ollamaMessage && (
        <p style={{ fontSize: "12px", color: "#999", margin: "0 0 10px", lineHeight: 1.5 }}>{ollamaMessage}</p>
      )}

      <Field label="Modelo" hint="Lista obtenida de GET /api/tags. Se usa en las dos pestañas.">
        <select
          style={inputStyle}
          value={selectedModel}
          onChange={(e) => {
            updateSettings({ selectedModel: e.target.value });
            setLastModel(e.target.value);
          }}
          aria-label="Modelo"
        >
          <option value="">— Sin modelo —</option>
          {availableModels.map((m) => (
            <option key={m.name} value={m.name}>{m.name}</option>
          ))}
        </select>
      </Field>

      <Field label="Dirección del servidor colector" hint="Ejemplo: http://192.168.1.50:8787. Solo se envían datos a esta dirección.">
        <input
          style={inputStyle}
          value={settings.collectorUrl}
          onChange={(e) => updateSettings({ collectorUrl: e.target.value })}
          placeholder="http://192.168.1.50:8787"
          aria-label="Dirección del servidor colector"
        />
      </Field>

      <Field label="Token del colector (opcional)" hint="Se envía como Authorization: Bearer <token>.">
        <input
          style={inputStyle}
          type="password"
          value={settings.collectorToken}
          onChange={(e) => updateSettings({ collectorToken: e.target.value })}
          placeholder="Token opcional"
          aria-label="Token del colector"
        />
      </Field>

      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", marginBottom: "10px" }}>
        <button style={buttonStyle} onClick={() => void handleTestCollector()}>Probar conexión</button>
        <StatusBadge
          tone={pendingCount > 0 ? "warn" : collectorStatus === "connected" ? "ok" : collectorStatus === "offline" ? "error" : "idle"}
        >
          {statusLabel}
        </StatusBadge>
        <button
          style={{ ...buttonStyle, background: "#3a3a3a" }}
          onClick={() => void retryPending()}
        >
          Reintentar ahora
        </button>
      </div>
      {collectorMessage && (
        <p style={{ fontSize: "12px", color: "#999", margin: "0 0 10px", lineHeight: 1.5 }}>{collectorMessage}</p>
      )}

      <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#ddd" }}>
        <input
          type="checkbox"
          checked={settings.loggingEnabled}
          onChange={(e) => updateSettings({ loggingEnabled: e.target.checked })}
        />
        Registrar interacciones
      </label>

      <div style={{ marginTop: "10px" }}>
        <Field label="Notas de hardware (opcional)" hint="Se adjunta a cada registro: CPU, GPU, RAM, etc.">
          <textarea
            style={{ ...inputStyle, minHeight: "56px", resize: "vertical" }}
            value={settings.hardwareNotes}
            onChange={(e) => updateSettings({ hardwareNotes: e.target.value })}
            placeholder="Ej.: CPU Ryzen 7, 16 GB RAM, sin GPU"
            aria-label="Notas de hardware"
          />
        </Field>
      </div>
    </Section>
  );
}
