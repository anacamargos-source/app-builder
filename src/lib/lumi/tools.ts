import { z } from "zod";

import { expensePercentages, formatMoney, isValidMonth, monthLabel, monthRange, shiftMonth, type Currency } from "@/lib/finance";
import type { Account, FinanceSource, LumiTransaction } from "@/lib/lumi/types";
import {
  NOT_REPORTED,
  type AccountView,
  type AccountsOutput,
  type AmountView,
  type BalancesOutput,
  type UnavailableOutput,
} from "@/lib/lumi/views";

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

function schema(properties: Record<string, unknown>) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

const TYPE_LABEL: Record<Account["type"], string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  credit_card: "Cartão de crédito",
};

function isCard(account: Account): boolean {
  return account.type === "credit_card";
}

export type BalanceSummary = {
  /** Money in checking and savings accounts. */
  balance_cents: number;
  /** Part of that money free to use, counting only accounts that report it. */
  available_cents: number;
  /** Amount owed on credit cards. */
  debt_cents: number;
  /** Credit still free, counting only cards that report it. */
  available_credit_cents: number;
  /** Sum of the reported limits; null when no card reports one. */
  credit_limit_cents: number | null;
  /** Names of the accounts that do not report each figure. */
  missing: { available: string[]; available_credit: string[]; credit_limit: string[] };
};

/** Money held, debts and credit are added up separately and never netted against each other. */
export function summarizeBalances(accounts: readonly Account[]): BalanceSummary {
  const summary: BalanceSummary = {
    balance_cents: 0,
    available_cents: 0,
    debt_cents: 0,
    available_credit_cents: 0,
    credit_limit_cents: null,
    missing: { available: [], available_credit: [], credit_limit: [] },
  };
  for (const account of accounts) {
    if (isCard(account)) {
      summary.debt_cents += account.current_cents;
      if (account.available_cents === null) summary.missing.available_credit.push(account.name);
      else summary.available_credit_cents += account.available_cents;
      if (account.credit_limit_cents === null) summary.missing.credit_limit.push(account.name);
      else summary.credit_limit_cents = (summary.credit_limit_cents ?? 0) + account.credit_limit_cents;
    } else {
      summary.balance_cents += account.current_cents;
      if (account.available_cents === null) summary.missing.available.push(account.name);
      else summary.available_cents += account.available_cents;
    }
  }
  return summary;
}

/** Newest first, optionally for one account. */
export function latestTransactions(
  rows: readonly LumiTransaction[],
  limit: number,
  accountId?: string | null,
): LumiTransaction[] {
  return rows
    .filter((row) => !accountId || row.account_id === accountId)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, limit);
}

/** Money in and money out per category, largest movement first. */
export function movementsByCategory(rows: readonly LumiTransaction[]) {
  const totals = new Map<string, { income_cents: number; expense_cents: number; count: number }>();
  for (const row of rows) {
    const entry = totals.get(row.category) ?? { income_cents: 0, expense_cents: 0, count: 0 };
    if (row.kind === "income") entry.income_cents += row.amount_cents;
    else entry.expense_cents += row.amount_cents;
    entry.count += 1;
    totals.set(row.category, entry);
  }
  return [...totals.entries()]
    .map(([category, entry]) => ({ category, ...entry }))
    .sort((a, b) => b.income_cents + b.expense_cents - (a.income_cents + a.expense_cents));
}

function money(cents: number | null, currency: Currency): string {
  return cents === null ? NOT_REPORTED : formatMoney(cents, currency);
}

function accountView(account: Account): AccountView {
  const valores: AmountView[] = isCard(account)
    ? [
        { rotulo: "Dívida", valor: money(account.current_cents, account.currency), natureza: "divida" },
        { rotulo: "Crédito disponível", valor: money(account.available_cents, account.currency), natureza: "credito" },
        { rotulo: "Limite de crédito", valor: money(account.credit_limit_cents, account.currency), natureza: "limite" },
      ]
    : [
        { rotulo: "Saldo", valor: money(account.current_cents, account.currency), natureza: "dinheiro" },
        { rotulo: "Disponível", valor: money(account.available_cents, account.currency), natureza: "dinheiro" },
      ];
  return { id: account.id, nome: account.name, tipo: TYPE_LABEL[account.type], valores };
}

