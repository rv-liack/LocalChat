import { useEffect, useState } from "react";
import { OllamaProvider, useOllamaContext } from "./context/OllamaContext";
import { CollapsiblePanel } from "./components/CollapsiblePanel";
import { SessionList } from "./components/Sidebar/SessionList";
import { HostSettings } from "./components/Sidebar/HostSettings";
import { ModelSelector } from "./components/ModelSelector";
import { ChatWindow } from "./components/Chat/ChatWindow";

function AppContent() {
  const { connectionOk, checkConnectionStatus, refreshModels, availableModels, hostConfig } =
    useOllamaContext();
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  useEffect(() => {
    checkConnectionStatus();
  }, [hostConfig]);

  useEffect(() => {
    if (connectionOk) {
      refreshModels();
    }
  }, [connectionOk]);

  const handleReconnect = () => {
    checkConnectionStatus();
  };

  return (
    <div style={{ display: "flex", height: "100vh", background: "#1a1a1a", color: "#e0e0e0" }}>
      <CollapsiblePanel
        side="left"
        collapsed={leftCollapsed}
        onToggle={() => setLeftCollapsed((c) => !c)}
        width={260}
      >
        <SessionList />
      </CollapsiblePanel>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {connectionOk === false ? (
          <div style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "40px",
            textAlign: "center",
          }}>
            <h2 style={{ color: "#e74c3c", marginBottom: "12px" }}>Error de conexión</h2>
            <p style={{ color: "#888", maxWidth: "500px", lineHeight: "1.6" }}>
              No se pudo conectar al servidor Ollama en{" "}
              <code style={{ background: "#2a2a2a", padding: "2px 6px", borderRadius: "4px" }}>
                {hostConfig.host}:{hostConfig.port}
              </code>
            </p>
            <p style={{ color: "#666", fontSize: "14px", maxWidth: "500px", lineHeight: "1.6" }}>
              Asegúrate de que el servidor Ollama esté corriendo con las siguientes variables de entorno:
            </p>
            <pre style={{
              background: "#111",
              padding: "12px 16px",
              borderRadius: "8px",
              border: "1px solid #333",
              color: "#8bc34a",
              fontSize: "13px",
              textAlign: "left",
              maxWidth: "500px",
            }}>
              OLLAMA_HOST=0.0.0.0{"\n"}
              OLLAMA_ORIGINS=*
            </pre>
            <button
              onClick={handleReconnect}
              style={{
                marginTop: "20px",
                padding: "10px 24px",
                background: "#3a6ea5",
                border: "none",
                borderRadius: "8px",
                color: "#fff",
                cursor: "pointer",
                fontSize: "14px",
              }}
            >
              Reintentar conexión
            </button>
          </div>
        ) : connectionOk === null ? (
          <div style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#555",
            fontSize: "16px",
          }}>
            Conectando al servidor…
          </div>
        ) : (
          <>
            {availableModels.length === 0 && (
              <div style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#555",
                fontSize: "14px",
              }}>
                No se encontraron modelos. Verifica que Ollama tenga modelos descargados.
              </div>
            )}
            <ChatWindow />
          </>
        )}
      </div>

      <CollapsiblePanel
        side="right"
        collapsed={rightCollapsed}
        onToggle={() => setRightCollapsed((c) => !c)}
        width={260}
      >
        <HostSettings />
        <ModelSelector />
      </CollapsiblePanel>
    </div>
  );
}

function App() {
  return (
    <OllamaProvider>
      <AppContent />
    </OllamaProvider>
  );
}

export default App;
