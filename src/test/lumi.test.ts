import { describe, expect, it } from "vitest";

import { DEMO_ACCOUNTS, buildDemoTransactions, createDemoSource } from "@/lib/lumi/demo-data";
import {
  LUMI_TOOLS,
  expensesByCategory,
  findTool,
  monthTotals,
  summarizeBalances,
  topExpenses,
} from "@/lib/lumi/tools";

const TODAY = "2026-12-16";
const source = createDemoSource(TODAY);
const ctx = { today: TODAY };

describe("saldo da Lumi", () => {
  it("counts checking plus savings as available and subtracts the card bill from net worth", () => {
    expect(summarizeBalances(DEMO_ACCOUNTS)).toEqual({
      available_cents: 481237 + 1245000,
      invested_cents: 2730090,
      card_bill_cents: 193648,
      net_worth_cents: 481237 + 1245000 + 2730090 - 193648,
    });
  });
});

describe("dados fictícios", () => {
  it("never shows transactions dated after today", () => {
    const rows = buildDemoTransactions(TODAY);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.date <= TODAY)).toBe(true);
  });

  it("covers the current month and earlier months", async () => {
    expect((await source.listTransactions({ from: "2026-12-01", to: "2027-01-01" })).length).toBeGreaterThan(5);
    expect((await source.listTransactions({ from: "2026-11-01", to: "2026-12-01" })).length).toBeGreaterThan(5);
  });
});

describe("gastos do mês", () => {
  it("sums spending and earnings separately", async () => {
    const rows = await source.listTransactions({ from: "2026-11-01", to: "2026-12-01" });
    const totals = monthTotals(rows);
    expect(totals.income_cents).toBe(650000 + 21480);
    expect(totals.balance_cents).toBe(totals.income_cents - totals.expense_cents);
  });

  it("ranks the largest expenses first and leaves earnings out", async () => {
    const rows = await source.listTransactions({ from: "2026-11-01", to: "2026-12-01" });
    const top = topExpenses(rows, 3);
    expect(top.map((row) => row.description)).toEqual(["Aluguel", "Supermercado Bom Lar", "Condomínio"]);
    expect(top.every((row) => row.kind === "expense")).toBe(true);
  });

  it("groups spending by category with shares that add up to 100%", async () => {
    const rows = await source.listTransactions({ from: "2026-11-01", to: "2026-12-01" });
    const categories = expensesByCategory(rows);
    expect(categories[0]?.category).toBe("Moradia");
    expect(categories[0]?.total_cents).toBe(180000 + 42000);
    const share = categories.reduce((sum, row) => sum + row.percent, 0);
    expect(share).toBeGreaterThan(99.5);
    expect(share).toBeLessThan(100.5);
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

  it("reports the balance in reais", async () => {
    const result = (await findTool("consultar_saldo")?.run(source, {}, ctx)) as Record<string, unknown>;
    expect(result["saldo_disponivel"]).toBe("R$ 17.262,37");
    expect(result["fatura_do_cartao"]).toBe("R$ 1.936,48");
  });
});
