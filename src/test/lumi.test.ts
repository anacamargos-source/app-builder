import { describe, expect, it } from "vitest";

import { formatMoney } from "@/lib/finance";
import { DEMO_ACCOUNTS, createDemoSource } from "@/lib/lumi/demo-data";
import { LUMI_TOOLS, findTool, latestTransactions, movementsByCategory, summarizeBalances } from "@/lib/lumi/tools";
import type { FinanceSource, LumiTransaction } from "@/lib/lumi/types";
import { accountsOutputSchema, balancesOutputSchema } from "@/lib/lumi/views";

const TODAY = "2026-12-16";
const source = createDemoSource();
const ctx = { today: TODAY };

function tx(id: string, date: string, category: string, kind: "income" | "expense", cents: number): LumiTransaction {
  return {
    id,
    account_id: "plaid-checking",
    date,
    description: id,
    category,
    kind,
    amount_cents: cents,
    currency: "USD",
  };
}

const ROWS = [
  tx("a", "2026-12-02", "Food", "expense", 1200),
  tx("b", "2026-12-10", "Travel", "expense", 5000),
  tx("c", "2026-12-05", "Food", "expense", 800),
  tx("d", "2026-12-01", "Payroll", "income", 3000),
];

/** Stands in for a future MCP-backed source that does have transactions. */
const sourceWithTransactions: FinanceSource = {
  ...source,
  id: "test",
  kind: "mcp",
  hasTransactions: true,
  listTransactions: async ({ from, to }) => ROWS.filter((row) => row.date >= from && row.date < to),
};

describe("valores em dólares", () => {
  it("writes dollars as US$ 110,00 without converting", () => {
    expect(formatMoney(11000, "USD")).toBe("US$ 110,00");
    expect(formatMoney(502000, "USD")).toBe("US$ 5.020,00");
  });
});

describe("amostra de demonstração", () => {
  it("has exactly the four specified accounts", async () => {
    const { contas } = accountsOutputSchema.parse(await findTool("listar_contas")?.run(source, {}, ctx));
    const values = Object.fromEntries(
      contas.map((conta) => [conta.nome, Object.fromEntries(conta.valores.map((v) => [v.rotulo, v.valor]))]),
    );
    expect(values).toEqual({
      "Plaid Checking": { Saldo: "US$ 110,00", Disponível: "US$ 100,00" },
      "Plaid Saving": { Saldo: "US$ 210,00", Disponível: "US$ 200,00" },
      "Plaid Credit Card": {
        Dívida: "US$ 410,00",
        "Crédito disponível": "não informado",
        "Limite de crédito": "não informado",
      },
      "Plaid Business Credit Card": {
        Dívida: "US$ 5.020,00",
        "Crédito disponível": "US$ 4.980,00",
        "Limite de crédito": "não informado",
      },
    });
  });

  it("has no transactions", async () => {
    expect(source.hasTransactions).toBe(false);
    expect(await source.listTransactions({ from: "2000-01-01", to: "2100-01-01" })).toEqual([]);
  });
});

describe("saldos da Lumi", () => {
  it("keeps money available, debts and credit apart", () => {
    expect(summarizeBalances(DEMO_ACCOUNTS)).toEqual({
      balance_cents: 32000,
      available_cents: 30000,
      debt_cents: 543000,
      available_credit_cents: 498000,
      credit_limit_cents: null,
      missing: {
        available: [],
        available_credit: ["Plaid Credit Card"],
        credit_limit: ["Plaid Credit Card", "Plaid Business Credit Card"],
      },
    });
  });

  it("reports the totals in dollars and says what is not reported", async () => {
    const result = balancesOutputSchema.parse(await findTool("consultar_saldos")?.run(source, {}, ctx));
    expect(Object.fromEntries(result.resumo.map((v) => [v.rotulo, v.valor]))).toEqual({
      "Saldo em conta": "US$ 320,00",
      "Dinheiro disponível": "US$ 300,00",
      "Dívidas no cartão": "US$ 5.430,00",
      "Crédito disponível": "US$ 4.980,00",
      "Limite de crédito": "não informado",
    });
    expect(result.observacoes.join(" ")).toContain("Plaid Credit Card");
    expect(result.observacoes.join(" ")).toContain("Nenhum cartão informa o limite");
  });
});

describe("transações", () => {
  it("says transactions are unavailable instead of inventing them", async () => {
    for (const name of ["ultimas_transacoes", "movimentacoes_por_categoria"]) {
      const result = (await findTool(name)?.run(source, {}, ctx)) as Record<string, unknown>;
      expect(result["disponivel"]).toBe(false);
      expect(String(result["aviso"])).toContain("não inclui transações");
      expect(result["transacoes"]).toBeUndefined();
      expect(result["categorias"]).toBeUndefined();
    }
  });

  it("lists the newest transactions first when a source has them", async () => {
    expect(latestTransactions(ROWS, 2).map((row) => row.id)).toEqual(["b", "c"]);
    const result = (await findTool("ultimas_transacoes")?.run(sourceWithTransactions, { limite: 1 }, ctx)) as {
      transacoes: { descricao: string; valor: string }[];
    };
    expect(result.transacoes).toEqual([expect.objectContaining({ descricao: "b", valor: "US$ 50,00" })]);
  });

  it("adds money in and out per category", () => {
    expect(movementsByCategory(ROWS)).toEqual([
      { category: "Travel", income_cents: 0, expense_cents: 5000, count: 1 },
      { category: "Payroll", income_cents: 3000, expense_cents: 0, count: 1 },
      { category: "Food", income_cents: 0, expense_cents: 2000, count: 2 },
    ]);
  });
});

describe("ferramentas da Lumi", () => {
  it("every tool runs against the demo source with empty-ish input", async () => {
    for (const tool of LUMI_TOOLS) {
      const props = Object.keys((tool.inputSchema["properties"] ?? {}) as object);
      const input = Object.fromEntries(props.map((key) => [key, null]));
      await expect(tool.run(source, input, ctx)).resolves.toBeTruthy();
    }
  });
});
