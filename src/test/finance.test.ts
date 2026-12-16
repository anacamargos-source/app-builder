import { describe, expect, it } from "vitest";

import { formatBRL, monthRange, parseAmountToCents, shiftMonth, summarize } from "@/lib/finance";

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
