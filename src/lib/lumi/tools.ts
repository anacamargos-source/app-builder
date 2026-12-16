import { z } from "zod";

import { formatBRL, isValidMonth, monthLabel, monthRange, shiftMonth } from "@/lib/finance";
import type { Account, FinanceSource, LumiTransaction } from "@/lib/lumi/types";

/**
 * Lumi's tools, described the way MCP describes tools (name, description, JSON Schema input).
 * Tools from a future MCP server can be appended to this list without touching the chat loop.
 */
export type LumiTool = {
  name: string;
  /** Short Portuguese label shown in the chat while the tool runs. */
  label: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run(source: FinanceSource, rawInput: unknown, ctx: ToolContext): Promise<unknown>;
};

export type ToolContext = { today: string };

const monthProp = {
  type: ["string", "null"],
  description: "Mês no formato AAAA-MM. Use null para o mês atual.",
};

function schema(properties: Record<string, unknown>) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

const monthInput = z.string().nullish();

function resolveMonth(value: string | null | undefined, ctx: ToolContext): string {
  return isValidMonth(value) ? value : ctx.today.slice(0, 7);
}

const TYPE_LABEL: Record<Account["type"], string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  credit_card: "Cartão de crédito",
  investment: "Investimentos",
};

export type BalanceSummary = {
  available_cents: number;
  invested_cents: number;
  card_bill_cents: number;
  net_worth_cents: number;
};

/** Available = checking + savings; net worth = everything held minus the card bill. */
export function summarizeBalances(accounts: readonly Account[]): BalanceSummary {
  let available = 0;
  let invested = 0;
  let bill = 0;
  for (const account of accounts) {
    if (account.type === "checking" || account.type === "savings") available += account.balance_cents;
    else if (account.type === "investment") invested += account.balance_cents;
    else bill += -account.balance_cents;
  }
  return {
    available_cents: available,
    invested_cents: invested,
    card_bill_cents: bill,
    net_worth_cents: available + invested - bill,
  };
}

export function monthTotals(rows: readonly LumiTransaction[]) {
  let income = 0;
  let expense = 0;
  for (const row of rows) {
    if (row.kind === "income") income += row.amount_cents;
    else expense += row.amount_cents;
  }
  return { income_cents: income, expense_cents: expense, balance_cents: income - expense };
}

export function topExpenses(rows: readonly LumiTransaction[], limit: number): LumiTransaction[] {
  return rows
    .filter((row) => row.kind === "expense")
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .slice(0, limit);
}

export function expensesByCategory(rows: readonly LumiTransaction[]) {
  const totals = new Map<string, number>();
  let all = 0;
  for (const row of rows) {
    if (row.kind !== "expense") continue;
    totals.set(row.category, (totals.get(row.category) ?? 0) + row.amount_cents);
    all += row.amount_cents;
  }
  return [...totals.entries()]
    .map(([category, total_cents]) => ({
      category,
      total_cents,
      percent: all === 0 ? 0 : Math.round((total_cents / all) * 1000) / 10,
    }))
    .sort((a, b) => b.total_cents - a.total_cents);
}

function accountView(account: Account) {
  return {
    id: account.id,
    nome: account.name,
    instituicao: account.institution,
    tipo: TYPE_LABEL[account.type],
    saldo: formatBRL(account.balance_cents),
    ...(account.credit_limit_cents !== undefined
      ? {
          fatura_atual: formatBRL(-account.balance_cents),
          limite: formatBRL(account.credit_limit_cents),
          limite_disponivel: formatBRL(account.credit_limit_cents + account.balance_cents),
        }
      : {}),
  };
}

function transactionView(row: LumiTransaction, accounts: readonly Account[]) {
  return {
    data: row.date,
    descricao: row.description,
    categoria: row.category,
    tipo: row.kind === "income" ? "ganho" : "gasto",
    valor: formatBRL(row.amount_cents),
    conta: accounts.find((account) => account.id === row.account_id)?.name ?? row.account_id,
  };
}

async function monthRows(source: FinanceSource, month: string) {
  return source.listTransactions(monthRange(month));
}

