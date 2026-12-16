import { describe, expect, it } from "vitest";

import { expensePercentages, formatBRL, monthRange, parseAmountToCents, shiftMonth, summarize } from "@/lib/finance";

describe("saldo do mês", () => {
  it("is what was earned minus what was spent", () => {
    const summary = summarize([
      { kind: "income", total_cents: 500000 },
      { kind: "expense", total_cents: 120050 },
      { kind: "expense", total_cents: 30000 },
    ]);
    expect(summary).toEqual({ income: 500000, expense: 150050, balance: 349950 });
  });

  it("goes negative when spending passes earnings", () => {
    expect(summarize([{ kind: "expense", total_cents: 1000 }]).balance).toBe(-1000);
  });
});

describe("percentuais de despesas e receita restante", () => {
  it("divides expenses by income and reports the remaining share", () => {
    expect(expensePercentages(300000, 125050)).toEqual({ disponivel: true, despesas_sobre_receitas: "41,68%", receita_restante: "58,32%" });
  });
  it("reports percentages unavailable when income is zero, including an empty period", () => {
    for (const expense of [0, 10000]) {
      expect(expensePercentages(0, expense)).toEqual({ disponivel: false, aviso: "Não há receitas no período. O percentual de despesas e o percentual restante não podem ser calculados." });
    }
  });
  it("does not cap expenses or hide negative remaining income", () => {
    expect(expensePercentages(10000, 15000)).toEqual({ disponivel: true, despesas_sobre_receitas: "150,00%", receita_restante: "-50,00%" });
  });
  it("reports full remaining income without expenses", () => {
    expect(expensePercentages(10000, 0)).toEqual({ disponivel: true, despesas_sobre_receitas: "0,00%", receita_restante: "100,00%" });
  });
  it("refuses uncomputable or invalid amounts", () => {
    for (const [income, expense] of [[NaN, 100], [100, Infinity], [-100, 100], [100, -1], [1.5, 1], [Number.MAX_SAFE_INTEGER + 1, 1]]) {
      expect(expensePercentages(income!, expense!)).toMatchObject({ disponivel: false });
    }
  });
});

describe("valores digitados", () => {
  it("reads Brazilian amounts into cents", () => {
    expect(parseAmountToCents("1.234,56")).toBe(123456);
    expect(parseAmountToCents("12,5")).toBe(1250);
    expect(parseAmountToCents("R$ 40")).toBe(4000);
    expect(parseAmountToCents("1.000")).toBe(100000);
    expect(parseAmountToCents("19.90")).toBe(1990);
  });

  it("refuses zero, negatives and text", () => {
    expect(parseAmountToCents("0")).toBeNull();
    expect(parseAmountToCents("-5")).toBeNull();
    expect(parseAmountToCents("abc")).toBeNull();
    expect(parseAmountToCents("")).toBeNull();
  });

  it("shows cents as reais", () => {
    expect(formatBRL(123456)).toBe("R$ 1.234,56");
  });
});

describe("período do mês", () => {
  it("covers the first day up to the next month", () => {
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01" });
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
