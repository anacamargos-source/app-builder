import type { ChatStatus } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";

import { MAX_HISTORY, type ChatStreamEvent } from "@/lib/lumi/chat-protocol";

export type LumiPart =
  | { type: "text"; text: string }
  | {
      type: "tool";
      id: string;
      name: string;
      state: "input-available" | "output-available" | "output-error";
      input: unknown;
      output?: unknown;
      errorText?: string;
    };

export type LumiMessage = { id: string; role: "user" | "assistant"; parts: LumiPart[]; error?: string };

const storedSchema = z.array(
  z.object({
    id: z.string(),
    role: z.enum(["user", "assistant"]),
    parts: z.array(
      z.union([
        z.object({ type: z.literal("text"), text: z.string() }),
        z.object({
          type: z.literal("tool"),
          id: z.string(),
          name: z.string(),
          state: z.enum(["input-available", "output-available", "output-error"]),
          input: z.unknown(),
          output: z.unknown().optional(),
          errorText: z.string().optional(),
        }),
      ]),
    ),
    error: z.string().optional(),
  }),
);

const MAX_STORED = 80;

function storageKey(userId: string): string {
  return `lumi:conversa:v2:${userId}`;
}

/** Conversations saved before the dollar sample quote figures that no longer exist. */
function dropLegacy(userId: string): void {
  window.localStorage.removeItem(`lumi:conversa:${userId}`);
}

function load(userId: string): LumiMessage[] {
  try {
    dropLegacy(userId);
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = storedSchema.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as LumiMessage[]) : [];
  } catch {
    return [];
  }
}

function save(userId: string, messages: LumiMessage[]): void {
  try {
    if (messages.length === 0) window.localStorage.removeItem(storageKey(userId));
    else window.localStorage.setItem(storageKey(userId), JSON.stringify(messages.slice(-MAX_STORED)));
  } catch {
    // Storage full or blocked: the conversation still works for this visit.
  }
}

export function messageText(message: LumiMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

/** Closes tool calls that were still running when the answer stopped. */
function settle(message: LumiMessage): LumiMessage {
  return {
    ...message,
    parts: message.parts.map((part) =>
      part.type === "tool" && part.state === "input-available"
        ? { ...part, state: "output-error", errorText: "Consulta interrompida." }
        : part,
    ),
  };
}

function applyEvent(message: LumiMessage, event: ChatStreamEvent): LumiMessage {
  const parts = [...message.parts];
  if (event.type === "text") {
    const last = parts.at(-1);
    if (last?.type === "text") parts[parts.length - 1] = { type: "text", text: last.text + event.delta };
    else parts.push({ type: "text", text: event.delta });
  } else if (event.type === "tool-start") {
    parts.push({ type: "tool", id: event.id, name: event.name, state: "input-available", input: event.input });
  } else if (event.type === "tool-end") {
    const index = parts.findIndex((part) => part.type === "tool" && part.id === event.id);
    const part = parts[index];
    if (part?.type === "tool") {
      parts[index] = event.error
        ? { ...part, state: "output-error", errorText: event.error }
        : { ...part, state: "output-available", output: event.output };
    }
  } else if (event.type === "error") {
    return { ...message, parts, error: event.message };
  }
  return { ...message, parts };
}

const GENERIC_ERROR = "Não consegui responder agora. Tente de novo em instantes.";

export function useLumiChat(userId: string) {
  const [messages, setMessages] = useState<LumiMessage[]>(() => load(userId).map(settle));
  const [status, setStatus] = useState<ChatStatus>("ready");
  const messagesRef = useRef(messages);
  const abortRef = useRef<AbortController | null>(null);

  const commit = useCallback(
    (next: LumiMessage[], persist: boolean) => {
      messagesRef.current = next;
      setMessages(next);
      if (persist) save(userId, next);
    },
    [userId],
  );

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || abortRef.current) return;

      const user: LumiMessage = { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: content }] };
      let assistant: LumiMessage = { id: crypto.randomUUID(), role: "assistant", parts: [] };
      const before = [...messagesRef.current, user];
      commit([...before, assistant], false);
      setStatus("submitted");

      const update = (next: LumiMessage) => {
        assistant = next;
        commit([...before, assistant], false);
      };

      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const history = before
          .map((message) => ({ role: message.role, content: messageText(message).slice(0, 20000) }))
          .filter((message) => message.content.length > 0)
          .slice(-(MAX_HISTORY - 10));
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history }),
          signal: controller.signal,
        });
        if (response.status === 401) throw new Error("Sua sessão expirou. Recarregue a página e entre de novo.");
        if (!response.ok || !response.body) throw new Error(GENERIC_ERROR);

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const handleLine = (line: string) => {
          if (!line.trim()) return;
          const event = JSON.parse(line) as ChatStreamEvent;
          if (event.type !== "done") {
            setStatus("streaming");
            update(applyEvent(assistant, event));
          }
        };
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline = buffer.indexOf("\n");
          while (newline >= 0) {
            handleLine(buffer.slice(0, newline));
            buffer = buffer.slice(newline + 1);
            newline = buffer.indexOf("\n");
          }
        }
        handleLine(buffer);
        if (assistant.parts.length === 0 && !assistant.error) update({ ...assistant, error: GENERIC_ERROR });
      } catch (error) {
        if (!controller.signal.aborted) {
          update({ ...assistant, error: error instanceof Error && error.message ? error.message : GENERIC_ERROR });
        }
      } finally {
        abortRef.current = null;
        assistant = settle(assistant);
        const keep = assistant.parts.length > 0 || assistant.error;
        commit(keep ? [...before, assistant] : before, true);
        setStatus("ready");
      }
    },
    [commit],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    commit([], true);
  }, [commit]);

  return { messages, status, send, stop, reset };
}