function listNames(names: readonly string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names.at(-1) ?? ""}`;
}

function balancesOutput(accounts: readonly Account[]): BalancesOutput {
  const summary = summarizeBalances(accounts);
  const currency = accounts[0]?.currency ?? "USD";
  const cards = accounts.filter(isCard);
  const observacoes: string[] = [];
  const { missing } = summary;
  if (missing.available.length > 0) {
    observacoes.push(`Valor disponível não informado para: ${listNames(missing.available)}.`);
  }
  if (missing.available_credit.length > 0) {
    observacoes.push(
      `Crédito disponível não informado para: ${listNames(missing.available_credit)}. O total de crédito disponível considera só os cartões que informam esse valor.`,
    );
  }
  if (cards.length > 0 && missing.credit_limit.length === cards.length) {
    observacoes.push("Nenhum cartão informa o limite de crédito total.");
  } else if (missing.credit_limit.length > 0) {
    observacoes.push(`Limite de crédito não informado para: ${listNames(missing.credit_limit)}.`);
  }
  return {
    resumo: [
      { rotulo: "Saldo em conta", valor: money(summary.balance_cents, currency), natureza: "dinheiro" },
      { rotulo: "Dinheiro disponível", valor: money(summary.available_cents, currency), natureza: "dinheiro" },
      { rotulo: "Dívidas no cartão", valor: money(summary.debt_cents, currency), natureza: "divida" },
      { rotulo: "Crédito disponível", valor: money(summary.available_credit_cents, currency), natureza: "credito" },
      { rotulo: "Limite de crédito", valor: money(summary.credit_limit_cents, currency), natureza: "limite" },
    ],
    observacoes,
    contas: accounts.map(accountView),
  };
}

function transactionsUnavailable(source: FinanceSource): UnavailableOutput {
  return {
    disponivel: false,
    aviso:
      source.kind === "demo"
        ? "A amostra local de demonstração traz apenas contas e saldos. Ela não inclui transações, então não há movimentações nem categorias para mostrar."
        : "Esta fonte de dados não fornece transações.",
  };
}

function transactionView(row: LumiTransaction, accounts: readonly Account[]) {
  return {
    data: row.date,
    descricao: row.description,
    categoria: row.category,
    tipo: row.kind === "income" ? "entrada" : "saída",
    valor: formatMoney(row.amount_cents, row.currency),
    conta: accounts.find((account) => account.id === row.account_id)?.name ?? "não informada",
  };
}

const RECENT_MONTHS = 3;

export const LUMI_TOOLS: readonly LumiTool[] = [
  {
    name: "listar_contas",
    label: "Consultando contas",
    description:
      "Lista as contas do usuário com tipo e valores de cada uma: saldo e disponível (contas), dívida, crédito disponível e limite (cartões).",
    inputSchema: schema({}),
    run: async (source): Promise<AccountsOutput | UnavailableOutput> => source.kind === "supabase"
      ? { disponivel: false, aviso: "Os lançamentos não incluem contas bancárias. Não há contas para consultar." }
      : { contas: (await source.listAccounts()).map(accountView) },
  },
  {
    name: "consultar_saldos",
    label: "Consultando saldos",
    description:
      "Totais já somados, separando dinheiro em conta, dinheiro disponível, dívidas no cartão, crédito disponível e limite de crédito, além dos valores de cada conta.",
    inputSchema: schema({}),
    run: async (source): Promise<BalancesOutput | UnavailableOutput> => source.kind === "supabase"
      ? { disponivel: false, aviso: "Os lançamentos não informam saldo bancário, dinheiro disponível, dívidas ou crédito. Consulte as movimentações por categoria para ver entradas e saídas do período." }
      : balancesOutput(await source.listAccounts()),
  },
  {
    name: "ultimas_transacoes",
    label: "Buscando últimas transações",
    description:
      "As transações mais recentes, da mais nova para a mais antiga, com filtro opcional por conta. Informa quando a fonte de dados não tem transações.",
    inputSchema: schema({
      conta_id: { type: ["string", "null"], description: "Id da conta (de listar_contas), ou null para todas." },
      limite: { type: ["integer", "null"], description: "Quantas transações trazer (1 a 50). Use null para 10." },
    }),
    run: async (source, raw, ctx) => {
      const input = z.object({ conta_id: z.string().nullish(), limite: z.number().int().nullish() }).parse(raw);
      if (!source.hasTransactions) return transactionsUnavailable(source);
      const limit = Math.min(50, Math.max(1, input.limite ?? 10));
      const month = ctx.today.slice(0, 7);
      const range = { from: monthRange(shiftMonth(month, 1 - RECENT_MONTHS)).from, to: monthRange(month).to };
      if (source.kind === "supabase" && input.conta_id) return { disponivel: false, aviso: "Os lançamentos não têm conta bancária associada; consulte sem filtro por conta." };
      const [rows, accounts] = await Promise.all([source.listTransactions({ ...range, limit }), source.listAccounts()]);
      const latest = latestTransactions(rows, limit, input.conta_id);
      return {
        disponivel: true,
        periodo: `últimos ${RECENT_MONTHS} meses`,
        encontradas: latest.length,
        transacoes: latest.map((row) => transactionView(row, accounts)),
      };
    },
  },
  {
    name: "movimentacoes_por_categoria",
    label: "Somando movimentações por categoria",
    description:
      "Entradas e saídas de um mês somadas por categoria. Nos lançamentos reais em BRL, calcula despesas / receitas * 100 e o percentual restante da receita. Informa quando não há receitas ou dados suficientes para calcular.",
    inputSchema: schema({
      mes: { type: ["string", "null"], description: "Mês no formato AAAA-MM. Use null para o mês atual." },
    }),
    run: async (source, raw, ctx) => {
      const input = z.object({ mes: z.string().nullish() }).parse(raw);
      if (!source.hasTransactions) return transactionsUnavailable(source);
      const month = isValidMonth(input.mes) ? input.mes : ctx.today.slice(0, 7);
      if (source.categoryTotals) {
        const totals = await source.categoryTotals(monthRange(month));
        const grouped = new Map<string, { income: number; expense: number }>();
        let income = 0;
        let expense = 0;
        for (const row of totals) {
          const entry = grouped.get(row.category) ?? { income: 0, expense: 0 };
          if (row.kind === "income") { entry.income += row.total_cents; income += row.total_cents; }
          else { entry.expense += row.total_cents; expense += row.total_cents; }
          grouped.set(row.category, entry);
        }
        return {
          disponivel: true,
          mes: monthLabel(month),
          percentuais: source.kind === "supabase"
            ? expensePercentages(income, expense)
            : { disponivel: false, aviso: "Os percentuais estão disponíveis exclusivamente para os lançamentos reais em BRL." },
          resumo: [
            { rotulo: "Entradas", valor: formatMoney(income, "BRL"), natureza: "dinheiro" },
            { rotulo: "Saídas", valor: formatMoney(expense, "BRL"), natureza: "divida" },
            { rotulo: "Resultado dos lançamentos", valor: formatMoney(income - expense, "BRL"), natureza: "dinheiro" },
          ],
          observacoes: ["Resultado de entradas menos saídas no período; não é saldo bancário."],
          contas: [],
          categorias: [...grouped.entries()].sort((a, b) => b[1].expense + b[1].income - a[1].expense - a[1].income)
            .map(([categoria, entry]) => ({ categoria, entradas: formatMoney(entry.income, "BRL"), saidas: formatMoney(entry.expense, "BRL") })),
        };
      }
      const rows = await source.listTransactions(monthRange(month));
      const currency = rows[0]?.currency ?? "USD";
      return {
        disponivel: true,
        mes: monthLabel(month),
        transacoes: rows.length,
        categorias: movementsByCategory(rows).map((row) => ({
          categoria: row.category,
          entradas: formatMoney(row.income_cents, currency),
          saidas: formatMoney(row.expense_cents, currency),
          transacoes: row.count,
        })),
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
