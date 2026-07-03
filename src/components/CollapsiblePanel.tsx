import { type ReactNode } from "react";

interface CollapsiblePanelProps {
  side: "left" | "right";
  collapsed: boolean;
  onToggle: () => void;
  width: number;
  children: ReactNode;
}

export function CollapsiblePanel({ side, collapsed, onToggle, width, children }: CollapsiblePanelProps) {
  const isLeft = side === "left";

  if (collapsed) {
    return (
      <div
        onClick={onToggle}
        style={{
          width: "28px",
          height: "100vh",
          background: "#141414",
          borderRight: isLeft ? "1px solid #333" : "none",
          borderLeft: isLeft ? "none" : "1px solid #333",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: "16px",
          cursor: "pointer",
          flexShrink: 0,
          userSelect: "none",
        }}
        title={isLeft ? "Mostrar conversaciones" : "Mostrar configuración"}
      >
        <span style={{ color: "#555", fontSize: "16px" }}>
          {isLeft ? "☰" : "⚙"}
        </span>
      </div>
    );
  }

  return (
    <div style={{
      width: `${width}px`,
      height: "100vh",
      background: "#141414",
      borderRight: isLeft ? "1px solid #333" : "none",
      borderLeft: isLeft ? "none" : "1px solid #333",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
      flexShrink: 0,
    }}>
      <div style={{
        display: "flex",
        justifyContent: isLeft ? "flex-end" : "flex-start",
        alignItems: "center",
        padding: "6px 8px",
        borderBottom: "1px solid #2a2a2a",
      }}>
        <button
          onClick={onToggle}
          style={{
            background: "none",
            border: "none",
            color: "#888",
            cursor: "pointer",
            fontSize: "14px",
            padding: "2px 6px",
          }}
          title={isLeft ? "Ocultar panel" : "Ocultar panel"}
        >
          {isLeft ? "◀" : "▶"}
        </button>
      </div>
      {children}
    </div>
  );
}
