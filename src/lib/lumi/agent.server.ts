import { GatewayError, streamResponse, type ResponsesInputItem } from "@lovable.dev/ai-gateway";

import type { ChatRequest, ChatStreamEvent } from "@/lib/lumi/chat-protocol";
import { createDemoSource } from "@/lib/lumi/demo-data";
import { LUMI_TOOLS, findTool } from "@/lib/lumi/tools";
import type { FinanceSource } from "@/lib/lumi/types";

const MAX_TOOL_ROUNDS = 6;

function todayInBrazil(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/**
 * The one place that decides where a user's financial data comes from. Today everyone gets the
 * fictional demo source; a per-user MCP-backed source plugs in here later.
 */
function resolveFinanceSource(_userId: string, today: string): FinanceSource {
  return createDemoSource(today);
}

function instructions(today: string, source: FinanceSource): string {
  return [
    "Você é a Lumi, uma assistente financeira pessoal. Responda sempre em português brasileiro, com tom acolhedor, claro e direto.",
    `Hoje é ${today} (AAAA-MM-DD). "Este mês" é o mês de hoje.`,
    `Fonte de dados atual: ${source.label}. Os dados são fictícios, apenas para demonstração; não há conexão com bancos reais. Se perguntarem, diga isso com naturalidade e nunca afirme que acessou um banco.`,
    "Para qualquer número, conta, saldo ou transação, consulte as ferramentas. Nunca invente valores nem faça contas de cabeça quando uma ferramenta já traz o total.",
    "Formato: comece com a resposta em uma frase. Use tabela Markdown para listas de contas, transações ou categorias. Feche com um resumo curto (uma ou duas frases) quando ajudar. Valores sempre em reais, como R$ 1.234,56. Datas como 05/03.",
    "Não use títulos grandes. Seja breve. Não dê recomendação de investimento específica; ofereça apenas orientações gerais de organização financeira.",
    "Se a pergunta não for sobre finanças pessoais, diga gentilmente que você ajuda com contas, saldos, gastos e transações.",
  ].join("\n");
}

const tools = LUMI_TOOLS.map((tool) => ({
  type: "function" as const,
  name: tool.name,
  description: tool.description,
  parameters: tool.inputSchema,
  strict: true,
}));

function userFacingError(error: unknown): string {
  if (error instanceof GatewayError) {
    console.error("Lumi gateway error", error.code, error.httpStatus, error.ids);
    if (error.httpStatus === 402) return "Os créditos de IA deste app acabaram. Tente de novo mais tarde.";
    if (error.httpStatus === 429) return "A Lumi está recebendo muitas perguntas agora. Tente de novo em instantes.";
  } else {
    console.error("Lumi error", error);
  }
  return "Não consegui responder agora. Tente de novo em instantes.";
}

export async function* runLumi(
  userId: string,
  request: ChatRequest,
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const today = todayInBrazil();
  const source = resolveFinanceSource(userId, today);
  const input: ResponsesInputItem[] = request.messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = await streamResponse(
        {
          model: "openai/gpt-6-astra",
          instructions: instructions(today, source),
          input,
          tools,
          reasoning: { effort: "low" },
        },
        { signal },
      );

      const calls: { call_id: string; name: string; arguments: string }[] = [];
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") {
          yield { type: "text", delta: event.delta };
        } else if (event.type === "response.output_item.done" && event.item.type === "function_call") {
          calls.push({ call_id: event.item.call_id, name: event.item.name, arguments: event.item.arguments });
        }
      }

      if (calls.length === 0) break;

      for (const call of calls) {
        let args: unknown = {};
        let output: unknown;
        let failure: string | undefined;
        try {
          args = JSON.parse(call.arguments || "{}");
        } catch {
          failure = "Argumentos inválidos.";
        }
        yield { type: "tool-start", id: call.call_id, name: call.name, input: args };
        if (!failure) {
          const tool = findTool(call.name);
          try {
            if (!tool) throw new Error(`Ferramenta desconhecida: ${call.name}`);
            output = await tool.run(source, args, { today });
          } catch (error) {
            console.error("Lumi tool failed", call.name, error);
            failure = "A consulta falhou.";
          }
        }
        yield failure
          ? { type: "tool-end", id: call.call_id, error: failure }
          : { type: "tool-end", id: call.call_id, output };
        input.push(
          { type: "function_call", call_id: call.call_id, name: call.name, arguments: call.arguments },
          {
            type: "function_call_output",
            call_id: call.call_id,
            output: JSON.stringify(failure ? { erro: failure } : output),
          },
        );
      }
    }
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    yield { type: "error", message: userFacingError(error) };
  }
}
