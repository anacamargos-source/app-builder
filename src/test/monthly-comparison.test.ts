import { describe, expect, it, vi } from "vitest";
import { compareMonthlyAmount, compareMonthlyTotals } from "@/lib/finance";
import { findTool } from "@/lib/lumi/tools";
import { monthlyComparisonOutputSchema } from "@/lib/lumi/views";
import type { FinanceSource } from "@/lib/lumi/types";

const income = (total_cents: number) => ({ kind: "income", category: "Salário", total_cents });
const expense = (category: string, total_cents: number) => ({ kind: "expense", category, total_cents });
const ctx = { today: "2026-12-16" };
function fixture(current = [income(300000), expense("Moradia", 150000)], previous = [income(200000), expense("Moradia", 100000)]) {
  const categoryTotals = vi.fn().mockResolvedValueOnce(current).mockResolvedValueOnce(previous);
  const source: FinanceSource = {
    id: "real", label: "BRL", kind: "supabase", hasTransactions: true, categoryTotals,
    listAccounts: vi.fn(), listTransactions: vi.fn(),
  };
  const tool = findTool("comparacao_mensal");
  if (!tool) throw new Error("Ferramenta ausente");
  return { source, categoryTotals, run: (mes: string | null = "2026-12") => tool.run(source, { mes }, ctx) };
}

describe("cálculos de comparação mensal", () => {
  it.each([
    [15000, 10000, 5000, 50, "aumento"],
    [5000, 10000, -5000, -50, "reducao"],
    [10000, 10000, 0, 0, "igual"],
  ])("compares %i with %i", (current, previous, difference, percentage, direction) => {
    expect(compareMonthlyAmount(current as number, previous as number)).toMatchObject({ difference, percentage, direction });
  });
  it("keeps zero base and recorded zero distinct from missing data", () => {
    expect(compareMonthlyAmount(10000, 0)).toMatchObject({ difference: 10000, percentage: null, direction: "aumento" });
    expect(compareMonthlyAmount(0, 0)).toMatchObject({ difference: 0, percentage: null, direction: "igual" });
    expect(compareMonthlyAmount(null, 0)).toMatchObject({ difference: null, percentage: null, direction: "indisponivel" });
  });
  it("uses the absolute baseline for negative net results", () => {
    expect(compareMonthlyAmount(-5000, -10000)).toMatchObject({ difference: 5000, percentage: 50, direction: "aumento" });
    expect(compareMonthlyAmount(-15000, -10000)).toMatchObject({ percentage: -50, direction: "reducao" });
  });
  it("compares only actual expense categories, including new and removed ones", () => {
    const result = compareMonthlyTotals(
      [income(10000), expense("Moradia", 3000), expense("Mercado", 1000)],
      [income(10000), expense("Moradia", 5000), expense("Transporte", 2000)],
    );
    expect(result.categories).toEqual([
      expect.objectContaining({ category: "Mercado", current: 1000, previous: 0, percentage: null, direction: "aumento", previousHasExpenses: false }),
      expect.objectContaining({ category: "Moradia", difference: -2000, percentage: -40, direction: "reducao" }),
      expect.objectContaining({ category: "Transporte", current: 0, percentage: -100, direction: "reducao", currentHasExpenses: false }),
    ]);
    expect(result.indicators).toContainEqual(expect.objectContaining({ key: "balance", current: 6000, previous: 3000, percentage: 100 }));
  });
  it("distinguishes empty months from zero net result and absent income", () => {
    const empty = compareMonthlyTotals([], []);
    expect(empty).toMatchObject({ currentHasData: false, previousHasData: false, categories: [] });
    expect(empty.indicators.every(value => value.current === null && value.previous === null && value.difference === null)).toBe(true);
    const recorded = compareMonthlyTotals([income(100), expense("Outros", 100)], [expense("Outros", 100)]);
    expect(recorded.indicators).toContainEqual(expect.objectContaining({ key: "balance", current: 0, previous: -100 }));
    expect(recorded.indicators).toContainEqual(expect.objectContaining({ key: "income", previous: 0, percentage: null }));
    expect(compareMonthlyTotals([], [expense("Outros", 100)]).categories[0]).toMatchObject({ current: null, previous: 100, difference: null });
  });
  it("refuses invalid totals", () => {
    expect(() => compareMonthlyTotals([income(NaN)], [])).toThrow();
    expect(() => compareMonthlyAmount(Number.MAX_SAFE_INTEGER, -1)).toThrow();
  });
});

