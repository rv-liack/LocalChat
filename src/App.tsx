import { useCallback, useEffect, useState } from "react";
import { OllamaProvider } from "./context/OllamaContext";
import { useOllamaContext } from "./context/useOllamaContext";
import { AuditProvider } from "./audit/AuditContext";
import { CollapsiblePanel } from "./components/CollapsiblePanel";
import { SessionList } from "./components/Sidebar/SessionList";
import { HostSettings } from "./components/Sidebar/HostSettings";
import { ModelSelector } from "./components/ModelSelector";
import { ChatWindow } from "./components/Chat/ChatWindow";
import { LabPanel } from "./components/Lab/LabPanel";
import { Tabs } from "./components/Tabs";

type TabId = "chat" | "lab";
const TABS = [
  { id: "chat", label: "Chat", title: "Chat (Ctrl+1)" },
  { id: "lab", label: "Pruebas / Entrenamiento", title: "Pruebas / Entrenamiento (Ctrl+2)" },
] as const;
const TAB_STORAGE_KEY = "ollamachat_active_tab";

function isTabId(value: string): value is TabId {
  return value === "chat" || value === "lab";
}

function loadActiveTab(): TabId {
  try {
    const fromHash = window.location.hash.replace(/^#/, "");
    if (isTabId(fromHash)) return fromHash;
    const stored = localStorage.getItem(TAB_STORAGE_KEY) ?? "";
    if (isTabId(stored)) return stored;
  } catch {
    // Sin acceso a localStorage o a la URL: se usa la pestaña por defecto.
  }
  return "chat";
}

function AppContent() {
  const { connectionOk, checkConnectionStatus, refreshModels, availableModels, hostConfig } =
    useOllamaContext();
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [activeTab, setActiveTabState] = useState<TabId>(loadActiveTab);

  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem(TAB_STORAGE_KEY, tab);
      window.history.replaceState(null, "", `#${tab}`);
    } catch {
      // La navegación sigue funcionando aunque no se pueda persistir.
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (isTabId(hash)) setActiveTab(hash);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [setActiveTab]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && (event.key === "1" || event.key === "2")) {
        event.preventDefault();
        setActiveTab(event.key === "1" ? "chat" : "lab");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setActiveTab]);

  useEffect(() => {
    void checkConnectionStatus();
  }, [connectionOk, checkConnectionStatus]);

  useEffect(() => {
    if (connectionOk) {
      void refreshModels();
    }
  }, [connectionOk, refreshModels]);

  const handleReconnect = () => {
    void checkConnectionStatus();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100dvh", background: "#1a1a1a", color: "#e0e0e0", overflow: "hidden" }}>
      <header style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        columnGap: "24px",
        rowGap: "6px",
        padding: "8px 14px",
        borderBottom: "1px solid #333",
        background: "#141414",
        flexShrink: 0,
        position: "sticky",
        top: 0,
        zIndex: 100,
      }}>
        <strong style={{ fontSize: "15px", color: "#9fc5e8" }}>LocalChat</strong>
        <Tabs tabs={TABS} active={activeTab} onChange={setActiveTab} />
      </header>

      <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
        <CollapsiblePanel
          side="left"
          collapsed={leftCollapsed}
          onToggle={() => setLeftCollapsed((c) => !c)}
          width={260}
        >
          <SessionList />
        </CollapsiblePanel>

        <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, overflow: "hidden" }}>
          <div
            role="tabpanel"
            id="panel-chat"
            aria-labelledby="tab-chat"
            hidden={activeTab !== "chat"}
            style={{ display: activeTab === "chat" ? "flex" : "none", flex: 1, flexDirection: "column", minHeight: 0 }}
          >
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

          <div
            role="tabpanel"
            id="panel-lab"
            aria-labelledby="tab-lab"
            hidden={activeTab !== "lab"}
            style={{ display: activeTab === "lab" ? "block" : "none", flex: 1, overflowY: "auto", minHeight: 0 }}
          >
            <LabPanel />
          </div>
        </main>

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
    </div>
  );
}

function App() {
  return (
    <OllamaProvider>
      <AuditProvider>
        <AppContent />
      </AuditProvider>
    </OllamaProvider>
  );
}

export default App;
