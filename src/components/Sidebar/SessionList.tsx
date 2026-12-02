import { useState } from "react";
import { useOllamaContext } from "../../context/useOllamaContext";

export function SessionList() {
  const { sessions, activeSessionId, setActiveSessionId, createSession, deleteSession, availableModels, lastModel } =
    useOllamaContext();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const handleNewSession = () => {
    const model = lastModel || availableModels[0]?.name || "";
    if (!model) return;
    createSession(model);
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
      <div style={{ padding: "12px 12px 4px", borderBottom: "1px solid #2a2a2a", marginBottom: "8px" }}>
        <div style={{ fontSize: "15px", fontWeight: 700, color: "#e0e0e0", marginBottom: "8px" }}>
          LocalChat
        </div>
      </div>
      <div style={{ padding: "0 12px", marginBottom: "8px" }}>
        <button
          onClick={handleNewSession}
          disabled={availableModels.length === 0}
          style={{
            width: "100%",
            padding: "8px 12px",
            background: "#3a6ea5",
            border: "none",
            borderRadius: "6px",
            color: "#fff",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "13px",
          }}
        >
          + Nueva conversación
        </button>
      </div>

      {sessions.map((s) => (
        <div
          key={s.id}
          onClick={() => setActiveSessionId(s.id)}
          onMouseEnter={() => setHoveredId(s.id)}
          onMouseLeave={() => setHoveredId(null)}
          style={{
            padding: "10px 12px",
            cursor: "pointer",
            background: s.id === activeSessionId ? "#2a2a2a" : hoveredId === s.id ? "#1e1e1e" : "transparent",
            borderLeft: s.id === activeSessionId ? "3px solid #3a6ea5" : "3px solid transparent",
            transition: "background 0.15s",
            position: "relative",
          }}
        >
          <div style={{ fontSize: "13px", color: "#ddd", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {s.title}
          </div>
          <div style={{ fontSize: "11px", color: "#666", marginTop: "2px" }}>
            {s.modelName}
          </div>
          {hoveredId === s.id && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                deleteSession(s.id);
              }}
              style={{
                position: "absolute",
                right: "8px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                color: "#666",
                cursor: "pointer",
                fontSize: "14px",
                padding: "4px",
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
