import { useState, useRef, useEffect } from "react";

interface ChatInputProps {
  onSend: (message: string) => void;
  isGenerating: boolean;
  onCancel: () => void;
  disabled: boolean;
}

export function ChatInput({ onSend, isGenerating, onCancel, disabled }: ChatInputProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isGenerating && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isGenerating]);

  const handleSubmit = (e: React.FormEvent | React.KeyboardEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || disabled || isGenerating) return;
    onSend(trimmed);
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      handleSubmit(e);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        padding: "12px 16px",
        borderTop: "1px solid #333",
        background: "#1a1a1a",
        display: "flex",
        gap: "8px",
        alignItems: "flex-end",
      }}
    >
      <textarea
        ref={textareaRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Escribe un mensaje…"
        rows={1}
        disabled={disabled}
        style={{
          flex: 1,
          padding: "10px 12px",
          background: "#2a2a2a",
          border: "1px solid #444",
          borderRadius: "8px",
          color: "#fff",
          fontSize: "14px",
          resize: "none",
          outline: "none",
          fontFamily: "inherit",
          minHeight: "42px",
          maxHeight: "150px",
        }}
      />
      {isGenerating ? (
        <button
          type="button"
          onClick={onCancel}
          style={{
            padding: "10px 16px",
            background: "#c0392b",
            border: "none",
            borderRadius: "8px",
            color: "#fff",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "13px",
            whiteSpace: "nowrap",
          }}
        >
          Detener
        </button>
      ) : (
        <button
          type="submit"
          disabled={disabled || !input.trim()}
          style={{
            padding: "10px 16px",
            background: disabled || !input.trim() ? "#333" : "#3a6ea5",
            border: "none",
            borderRadius: "8px",
            color: disabled ? "#666" : "#fff",
            cursor: disabled ? "default" : "pointer",
            fontWeight: 600,
            fontSize: "13px",
            whiteSpace: "nowrap",
          }}
        >
          Enviar
        </button>
      )}
    </form>
  );
}
