import { GatewayError, streamResponse, type ResponsesInputItem } from "@lovable.dev/ai-gateway";

import { diagnosisRequested, type ChatRequest, type ChatStreamEvent } from "@/lib/lumi/chat-protocol";
import { createSupabaseSource } from "@/lib/lumi/supabase-source.server";
import { LUMI_TOOLS, findTool } from "@/lib/lumi/tools";
import type { FinanceSource } from "@/lib/lumi/types";

const MAX_TOOL_ROUNDS = 6;

function todayInBrazil(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/**
 * The one place that selects the request-scoped source; never falls back on authentication failure.
 */
function resolveFinanceSource(request: Request): Promise<FinanceSource> {
  return createSupabaseSource(request);
}

function instructions(today: string, source: FinanceSource): string {
  return [
    "Você é a Lumi, uma assistente financeira pessoal. Responda sempre em português brasileiro, com tom acolhedor, claro e direto.",
    `Hoje é ${today} (AAAA-MM-DD). "Este mês" é o mês de hoje.`,
    `Fonte de dados atual: ${source.label}. São os lançamentos reais registrados pelo usuário na Lumi, não dados bancários. Não existe conexão com a Plaid, com a Pluggy nem com nenhum banco. Não há contas nem saldos bancários nesta fonte. Nunca use as contas fictícias de conversas anteriores.`,
    "Para qualquer conta, saldo, dívida, limite ou transação, consulte as ferramentas e use somente o que elas retornam. Nunca invente transações, categorias, datas, valores, tendências ou análises. Não some, subtraia nem estime valores por conta própria: use os totais que as ferramentas já trazem.",
    'Quando uma ferramenta retornar "disponivel": false ou falhar, explique a limitação sem inventar dados ou recorrer à demonstração. Ofereça as consultas disponíveis de lançamentos e categorias.',
    "Os lançamentos são em reais (BRL). Repita os valores já formatados pelas ferramentas, sem converter moeda. O resultado de entradas menos saídas é resultado dos lançamentos do período, nunca saldo bancário.",
    "Trate sempre em separado: dinheiro disponível (contas corrente e poupança), dívidas (cartões de crédito) e crédito (crédito disponível e limite). Dívida não é saldo, e crédito disponível não é dinheiro do usuário. Não calcule patrimônio líquido nem abata dívidas do saldo.",
    "Formato: comece com a resposta em uma frase. Use tabela Markdown para comparar contas ou listar transações e categorias. Feche com um resumo curto (uma ou duas frases). A interface já mostra cartões com os dados de listar_contas e consultar_saldos logo acima do seu texto, então não repita tudo: destaque o que responde à pergunta.",
    "Não use títulos grandes. Seja breve. Não dê recomendação de investimento ou de crédito; ofereça apenas orientações gerais de organização financeira, sem números que não vieram das ferramentas.",
    "Gere diagnóstico financeiro somente quando solicitado na mensagem atual, usando diagnostico_financeiro, com o mês pedido ou null para o atual. Não execute nem refaça diagnósticos em perguntas comuns ou por causa do histórico da conversa. Explique apenas evidências retornadas: nunca invente recorrências, tendências, anomalias, gastos excessivos ou economias garantidas. O histórico financeiro vem da ferramenta, não das mensagens anteriores. Seções vazias não permitem conclusões. A interface mostra os cartões: acrescente uma análise textual curta com fatos e limitações, sem repetir todos os dados.",
    "Se a pergunta não for sobre finanças pessoais, diga gentilmente que você ajuda com contas, saldos, transações e movimentações por categoria.",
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
  httpRequest: Request,
  request: ChatRequest,
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  const today = todayInBrazil();
  const input: ResponsesInputItem[] = request.messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));

  try {
    const source = await resolveFinanceSource(httpRequest);
    const allowDiagnosis = diagnosisRequested(request.messages);
    const requestTools = tools.filter(tool => allowDiagnosis || tool.name !== "diagnostico_financeiro");
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = await streamResponse(
        {
          model: "openai/gpt-6-astra",
          instructions: instructions(today, source),
          input,
          tools: requestTools,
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
            if (call.name === "diagnostico_financeiro" && !allowDiagnosis) throw new Error("Diagnóstico não solicitado.");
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
