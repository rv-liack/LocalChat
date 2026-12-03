import { useRef, type KeyboardEvent } from "react";

export interface TabDefinition<T extends string> {
  id: T;
  label: string;
  title?: string;
}

interface TabsProps<T extends string> {
  tabs: readonly TabDefinition<T>[];
  active: T;
  onChange: (id: T) => void;
}

export function Tabs<T extends string>({ tabs, active, onChange }: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Secciones principales"
      style={{ display: "flex", gap: "4px", alignItems: "center" }}
    >
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => { refs.current[index] = el; }}
            id={`tab-${tab.id}`}
            role="tab"
            type="button"
            title={tab.title}
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            style={{
              padding: "8px 18px",
              background: selected ? "#2a3a4a" : "transparent",
              border: selected ? "1px solid #3a6ea5" : "1px solid transparent",
              borderRadius: "8px",
              color: selected ? "#fff" : "#999",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: selected ? 600 : 400,
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
