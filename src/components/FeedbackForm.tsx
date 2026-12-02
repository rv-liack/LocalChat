import { useEffect, useState } from "react";
import {
  FeedbackSchema,
  type Outcome,
  type Reason,
  type TaskCategory,
  type WouldUseAsIs,
} from "@contract/schema";
import { useAudit } from "../audit/useAudit";
import { buttonStyle, inputStyle } from "./styles";

const OUTCOMES: Array<{ value: Outcome; label: string }> = [
  { value: "satisfactory", label: "Satisfactoria" },
  { value: "partial", label: "Parcial" },
  { value: "unsatisfactory", label: "No satisfactoria" },
];

const REASONS: Array<{ value: Reason; label: string }> = [
  { value: "incorrect", label: "Incorrecta" },
  { value: "incomplete", label: "Incompleta" },
  { value: "hallucinated", label: "Alucinó" },
  { value: "ignored_instructions", label: "No siguió las instrucciones" },
  { value: "bad_format", label: "Formato inadecuado" },
  { value: "wrong_tone_or_language", label: "Tono o idioma incorrecto" },
  { value: "too_slow", label: "Muy lenta" },
  { value: "too_long", label: "Muy larga" },
  { value: "too_short", label: "Muy corta" },
  { value: "other", label: "Otro" },
];

const WOULD_USE: Array<{ value: WouldUseAsIs; label: string }> = [
  { value: "yes", label: "Sí" },
  { value: "with_changes", label: "Con cambios" },
  { value: "no", label: "No" },
];

const CATEGORIES: Array<{ value: TaskCategory; label: string }> = [
  { value: "code", label: "Código" },
  { value: "reasoning", label: "Razonamiento" },
  { value: "summarization", label: "Resumen" },
  { value: "translation", label: "Traducción" },
  { value: "qa", label: "Preguntas y respuestas" },
  { value: "creative", label: "Creativo" },
  { value: "other", label: "Otra" },
];

const labelFor = (options: Array<{ value: string; label: string }>, value: string | null | undefined) =>
  options.find((option) => option.value === value)?.label ?? "—";

