export type Kind = "expense" | "income";

export const EXPENSE_CATEGORIES = [
  "Moradia",
  "Mercado",
  "Transporte",
  "Alimentação",
  "Saúde",
  "Lazer",
  "Contas",
  "Educação",
  "Outros",
] as const;

export const INCOME_CATEGORIES = ["Salário", "Extra", "Investimentos", "Presente", "Outros"] as const;

export const AUTH_LOCALE = "pt-BR";

const MAX_CENTS = 2_000_000_000;

/** Reads an amount typed the Brazilian way ("1.234,56", "12,5", "40") into cents. */
export function parseAmountToCents(input: string): number | null {
  const raw = input.replace(/R\$/gi, "").replace(/\s/g, "");
  if (!raw) return null;
  let normalized: string;
  if (raw.includes(",")) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, "");
  } else {
    normalized = raw;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  if (!Number.isFinite(cents) || cents <= 0 || cents > MAX_CENTS) return null;
  return cents;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBRL(cents: number): string {
  return brl.format(cents / 100).replace(/\u00a0/g, " ");
}

export type Currency = "USD" | "BRL";

const formatters: Record<Currency, Intl.NumberFormat> = {
  BRL: brl,
  USD: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" }),
};

/** Money in its own currency, written the Brazilian way: "US$ 110,00", "R$ 110,00". Never converts. */
export function formatMoney(cents: number, currency: Currency): string {
  return formatters[currency].format(cents / 100).replace(/\u00a0/g, " ");
}

export type Summary = { income: number; expense: number; balance: number };

/** Uses integer cents; zero income has no defined percentage. Never caps overspending. */
export function expensePercentages(incomeCents: number, expenseCents: number) {
  if (!Number.isSafeInteger(incomeCents) || !Number.isSafeInteger(expenseCents) || incomeCents < 0 || expenseCents < 0) {
    return { disponivel: false as const, aviso: "Não foi possível calcular os percentuais: valores inválidos no período." };
  }
  if (incomeCents === 0) {
    return { disponivel: false as const, aviso: "Não há receitas no período. O percentual de despesas e o percentual restante não podem ser calculados." };
  }
  const expense = (expenseCents / incomeCents) * 100;
  const remaining = 100 - expense;
  const format = (value: number) => `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}%`;
  return {
    disponivel: true as const,
    despesas_sobre_receitas: format(expense),
    receita_restante: format(remaining),
  };
}

/** The month's balance is everything earned minus everything spent. */
export function summarize(rows: ReadonlyArray<{ kind: string; total_cents: number }>): Summary {
  let income = 0;
  let expense = 0;
  for (const row of rows) {
    if (row.kind === "income") income += row.total_cents;
    else if (row.kind === "expense") expense += row.total_cents;
  }
  return { income, expense, balance: income - expense };
}

/** Null means no records, not a recorded zero. Absolute baseline keeps negative net results meaningful. */
export function compareMonthlyAmount(current: number | null, previous: number | null) {
  if ([current, previous].some(value => value !== null && !Number.isSafeInteger(value))) {
    throw new Error("Valores inválidos na comparação mensal.");
  }
  if (current === null || previous === null) {
    return { current, previous, difference: null, percentage: null, direction: "indisponivel" as const,
      reason: "Sem lançamentos em um dos meses; comparação indisponível." };
  }
  if (![current, previous, current - previous].every(Number.isSafeInteger)) {
    throw new Error("Valores inválidos na comparação mensal.");
  }
  const difference = current - previous;
  return {
    current, previous, difference,
    percentage: previous === 0 ? null : (difference / Math.abs(previous)) * 100,
    direction: difference > 0 ? "aumento" as const : difference < 0 ? "reducao" as const : "igual" as const,
    reason: previous === 0 ? "O valor do mês anterior é zero; variação percentual indefinida." : null,
  };
}

/** Only actual categories are compared; a known month without that category has zero expenses. */
export function compareMonthlyTotals(
  current: ReadonlyArray<{ kind: string; category: string; total_cents: number }>,
  previous: ReadonlyArray<{ kind: string; category: string; total_cents: number }>,
) {
  for (const row of [...current, ...previous]) {
    if (!Number.isSafeInteger(row.total_cents) || row.total_cents < 0 || !["income", "expense"].includes(row.kind)) {
      throw new Error("Totais inválidos na comparação mensal.");
    }
  }
  const currentSummary = summarize(current);
  const previousSummary = summarize(previous);
  const indicators = (["income", "expense", "balance"] as const).map((key) => ({
    key,
    ...compareMonthlyAmount(current.length ? currentSummary[key] : null, previous.length ? previousSummary[key] : null),
  }));
  const expenses = (rows: typeof current) => {
    const totals = new Map<string, number>();
    for (const row of rows) if (row.kind === "expense") totals.set(row.category, (totals.get(row.category) ?? 0) + row.total_cents);
    return totals;
  };
  const currentExpenses = expenses(current);
  const previousExpenses = expenses(previous);
  const categories = [...new Set([...currentExpenses.keys(), ...previousExpenses.keys()])].sort().map((category) => ({
    category,
    currentHasExpenses: currentExpenses.has(category),
    previousHasExpenses: previousExpenses.has(category),
    ...compareMonthlyAmount(current.length ? currentExpenses.get(category) ?? 0 : null, previous.length ? previousExpenses.get(category) ?? 0 : null),
  }));
  return { currentHasData: current.length > 0, previousHasData: previous.length > 0, indicators, categories };
}

/** Diagnosis facts are deterministic; a comparison is not a recurring behaviour or a trend. */
export function financialDiagnosis(
  current: ReadonlyArray<{ kind: string; category: string; total_cents: number }>,
  previous: ReadonlyArray<{ kind: string; category: string; total_cents: number }>,
) {
  const comparison = compareMonthlyTotals(current, previous);
  const summary = comparison.currentHasData ? summarize(current) : null;
  const categories = comparison.categories.filter(row => row.currentHasExpenses).map(row => ({
    category: row.category,
    amount_cents: row.current ?? 0,
    share: summary && summary.expense > 0 ? ((row.current ?? 0) / summary.expense) * 100 : null,
  })).sort((a, b) => b.amount_cents - a.amount_cents || a.category.localeCompare(b.category));
  const expenseChange = comparison.indicators.find(row => row.key === "expense");
  return { summary, comparison, categories, expenseChange };
}

export function isValidMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function monthOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function dayOf(date: Date): string {
  return `${monthOf(date)}-${pad(date.getDate())}`;
}

function parts(month: string): [number, number] {
  const [y, m] = month.split("-");
  return [Number(y), Number(m)];
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = parts(month);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** First day of the month (inclusive) and first day of the next one (exclusive). */
export function monthRange(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: `${shiftMonth(month, 1)}-01` };
}

export function monthLabel(month: string): string {
  const [y, m] = parts(month);
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    new Date(y, m - 1, 1),
  );
}

export function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short" }).format(
    new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1),
  );
}
