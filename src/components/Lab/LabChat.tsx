import { useEffect, useRef } from "react";
import { useAudit } from "../../audit/useAudit";
import { useOllamaContext } from "../../context/useOllamaContext";
import { useOllamaChat } from "../../hooks/useOllamaChat";
import { ChatInput } from "../Chat/ChatInput";
import { MessageBubble } from "../Chat/MessageBubble";
import { buttonStyle } from "../styles";

export function LabChat() {
  const { ensureLabSession, resetLabSession, labSession, lastModel } = useOllamaContext();
  const { settings } = useAudit();
  const modelName = settings.selectedModel || lastModel;
  const { sendMessage, regenerate, cancelGeneration, isGenerating, error, clearError } =
    useOllamaChat({ tabOrigin: "lab", session: labSession });
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [labSession?.messages.length, isGenerating]);

  const session = labSession && labSession.modelName === modelName ? labSession : null;

  return (
    <div style={{ border: "1px solid #333", borderRadius: "10px", background: "#1e1e1e", display: "flex", flexDirection: "column", maxHeight: "560px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderBottom: "1px solid #333" }}>
        <div>
          <div style={{ fontSize: "13px", fontWeight: 600, color: "#ddd" }}>Conversación de prueba</div>
          <div style={{ fontSize: "11px", color: "#777" }}>{modelName || "Sin modelo seleccionado"}</div>
        </div>
        <button
          style={buttonStyle}
          disabled={!modelName || isGenerating}
          onClick={() => (modelName ? ensureLabSession(modelName) : resetLabSession())}
        >
          Nueva prueba
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "14px", minHeight: "220px" }}>
        {!session && (
          <div style={{ textAlign: "center", color: "#666", fontSize: "13px", padding: "40px 0" }}>
            Selecciona un modelo y pulsa «Nueva prueba» para empezar.
          </div>
        )}
        {session?.messages.map((message, index) => (
          <MessageBubble key={index} message={message} onRegenerate={regenerate} />
        ))}
        {isGenerating && (
          <div style={{ color: "#888", fontSize: "13px" }}>
            <span className="typing-indicator">Generando</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div style={{ margin: "0 14px 8px", padding: "8px 12px", background: "#3a1a1a", border: "1px solid #e74c3c", borderRadius: "6px", color: "#e74c3c", fontSize: "12px", display: "flex", justifyContent: "space-between" }}>
          <span>{error}</span>
          <button onClick={clearError} style={{ background: "none", border: "none", color: "#e74c3c", cursor: "pointer" }}>✕</button>
        </div>
      )}

      <ChatInput
        onSend={(text) => void sendMessage(text)}
        isGenerating={isGenerating}
        onCancel={cancelGeneration}
        disabled={!session}
      />
    </div>
  );
}
