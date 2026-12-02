import { useEffect, useRef } from "react";
import { useOllamaContext } from "../../context/useOllamaContext";
import { useOllamaChat } from "../../hooks/useOllamaChat";
import { MessageBubble } from "./MessageBubble";
import { ChatInput } from "./ChatInput";

export function ChatWindow() {
  const { getActiveSession, availableModels, createSession, lastModel } = useOllamaContext();
  const { sendMessage, regenerate, cancelGeneration, isGenerating, error, clearError } = useOllamaChat({ tabOrigin: "chat" });
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const session = getActiveSession();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages]);

  if (!session) {
    return (
      <div style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        color: "#555",
        gap: "12px",
      }}>
        <div style={{ fontSize: "48px", opacity: 0.3 }}>💬</div>
        <p style={{ fontSize: "16px", margin: 0 }}>Selecciona o crea una conversación</p>
        {availableModels.length > 0 && (
          <button
            onClick={() => createSession(lastModel || availableModels[0].name)}
            style={{
              padding: "10px 20px",
              background: "#3a6ea5",
              border: "none",
              borderRadius: "8px",
              color: "#fff",
              cursor: "pointer",
              fontSize: "14px",
            }}
          >
            Nueva conversación
          </button>
        )}
      </div>
    );
  }

  return (
    <div style={{
      flex: 1,
      display: "flex",
      flexDirection: "column",
      height: "100%",
      background: "#1a1a1a",
    }}>
      <div style={{
        padding: "12px 16px",
        borderBottom: "1px solid #333",
        background: "#141414",
      }}>
        <div style={{ fontSize: "14px", fontWeight: 600, color: "#ddd" }}>{session.title}</div>
        <div style={{ fontSize: "12px", color: "#666" }}>{session.modelName}</div>
      </div>

      <div style={{
        flex: 1,
        overflowY: "auto",
        padding: "16px",
      }}>
        {session.messages.length === 0 && (
          <div style={{
            textAlign: "center",
            color: "#555",
            marginTop: "60px",
            fontSize: "14px",
          }}>
            Inicia una conversación enviando un mensaje
          </div>
        )}
        {session.messages.map((msg, i) => (
          <MessageBubble key={i} message={msg} onRegenerate={regenerate} />
        ))}
        {isGenerating && (
          <div style={{
            display: "flex",
            justifyContent: "flex-start",
            marginBottom: "16px",
          }}>
            <div style={{
              padding: "10px 14px",
              borderRadius: "12px",
              background: "#2a2a2a",
              color: "#888",
              fontSize: "14px",
            }}>
              <span className="typing-indicator">Generando</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {error && (
        <div style={{
          margin: "0 16px 8px",
          padding: "8px 12px",
          background: "#3a1a1a",
          border: "1px solid #e74c3c",
          borderRadius: "6px",
          color: "#e74c3c",
          fontSize: "13px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}>
          <span>{error}</span>
          <button
            onClick={clearError}
            style={{
              background: "none",
              border: "none",
              color: "#e74c3c",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: "14px",
            }}
          >
            ✕
          </button>
        </div>
      )}

      <ChatInput
        onSend={sendMessage}
        isGenerating={isGenerating}
        onCancel={cancelGeneration}
        disabled={false}
      />
    </div>
  );
}