export const LUMI_TOOLS: readonly LumiTool[] = [
  {
    name: "listar_contas",
    label: "Consultando contas",
    description: "Lista as contas do usuário com instituição, tipo e saldo de cada uma.",
    inputSchema: schema({}),
    run: async (source) => ({ contas: (await source.listAccounts()).map(accountView) }),
  },
  {
    name: "consultar_saldo",
    label: "Consultando saldo",
    description:
      "Saldo atual: disponível (conta corrente + poupança), investido, fatura do cartão e patrimônio líquido, com o saldo de cada conta.",
    inputSchema: schema({}),
    run: async (source) => {
      const accounts = await source.listAccounts();
      const summary = summarizeBalances(accounts);
      return {
        saldo_disponivel: formatBRL(summary.available_cents),
        investimentos: formatBRL(summary.invested_cents),
        fatura_do_cartao: formatBRL(summary.card_bill_cents),
        patrimonio_liquido: formatBRL(summary.net_worth_cents),
        contas: accounts.map(accountView),
      };
    },
  },
  {
    name: "resumo_do_mes",
    label: "Calculando o resumo do mês",
    description: "Total de ganhos, total de gastos e resultado de um mês, com comparação ao mês anterior.",
    inputSchema: schema({ mes: monthProp }),
    run: async (source, raw, ctx) => {
      const month = resolveMonth(z.object({ mes: monthInput }).parse(raw).mes, ctx);
      const previous = shiftMonth(month, -1);
      const [current, before] = await Promise.all([monthRows(source, month), monthRows(source, previous)]);
      const totals = monthTotals(current);
      const prior = monthTotals(before);
      return {
        mes: monthLabel(month),
        parcial: month === ctx.today.slice(0, 7) ? `até ${ctx.today}` : null,
        ganhos: formatBRL(totals.income_cents),
        gastos: formatBRL(totals.expense_cents),
        resultado: formatBRL(totals.balance_cents),
        lancamentos: current.length,
        mes_anterior: {
          mes: monthLabel(previous),
          ganhos: formatBRL(prior.income_cents),
          gastos: formatBRL(prior.expense_cents),
          resultado: formatBRL(prior.balance_cents),
        },
      };
    },
  },
  {
    name: "maiores_despesas",
    label: "Buscando as maiores despesas",
    description: "As maiores despesas de um mês, da maior para a menor.",
    inputSchema: schema({
      mes: monthProp,
      limite: { type: ["integer", "null"], description: "Quantas despesas trazer (1 a 20). Use null para 5." },
    }),
    run: async (source, raw, ctx) => {
      const input = z.object({ mes: monthInput, limite: z.number().int().nullish() }).parse(raw);
      const month = resolveMonth(input.mes, ctx);
      const limit = Math.min(20, Math.max(1, input.limite ?? 5));
      const [rows, accounts] = await Promise.all([monthRows(source, month), source.listAccounts()]);
      return {
        mes: monthLabel(month),
        despesas: topExpenses(rows, limit).map((row) => transactionView(row, accounts)),
      };
    },
  },
  {
    name: "gastos_por_categoria",
    label: "Somando gastos por categoria",
    description: "Total gasto em cada categoria em um mês, com a participação percentual de cada uma.",
    inputSchema: schema({ mes: monthProp }),
    run: async (source, raw, ctx) => {
      const month = resolveMonth(z.object({ mes: monthInput }).parse(raw).mes, ctx);
      const rows = await monthRows(source, month);
      return {
        mes: monthLabel(month),
        total_gasto: formatBRL(monthTotals(rows).expense_cents),
        categorias: expensesByCategory(rows).map((row) => ({
          categoria: row.category,
          total: formatBRL(row.total_cents),
          percentual: `${String(row.percent).replace(".", ",")}%`,
        })),
      };
    },
  },
  {
    name: "buscar_transacoes",
    label: "Buscando transações",
    description:
      "Lista transações de um mês, com filtros opcionais por categoria, conta, tipo (gasto ou ganho) e texto da descrição.",
    inputSchema: schema({
      mes: monthProp,
      categoria: { type: ["string", "null"], description: "Nome exato da categoria, ou null." },
      conta_id: { type: ["string", "null"], description: "Id da conta (de listar_contas), ou null." },
      tipo: { type: ["string", "null"], enum: ["gasto", "ganho", null], description: "gasto, ganho ou null." },
      texto: { type: ["string", "null"], description: "Trecho da descrição a procurar, ou null." },
      limite: { type: ["integer", "null"], description: "Máximo de transações (1 a 50). Use null para 20." },
    }),
    run: async (source, raw, ctx) => {
      const input = z
        .object({
          mes: monthInput,
          categoria: z.string().nullish(),
          conta_id: z.string().nullish(),
          tipo: z.enum(["gasto", "ganho"]).nullish(),
          texto: z.string().nullish(),
          limite: z.number().int().nullish(),
        })
        .parse(raw);
      const month = resolveMonth(input.mes, ctx);
      const limit = Math.min(50, Math.max(1, input.limite ?? 20));
      const text = input.texto?.trim().toLowerCase();
      const category = input.categoria?.trim().toLowerCase();
      const [rows, accounts] = await Promise.all([monthRows(source, month), source.listAccounts()]);
      const matches = rows.filter(
        (row) =>
          (!category || row.category.toLowerCase() === category) &&
          (!input.conta_id || row.account_id === input.conta_id) &&
          (!input.tipo || (input.tipo === "ganho") === (row.kind === "income")) &&
          (!text || row.description.toLowerCase().includes(text)),
      );
      return {
        mes: monthLabel(month),
        encontradas: matches.length,
        soma: formatBRL(matches.reduce((sum, row) => sum + row.amount_cents, 0)),
        transacoes: matches.slice(0, limit).map((row) => transactionView(row, accounts)),
      };
    },
  },
];

export function findTool(name: string): LumiTool | undefined {
  return LUMI_TOOLS.find((tool) => tool.name === name);
}

export function toolLabel(name: string): string {
  return findTool(name)?.label ?? name;
}
