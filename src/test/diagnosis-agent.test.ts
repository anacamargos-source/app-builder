import { beforeEach, describe, expect, it, vi } from "vitest";
import { streamResponse } from "@lovable.dev/ai-gateway";
import { createSupabaseSource } from "@/lib/lumi/supabase-source.server";
import { runLumi } from "@/lib/lumi/agent.server";
import type { FinanceSource } from "@/lib/lumi/types";
import type { ChatRequest, ChatStreamEvent } from "@/lib/lumi/chat-protocol";

vi.mock("@lovable.dev/ai-gateway", () => ({ streamResponse: vi.fn(), GatewayError: class extends Error {} }));
vi.mock("@/lib/lumi/supabase-source.server", () => ({ createSupabaseSource: vi.fn() }));

type TestStream = Awaited<ReturnType<typeof streamResponse>>;
function textStream(): TestStream {
  return { toResponse: () => new Response(), async *[Symbol.asyncIterator]() {
    yield { type: "response.output_text.delta", delta: "Resposta", content_index: 0, item_id: "text", logprobs: [], output_index: 0, sequence_number: 0 };
  } };
}
function diagnosisCall(): TestStream {
  return { toResponse: () => new Response(), async *[Symbol.asyncIterator]() {
    yield { type: "response.output_item.done", output_index: 0, sequence_number: 0, item: { type: "function_call", name: "diagnostico_financeiro", call_id: "diagnosis", arguments: '{"mes":"2026-11"}' } };
  } };
}
let source: FinanceSource;
beforeEach(() => {
  vi.clearAllMocks();
  source = { id: "real", label: "BRL", kind: "supabase", hasTransactions: true, listAccounts: vi.fn(), listTransactions: vi.fn(), categoryTotals: vi.fn().mockResolvedValue([]) };
  vi.mocked(createSupabaseSource).mockResolvedValue(source);
  vi.mocked(streamResponse).mockResolvedValue(textStream());
});
async function run(messages: ChatRequest["messages"]) {
  const events: ChatStreamEvent[] = [];
  for await (const event of runLumi(new Request("http://localhost/api/chat"), { messages }, new AbortController().signal)) events.push(event);
  return events;
}

describe("diagnóstico só quando solicitado", () => {
  it("does not offer or query the diagnosis tool on a normal message", async () => {
    await run([{ role: "user", content: "Qual meu saldo?" }]);
    const request = vi.mocked(streamResponse).mock.calls[0]?.[0];
    expect(request?.tools).not.toContainEqual(expect.objectContaining({ name: "diagnostico_financeiro" }));
    expect(source.categoryTotals).not.toHaveBeenCalled();
  });
  it("does not authorise diagnosis from old conversation history", async () => {
    await run([{ role: "user", content: "Faça meu diagnóstico financeiro" }, { role: "assistant", content: "Diagnóstico anterior" }, { role: "user", content: "Quais foram minhas últimas transações?" }]);
    expect(vi.mocked(streamResponse).mock.calls[0]?.[0].tools).not.toContainEqual(expect.objectContaining({ name: "diagnostico_financeiro" }));
    expect(source.categoryTotals).not.toHaveBeenCalled();
  });
  it("dispatches the requested diagnosis through the existing source", async () => {
    vi.mocked(streamResponse).mockResolvedValueOnce(diagnosisCall()).mockResolvedValueOnce(textStream());
    const events = await run([{ role: "user", content: "Faça meu diagnóstico financeiro de novembro de 2026" }]);
    expect(vi.mocked(streamResponse).mock.calls[0]?.[0].tools).toContainEqual(expect.objectContaining({ name: "diagnostico_financeiro" }));
    expect(source.categoryTotals).toHaveBeenCalledWith({ from: "2026-11-01", to: "2026-12-01" });
    expect(events).toContainEqual(expect.objectContaining({ type: "tool-end", output: expect.objectContaining({ mes: "novembro de 2026", tem_lancamentos: false }) }));
  });
  it("rejects an unsolicited tool call even if the model ignores its allowed tools", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(streamResponse).mockResolvedValueOnce(diagnosisCall()).mockResolvedValueOnce(textStream());
    const events = await run([{ role: "user", content: "Qual meu saldo?" }]);
    expect(source.categoryTotals).not.toHaveBeenCalled();
    expect(events).toContainEqual(expect.objectContaining({ type: "tool-end", error: "A consulta falhou." }));
    vi.restoreAllMocks();
  });
});