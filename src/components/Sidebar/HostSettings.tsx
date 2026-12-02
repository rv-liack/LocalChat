import { useState } from "react";
import { useOllamaContext } from "../../context/useOllamaContext";

export function HostSettings() {
  const { hostConfig, setHostConfig, checkConnectionStatus, connectionOk, refreshModels } =
    useOllamaContext();
  const [host, setHost] = useState(hostConfig.host);
  const [port, setPort] = useState(String(hostConfig.port));
  const [checking, setChecking] = useState(false);

  const handleConnect = async () => {
    const newConfig = { host, port: parseInt(port, 10) || 11434 };
    setHostConfig(newConfig);
    setChecking(true);
    await checkConnectionStatus();
    if (connectionOk !== false) {
      await refreshModels();
    }
    setChecking(false);
  };

  return (
    <div style={{ padding: "12px", borderBottom: "1px solid #333" }}>
      <h4 style={{ margin: "0 0 8px", fontSize: "13px", color: "#888", textTransform: "uppercase", letterSpacing: "1px" }}>
        Servidor Ollama
      </h4>
      <div style={{ marginBottom: "6px" }}>
        <label style={{ display: "block", fontSize: "11px", color: "#888", marginBottom: "2px" }}>Host</label>
        <input
          type="text"
          value={host}
          onChange={(e) => setHost(e.target.value)}
          placeholder="127.0.0.1"
          style={{ width: "100%", padding: "6px 8px", background: "#1a1a1a", border: "1px solid #444", borderRadius: "4px", color: "#fff", fontSize: "13px", boxSizing: "border-box" }}
        />
      </div>
      <div style={{ marginBottom: "6px" }}>
        <label style={{ display: "block", fontSize: "11px", color: "#888", marginBottom: "2px" }}>Puerto</label>
        <input
          type="number"
          value={port}
          onChange={(e) => setPort(e.target.value)}
          placeholder="11434"
          style={{ width: "100%", padding: "6px 8px", background: "#1a1a1a", border: "1px solid #444", borderRadius: "4px", color: "#fff", fontSize: "13px", boxSizing: "border-box" }}
        />
      </div>
      <button
        onClick={handleConnect}
        disabled={checking}
        style={{
          width: "100%",
          padding: "6px 12px",
          background: connectionOk ? "#2a6e3b" : "#3a3a3a",
          border: "none",
          borderRadius: "4px",
          color: "#fff",
          cursor: "pointer",
          fontSize: "13px",
        }}
      >
        {checking ? "Conectando…" : connectionOk ? "Conectado" : "Conectar"}
      </button>
      {connectionOk === false && (
        <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#e74c3c" }}>
          No se pudo conectar. Verifica que Ollama tenga{" "}
          <code style={{ background: "#2a2a2a", padding: "1px 4px", borderRadius: "2px" }}>
            OLLAMA_ORIGINS=*
          </code>{" "}
          y <code style={{ background: "#2a2a2a", padding: "1px 4px", borderRadius: "2px" }}>
            OLLAMA_HOST=0.0.0.0
          </code>
        </p>
      )}
    </div>
  );
}