export function FeedbackForm({ interactionId }: { interactionId: string }) {
  const { localInteractions, updateLocalFeedback, enqueueFeedback } = useAudit();
  const existing = localInteractions.find((i) => i.interaction_id === interactionId)?.feedback ?? null;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const [outcome, setOutcome] = useState<Outcome | null>(existing?.outcome ?? null);
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  const [reasons, setReasons] = useState<Reason[]>(existing?.reasons ?? []);
  const [wouldUse, setWouldUse] = useState<WouldUseAsIs | null>(existing?.would_use_as_is ?? null);
  const [corrected, setCorrected] = useState(existing?.corrected_response ?? "");
  const [category, setCategory] = useState<TaskCategory | null>(existing?.task_category ?? null);
  const [comment, setComment] = useState(existing?.comment ?? "");

  useEffect(() => {
    setOutcome(existing?.outcome ?? null);
    setRating(existing?.rating ?? null);
    setReasons(existing?.reasons ?? []);
    setWouldUse(existing?.would_use_as_is ?? null);
    setCorrected(existing?.corrected_response ?? "");
    setCategory(existing?.task_category ?? null);
    setComment(existing?.comment ?? "");
  }, [existing]);

  const toggleReason = (reason: Reason) => {
    setReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
  };

  const submit = () => {
    const candidate = {
      outcome,
      rating,
      reasons,
      would_use_as_is: wouldUse,
      corrected_response: corrected.trim() === "" ? null : corrected,
      task_category: category,
      comment: comment.trim() === "" ? null : comment,
      submitted_at: new Date().toISOString(),
    };
    const parsed = FeedbackSchema.safeParse(candidate);
    if (!parsed.success) {
      setError("Añade al menos un campo de valoración antes de enviar.");
      return;
    }
    updateLocalFeedback(interactionId, parsed.data);
    enqueueFeedback(interactionId, parsed.data);
    setError(null);
    setSent(true);
    setOpen(false);
  };

  return (
    <div style={{ marginTop: "8px", borderTop: "1px solid #3a3a3a", paddingTop: "8px", fontSize: "12px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <button
          onClick={() => setOpen((value) => !value)}
          style={{ ...buttonStyle, padding: "4px 10px", background: "#3a3a3a" }}
        >
          {existing || sent ? "Editar valoración" : "Valorar respuesta"}
        </button>
        {(existing || sent) && (
          <span style={{ color: "#7bc86c" }}>
            {rating !== null ? `★ ${rating}/5 · ` : ""}
            {labelFor(OUTCOMES, outcome)}
          </span>
        )}
      </div>

      {open && (
        <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "8px" }}>
          <label style={{ color: "#999" }}>
            Resultado
            <select
              style={{ ...inputStyle, marginTop: "3px" }}
              value={outcome ?? ""}
              onChange={(e) => setOutcome(e.target.value === "" ? null : (e.target.value as Outcome))}
            >
              <option value="">Sin valorar</option>
              {OUTCOMES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <div>
            <span style={{ color: "#999" }}>Calificación</span>
            <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  onClick={() => setRating(rating === value ? null : value)}
                  style={{
                    ...buttonStyle,
                    padding: "4px 9px",
                    background: rating !== null && value <= rating ? "#3a6ea5" : "#333",
                  }}
                >
                  {value} ★
                </button>
              ))}
            </div>
          </div>

          <fieldset style={{ border: "1px solid #333", borderRadius: "6px", padding: "8px", margin: 0 }}>
            <legend style={{ color: "#999", fontSize: "11px" }}>Motivos</legend>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "4px" }}>
              {REASONS.map((reason) => (
                <label key={reason.value} style={{ display: "flex", gap: "5px", alignItems: "center", color: "#bbb" }}>
                  <input
                    type="checkbox"
                    checked={reasons.includes(reason.value)}
                    onChange={() => toggleReason(reason.value)}
                  />
                  {reason.label}
                </label>
              ))}
            </div>
          </fieldset>

          <label style={{ color: "#999" }}>
            ¿Usarías la respuesta tal cual?
            <select
              style={{ ...inputStyle, marginTop: "3px" }}
              value={wouldUse ?? ""}
              onChange={(e) => setWouldUse(e.target.value === "" ? null : (e.target.value as WouldUseAsIs))}
            >
              <option value="">Sin respuesta</option>
              {WOULD_USE.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label style={{ color: "#999" }}>
            Respuesta corregida o ideal (muy valiosa para fine-tuning)
            <textarea
              style={{ ...inputStyle, minHeight: "70px", resize: "vertical", marginTop: "3px" }}
              value={corrected}
              onChange={(e) => setCorrected(e.target.value)}
              placeholder="Escribe aquí la respuesta ideal…"
            />
          </label>

          <label style={{ color: "#999" }}>
            Categoría de la tarea
            <select
              style={{ ...inputStyle, marginTop: "3px" }}
              value={category ?? ""}
              onChange={(e) => setCategory(e.target.value === "" ? null : (e.target.value as TaskCategory))}
            >
              <option value="">Sin categoría</option>
              {CATEGORIES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label style={{ color: "#999" }}>
            Comentario
            <textarea
              style={{ ...inputStyle, minHeight: "50px", resize: "vertical", marginTop: "3px" }}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Observaciones libres…"
            />
          </label>

          {error && <span style={{ color: "#e74c3c" }}>{error}</span>}
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={submit} style={buttonStyle}>Enviar valoración</button>
            <button onClick={() => setOpen(false)} style={{ ...buttonStyle, background: "#3a3a3a" }}>Cancelar</button>
          </div>
          <span style={{ color: "#777", fontSize: "11px" }}>
            La interacción ya fue enviada; la valoración se envía con PATCH (o queda en cola si no hay conexión).
          </span>
        </div>
      )}
    </div>
  );
}
