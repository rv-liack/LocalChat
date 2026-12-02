import { useState, useRef, useCallback } from "react";
import type { Message, TabOrigin } from "@contract/schema";
import { useOllamaContext } from "../context/useOllamaContext";
import { useAudit } from "../audit/useAudit";
import { buildInteraction } from "../audit/recorder";
import { toOllamaOptions } from "../audit/settings";
import {
  fetchModelMetadata,
  sendChatMessageWithMetrics,
  StreamFailure,
  type ChatResult,
} from "../networking/Networking";
import type { ChatMessage, ChatSession } from "../models/ChatSession";

interface UseOllamaChatOptions {
  tabOrigin: TabOrigin;
  session?: ChatSession | null;
}

export function useOllamaChat({ tabOrigin, session }: UseOllamaChatOptions) {
  const {
    getActiveSession,
    addMessageToSession,
    updateMessageInSession,
    addMessageToLabSession,
    updateLabMessage,
    hostConfig,
    availableModels,
    lastModel,
  } = useOllamaContext();
  const { settings, browserSessionId, addLocalInteraction, enqueueInteraction } = useAudit();

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInteraction, setLastInteraction] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const accumulatedRef = useRef("");
  const sendingRef = useRef(false);

  const sendMessage = useCallback(
    async (content: string, parentInteractionId: string | null = null): Promise<string | null> => {
      if (sendingRef.current) return null;
      const active = session ?? getActiveSession();
      if (!active) return null;

      const modelName =
        tabOrigin === "lab" ? settings.selectedModel || lastModel : active.modelName;
      if (!modelName) {
        setError("Selecciona un modelo antes de enviar el mensaje.");
        return null;
      }

      sendingRef.current = true;
      setError(null);

      const history = active.messages;
      const userMsg: ChatMessage = {
        role: "user",
        content,
        timestamp: Date.now(),
      };
      const apiMessages: Message[] = [
        ...(settings.params.system_prompt
          ? [{ role: "system" as const, content: settings.params.system_prompt }]
          : []),
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user" as const, content },
      ];
      const turnIndex = history.filter((m) => m.role === "user").length;
      const assistantIndex = history.length + 1;

      const addMessage = (message: ChatMessage) =>
        tabOrigin === "lab"
          ? addMessageToLabSession(message)
          : addMessageToSession(active.id, message);
      const updateMessage = (
        index: number,
        text: string,
        extra?: Pick<ChatMessage, "interactionId" | "error">
      ) =>
        tabOrigin === "lab"
          ? updateLabMessage(index, text, extra)
          : updateMessageInSession(active.id, index, text, extra);

      addMessage(userMsg);
      addMessage({ role: "assistant", content: "", timestamp: Date.now() });
      setIsGenerating(true);
      accumulatedRef.current = "";

      const abortController = new AbortController();
      abortRef.current = abortController;
      let result: ChatResult | undefined;
      let errorText: string | null = null;

      try {
        result = await sendChatMessageWithMetrics(
          hostConfig,
          modelName,
          apiMessages,
          {
            think: settings.params.think,
            keep_alive: settings.params.keep_alive,
            options: toOllamaOptions(settings.params),
          },
          (token) => {
            accumulatedRef.current += token;
            updateMessage(assistantIndex, accumulatedRef.current);
          },
          undefined,
          abortController.signal
        );
      } catch (err: unknown) {
        if (abortController.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) {
          errorText = "Generación cancelada";
          if (err instanceof StreamFailure) result = err.result;
        } else if (err instanceof StreamFailure) {
          result = err.result;
          errorText = err.cause instanceof Error ? err.cause.message : String(err.cause);
        } else if (err instanceof Error) {
          errorText = err.message;
        } else {
          errorText = "Error inesperado al enviar el mensaje";
        }
        setError(errorText);
      } finally {
        setIsGenerating(false);
        abortRef.current = null;
        sendingRef.current = false;
      }

      const known = availableModels.find((m) => m.name === modelName);
      const metadata = await fetchModelMetadata(hostConfig, modelName, known).catch(() => null);
      const interaction = buildInteraction({
        tabOrigin,
        browserSessionId,
        conversationId: active.id,
        modelName,
        metadata,
        hardwareNotes: settings.hardwareNotes,
        params: settings.params,
        turnIndex,
        parentInteractionId,
        messagesSent: apiMessages,
        userPrompt: content,
        requestOptions: {
          think: settings.params.think,
          keep_alive: settings.params.keep_alive,
          options: toOllamaOptions(settings.params),
        },
        result,
        error: errorText,
      });

      if (interaction) {
        addLocalInteraction(interaction);
        enqueueInteraction(interaction);
        updateMessage(assistantIndex, result?.content ?? accumulatedRef.current, {
          interactionId: interaction.interaction_id,
          error: errorText,
        });
        setLastInteraction(interaction.interaction_id);
      }
      return interaction?.interaction_id ?? null;
    },
    [
      session,
      getActiveSession,
      addMessageToSession,
      updateMessageInSession,
      addMessageToLabSession,
      updateLabMessage,
      hostConfig,
      availableModels,
      lastModel,
      settings,
      tabOrigin,
      browserSessionId,
      addLocalInteraction,
      enqueueInteraction,
    ]
  );

  const regenerate = useCallback(
    async (interactionId: string): Promise<string | null> => {
      const active = session ?? getActiveSession();
      const index = active?.messages.findIndex((m) => m.interactionId === interactionId) ?? -1;
      if (!active || index < 0) return null;
      const userIndex = active.messages.findLastIndex(
        (m, i) => i < index && m.role === "user"
      );
      if (userIndex < 0) return null;
      return sendMessage(active.messages[userIndex].content, interactionId);
    },
    [session, getActiveSession, sendMessage]
  );

  const cancelGeneration = useCallback(() => abortRef.current?.abort(), []);
  const clearError = useCallback(() => setError(null), []);

  return {
    sendMessage,
    regenerate,
    cancelGeneration,
    isGenerating,
    error,
    clearError,
    lastInteraction,
  };
}
