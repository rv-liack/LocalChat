import type { ReactNode } from "react";

export function Section({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section
      style={{
        background: "#1e1e1e",
        border: "1px solid #333",
        borderRadius: "10px",
        padding: "16px",
        marginBottom: "14px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", gap: "8px" }}>
        <h3 style={{ margin: 0, fontSize: "14px", color: "#9fc5e8", letterSpacing: "0.5px" }}>{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label style={{ display: "block", marginBottom: "10px" }}>
      <span style={{ display: "block", fontSize: "11px", color: "#999", marginBottom: "4px" }}>{label}</span>
      {children}
      {hint && <span style={{ display: "block", fontSize: "11px", color: "#777", marginTop: "4px", lineHeight: 1.4 }}>{hint}</span>}
    </label>
  );
}

export function StatusBadge({ tone, children }: { tone: "ok" | "warn" | "error" | "idle"; children: ReactNode }) {
  const color = tone === "ok" ? "#7bc86c" : tone === "warn" ? "#e0b84c" : tone === "error" ? "#e74c3c" : "#888";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        fontSize: "12px",
        color,
        border: `1px solid ${color}`,
        borderRadius: "12px",
        padding: "3px 10px",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: color }} />
      {children}
    </span>
  );
}
