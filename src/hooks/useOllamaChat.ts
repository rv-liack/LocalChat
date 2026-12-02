import { useState, useRef, useCallback } from "react";
import { useOllamaContext } from "../context/useOllamaContext";
import { sendChatMessage } from "../networking/Networking";
import type { ChatMessage } from "../models/ChatSession";
import { ConnectionError, TimeoutError } from "../types/ollama";

export function useOllamaChat() {
  const {
    getActiveSession,
    addMessageToSession,
    updateMessageInSession,
    hostConfig,
  } = useOllamaContext();

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const accumulatedRef = useRef("");
  const sendingRef = useRef(false);

  const sendMessage = useCallback(
    async (content: string) => {
      if (sendingRef.current) return;
      const session = getActiveSession();
      if (!session) return;

      sendingRef.current = true;
      setError(null);

      const userMsg: ChatMessage = {
        role: "user",
        content,
        timestamp: Date.now(),
      };
      addMessageToSession(session.id, userMsg);

      const assistantIndex = session.messages.length + 1;

      const assistantMsg: ChatMessage = {
        role: "assistant",
        content: "",
        timestamp: Date.now(),
      };
      addMessageToSession(session.id, assistantMsg);

      setIsGenerating(true);
      accumulatedRef.current = "";

      const abortController = new AbortController();
      abortRef.current = abortController;

      try {
        const partialAccumulator = (token: string) => {
          accumulatedRef.current += token;
          updateMessageInSession(session.id, assistantIndex, accumulatedRef.current);
        };

        const apiMessages = [
          ...session.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          { role: "user" as const, content },
        ];

        await sendChatMessage(
          hostConfig,
          session.modelName,
          apiMessages,
          partialAccumulator,
          abortController.signal
        );
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setError("GeneraciÃ³n cancelada");
          return;
        }
        if (err instanceof ConnectionError || err instanceof TimeoutError) {
          setError(err.message);
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError("Error inesperado al enviar el mensaje");
        }
      } finally {
        setIsGenerating(false);
        abortRef.current = null;
        sendingRef.current = false;
      }
    },
    [getActiveSession, addMessageToSession, hostConfig]
  );

  const cancelGeneration = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    sendMessage,
    cancelGeneration,
    isGenerating,
    error,
    clearError,
  };
}
