import type { ChatMessage } from "../../models/ChatSession";
import { FeedbackForm } from "../FeedbackForm";

interface MessageBubbleProps {
  message: ChatMessage;
  onRegenerate?: (interactionId: string) => void;
}

export function MessageBubble({ message, onRegenerate }: MessageBubbleProps) {
  const isUser = message.role === "user";
  const interactionId = message.interactionId;

  return (
    <div style={{
      display: "flex",
      justifyContent: isUser ? "flex-end" : "flex-start",
      marginBottom: "16px",
    }}>
      <div style={{
        maxWidth: "80%",
        padding: "10px 14px",
        borderRadius: "12px",
        background: isUser ? "#3a6ea5" : "#2a2a2a",
        color: "#e0e0e0",
        fontSize: "14px",
        lineHeight: "1.5",
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      }}>
        <div style={{ fontSize: "11px", color: "#888", marginBottom: "4px", fontWeight: 600 }}>
          {isUser ? "Tú" : "Asistente"}
        </div>
        {message.content}
      </div>
      {!isUser && interactionId && (
        <div style={{ marginLeft: "10px", display: "flex", flexDirection: "column", gap: "4px" }}>
          {onRegenerate && (
            <button
              onClick={() => onRegenerate(interactionId)}
              style={{ background: "none", border: "none", color: "#7aa6d0", cursor: "pointer", fontSize: "11px", padding: 0 }}
            >
              Regenerar con estos parámetros
            </button>
          )}
          {message.error && <span style={{ fontSize: "11px", color: "#e74c3c" }}>{message.error}</span>}
          <FeedbackForm interactionId={interactionId} />
        </div>
      )}
    </div>
  );
}
