import type { ChatMessage } from "../../models/ChatSession";

interface MessageBubbleProps {
  message: ChatMessage;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === "user";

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
    </div>
  );
}
