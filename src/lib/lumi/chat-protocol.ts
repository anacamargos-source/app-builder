import { z } from "zod";

export const LUMI_GREETING = "Olá! Sou a Lumi, sua assistente financeira. Como posso ajudar você hoje?";

export const EXAMPLE_QUESTIONS = [
  "Quais são minhas contas?",
  "Qual é meu saldo atual?",
  "Quanto tenho disponível e quanto devo?",
  "Quais foram minhas últimas transações?",
  "Como estão minhas movimentações por categoria?",
] as const;

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_HISTORY = 40;

export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(20000),
      }),
    )
    .min(1)
    .max(MAX_HISTORY),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

/** One JSON object per line, streamed from /api/chat. */
export type ChatStreamEvent =
  | { type: "text"; delta: string }
  | { type: "tool-start"; id: string; name: string; input: unknown }
  | { type: "tool-end"; id: string; output?: unknown; error?: string }
  | { type: "error"; message: string }
  | { type: "done" };