describe("ferramenta mensal real em BRL", () => {
  it("uses full aggregates for adjacent months and formats all indicators", async () => {
    const { source, categoryTotals, run } = fixture();
    const output = monthlyComparisonOutputSchema.parse(await run());
    expect(categoryTotals.mock.calls).toEqual([[{ from: "2026-12-01", to: "2027-01-01" }], [{ from: "2026-11-01", to: "2026-12-01" }]]);
    expect(source.listTransactions).not.toHaveBeenCalled();
    expect(output.indicadores).toEqual([
      expect.objectContaining({ indicador: "Receitas", valor_mes: "R$ 3.000,00", valor_anterior: "R$ 2.000,00", diferenca: "R$ 1.000,00", variacao_percentual: "50,00%", direcao: "Aumento" }),
      expect.objectContaining({ indicador: "Despesas", valor_mes: "R$ 1.500,00", diferenca: "R$ 500,00" }),
      expect.objectContaining({ indicador: "Resultado líquido", valor_mes: "R$ 1.500,00", valor_anterior: "R$ 1.000,00", diferenca: "R$ 500,00" }),
    ]);
    expect(output.observacoes.join(" ")).toContain("não uma tendência");
    expect(JSON.stringify(output)).not.toContain("US$");
  });
  it.each([
    ["2026-01", "2026-01-01", "2026-02-01", "2025-12-01"],
    ["2024-03", "2024-03-01", "2024-04-01", "2024-02-01"],
    ["2024-02", "2024-02-01", "2024-03-01", "2024-01-01"],
    [null, "2026-12-01", "2027-01-01", "2026-11-01"],
  ])("respects calendar boundaries for %s", async (month, from, to, previousFrom) => {
    const { categoryTotals, run } = fixture();
    await run(month);
    expect(categoryTotals.mock.calls).toEqual([[{ from, to }], [{ from: previousFrom, to: from }]]);
  });
  it("reports empty periods without fabricating zeros", async () => {
    const { run } = fixture([], []);
    const result = monthlyComparisonOutputSchema.parse(await run());
    expect(result.mes_tem_lancamentos).toBe(false);
    expect(result.indicadores.every(value => value.valor_mes === "Sem lançamentos" && value.diferenca === "Não calculável")).toBe(true);
    expect(result.categorias).toEqual([]);
  });
  it("rejects demo, MCP and incomplete sources without querying them", async () => {
    const { source, categoryTotals } = fixture();
    for (const kind of ["demo", "mcp"] as const) {
      expect(await findTool("comparacao_mensal")?.run({ ...source, kind }, { mes: null }, ctx)).toMatchObject({ disponivel: false });
    }
    const { categoryTotals: _unused, ...noTotals } = source;
    expect(await findTool("comparacao_mensal")?.run(noTotals, { mes: null }, ctx)).toMatchObject({ disponivel: false });
    expect(categoryTotals).not.toHaveBeenCalled();
  });
  it("propagates failed aggregates and rejects invalid months or injected identity", async () => {
    const { source, categoryTotals, run } = fixture();
    categoryTotals.mockReset().mockRejectedValue(new Error("Consulta falhou"));
    await expect(run()).rejects.toThrow("Consulta falhou");
    await expect(run("2026-13")).rejects.toThrow();
    await expect(findTool("comparacao_mensal")?.run(source, { mes: "2026-12", user_id: "other" }, ctx)).rejects.toThrow();
  });
});