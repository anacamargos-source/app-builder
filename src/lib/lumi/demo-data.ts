import { monthRange, shiftMonth, type Kind } from "@/lib/finance";
import type { Account, FinanceSource, LumiTransaction } from "@/lib/lumi/types";

/** Fictional accounts. Institution names are invented and match no real bank. */
export const DEMO_ACCOUNTS: readonly Account[] = [
  {
    id: "corrente",
    name: "Conta corrente",
    institution: "Banco Aurora (fictício)",
    type: "checking",
    balance_cents: 481237,
  },
  {
    id: "poupanca",
    name: "Poupança",
    institution: "Banco Aurora (fictício)",
    type: "savings",
    balance_cents: 1245000,
  },
  {
    id: "cartao",
    name: "Cartão de crédito",
    institution: "Cartão Brisa (fictício)",
    type: "credit_card",
    balance_cents: -193648,
    credit_limit_cents: 800000,
  },
  {
    id: "investimentos",
    name: "Investimentos",
    institution: "Corretora Vértice (fictícia)",
    type: "investment",
    balance_cents: 2730090,
  },
];

type Template = [day: number, description: string, category: string, kind: Kind, cents: number, account: string];

const E = "expense" as const;
const I = "income" as const;

/** Repeats every month. */
const RECURRING: readonly Template[] = [
  [5, "Salário", "Salário", I, 650000, "corrente"],
  [5, "Aluguel", "Moradia", E, 180000, "corrente"],
  [8, "Condomínio", "Moradia", E, 42000, "corrente"],
  [10, "Conta de luz", "Contas", E, 18740, "corrente"],
  [10, "Internet fibra", "Contas", E, 11990, "corrente"],
  [12, "Plano de celular", "Contas", E, 5990, "cartao"],
  [15, "Academia", "Saúde", E, 9990, "cartao"],
  [18, "Streaming de filmes", "Lazer", E, 3990, "cartao"],
  [20, "Plano de saúde", "Saúde", E, 38900, "corrente"],
];

/** Changes month to month; index 0 is the current month, 1 the previous one, and so on. */
const VARIABLE: readonly (readonly Template[])[] = [
  [
    [2, "Supermercado Bom Lar", "Mercado", E, 41235, "cartao"],
    [3, "Aplicativo de transporte", "Transporte", E, 3480, "cartao"],
    [4, "Padaria da esquina", "Alimentação", E, 2850, "cartao"],
    [6, "Restaurante Sabor da Serra", "Alimentação", E, 12890, "cartao"],
    [7, "Posto de combustível", "Transporte", E, 22000, "cartao"],
    [9, "Farmácia", "Saúde", E, 8640, "cartao"],
    [11, "Feira livre", "Mercado", E, 9300, "corrente"],
    [13, "Cinema", "Lazer", E, 6400, "cartao"],
    [14, "Supermercado Bom Lar", "Mercado", E, 35870, "cartao"],
    [16, "Curso de inglês", "Educação", E, 32000, "corrente"],
    [17, "Projeto freelancer", "Extra", I, 120000, "corrente"],
    [19, "Presente de aniversário", "Outros", E, 15000, "cartao"],
    [22, "Jantar com amigos", "Alimentação", E, 18450, "cartao"],
    [24, "Supermercado Bom Lar", "Mercado", E, 28760, "cartao"],
    [26, "Manutenção do carro", "Transporte", E, 68000, "corrente"],
    [27, "Livraria", "Educação", E, 8990, "cartao"],
  ],
  [
    [2, "Supermercado Bom Lar", "Mercado", E, 38920, "cartao"],
    [4, "Aplicativo de transporte", "Transporte", E, 5210, "cartao"],
    [6, "Lanchonete", "Alimentação", E, 4380, "cartao"],
    [9, "Posto de combustível", "Transporte", E, 21000, "cartao"],
    [11, "Dentista", "Saúde", E, 25000, "corrente"],
    [13, "Supermercado Bom Lar", "Mercado", E, 44150, "cartao"],
    [16, "Curso de inglês", "Educação", E, 32000, "corrente"],
    [19, "Show de música", "Lazer", E, 24000, "cartao"],
    [21, "Restaurante Sabor da Serra", "Alimentação", E, 9870, "cartao"],
    [23, "Rendimento de investimentos", "Investimentos", I, 21480, "investimentos"],
    [25, "Supermercado Bom Lar", "Mercado", E, 30240, "cartao"],
    [28, "Roupas", "Outros", E, 35990, "cartao"],
  ],
  [
    [3, "Supermercado Bom Lar", "Mercado", E, 40510, "cartao"],
    [5, "Aplicativo de transporte", "Transporte", E, 2790, "cartao"],
    [7, "Pizzaria", "Alimentação", E, 8900, "cartao"],
    [9, "Posto de combustível", "Transporte", E, 19500, "cartao"],
    [12, "Farmácia", "Saúde", E, 5420, "cartao"],
    [14, "Supermercado Bom Lar", "Mercado", E, 36780, "cartao"],
    [16, "Curso de inglês", "Educação", E, 32000, "corrente"],
    [18, "Viagem de fim de semana", "Lazer", E, 89000, "cartao"],
    [22, "Projeto freelancer", "Extra", I, 80000, "corrente"],
    [24, "Supermercado Bom Lar", "Mercado", E, 27930, "cartao"],
    [27, "Material de escritório", "Outros", E, 7450, "cartao"],
  ],
];

export const DEMO_MONTHS = VARIABLE.length;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Builds the fictional statement for the month of `today` (YYYY-MM-DD) and the months before it. */
export function buildDemoTransactions(today: string): LumiTransaction[] {
  const currentMonth = today.slice(0, 7);
  const rows: LumiTransaction[] = [];
  VARIABLE.forEach((variable, back) => {
    const month = shiftMonth(currentMonth, -back);
    for (const [day, description, category, kind, amount_cents, account_id] of [...RECURRING, ...variable]) {
      const date = `${month}-${pad(day)}`;
      if (date > today) continue;
      rows.push({
        id: `${date}-${description.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        account_id,
        date,
        description,
        category,
        kind,
        amount_cents,
      });
    }
  });
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.amount_cents - a.amount_cents));
}

export function createDemoSource(today: string): FinanceSource {
  const transactions = buildDemoTransactions(today);
  return {
    id: "demo",
    label: "Dados fictícios de demonstração",
    kind: "demo",
    listAccounts: async () => DEMO_ACCOUNTS.map((account) => ({ ...account })),
    listTransactions: async ({ from, to }) => transactions.filter((row) => row.date >= from && row.date < to),
  };
}

export { monthRange };
