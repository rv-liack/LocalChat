import { useOllamaContext } from "../context/useOllamaContext";

export function ModelSelector() {
  const { availableModels, lastModel, setLastModel, createSession } = useOllamaContext();

  if (availableModels.length === 0) {
    return null;
  }

  const handleSelect = (name: string) => {
    setLastModel(name);
    createSession(name);
  };

  return (
    <div style={{ padding: "12px", borderBottom: "1px solid #333" }}>
      <h4 style={{ margin: "0 0 8px", fontSize: "13px", color: "#888", textTransform: "uppercase", letterSpacing: "1px" }}>
        Modelos disponibles
      </h4>
      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        {availableModels.map((m) => (
          <button
            key={m.name}
            onClick={() => handleSelect(m.name)}
            style={{
              padding: "8px 10px",
              background: m.name === lastModel ? "#2a3a4a" : "#1e1e1e",
              border: m.name === lastModel ? "1px solid #3a6ea5" : "1px solid #333",
              borderRadius: "6px",
              color: "#ddd",
              cursor: "pointer",
              textAlign: "left",
              fontSize: "13px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>{m.name}</span>
            <span style={{ fontSize: "11px", color: "#666" }}>{m.sizeFormatted}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
