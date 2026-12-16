import { z } from "zod";

export const LUMI_GREETING = "Olá! Sou a Lumi, sua assistente financeira. Como posso ajudar você hoje?";

export const EXAMPLE_QUESTIONS = [
  "Quanto entrou e quanto saiu neste mês?",
  "Quais foram minhas últimas transações?",
  "Como estão minhas movimentações por categoria?",
  "Faça meu diagnóstico financeiro deste mês.",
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

/** Only the latest user message can authorise a diagnosis, never old chat history. */
export function diagnosisRequested(messages: ChatRequest["messages"]): boolean {
  const latest = messages.filter(message => message.role === "user").at(-1)?.content ?? "";
  const text = latest.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(nao|sem)\b[^.!?;]*\b(diagnostico|analise financeira|avaliacao financeira)\b/.test(text)) return false;
  if (/\b(o que e|como funciona|obrigad[ao]|agradeco)\b/.test(text)) return false;
  const request = /\b(faca|gere|gerar|quero|preciso|solicito|pode|poderia|gostaria|mostre|realize|refaca|refazer|atualize)\b/;
  return /^(meu\s+)?diagnostico\b/.test(text.trim())
    || (request.test(text) && /\b(diagnostico|analise financeira|avaliacao financeira)\b/.test(text))
    || /\b(analise|analisar|avalie|avaliar)\b.*\b(financeir[ao]s?|financas)\b/.test(text);
}

/** One JSON object per line, streamed from /api/chat. */
export type ChatStreamEvent =
  | { type: "text"; delta: string }
  | { type: "tool-start"; id: string; name: string; input: unknown }
  | { type: "tool-end"; id: string; output?: unknown; error?: string }
  | { type: "error"; message: string }
  | { type: "done" };
