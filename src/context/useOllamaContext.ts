import { useContext } from "react";
import { OllamaContext, type OllamaContextValue } from "./OllamaContext";

export function useOllamaContext(): OllamaContextValue {
  const ctx = useContext(OllamaContext);
  if (!ctx) throw new Error("useOllamaContext debe usarse dentro de OllamaProvider");
  return ctx;
}
