import { describe, expect, it, vi } from "vitest";
import { financialDiagnosis } from "@/lib/finance";
import { diagnosisRequested } from "@/lib/lumi/chat-protocol";
import { findTool } from "@/lib/lumi/tools";
import { diagnosisOutputSchema } from "@/lib/lumi/views";
import type { FinanceSource } from "@/lib/lumi/types";
import type { CategoryTotal } from "@/lib/transactions";

const income = (total_cents: number): CategoryTotal => ({ kind: "income", category: "Salário", total_cents });
const expense = (category: string, total_cents: number): CategoryTotal => ({ kind: "expense", category, total_cents });
const ctx = { today: "2026-12-16" };
function fixture(current: CategoryTotal[], previous: CategoryTotal[] = []) {
  const categoryTotals = vi.fn().mockResolvedValueOnce(current).mockResolvedValueOnce(previous);
  const source: FinanceSource = {
    id: "real", label: "BRL", kind: "supabase", hasTransactions: true, categoryTotals,
    listAccounts: vi.fn(), listTransactions: vi.fn(),
  };
  const tool = findTool("diagnostico_financeiro");
  if (!tool) throw new Error("Ferramenta ausente");
  const run = async (mes: string | null = null) => diagnosisOutputSchema.parse(await tool.run(source, { mes }, ctx));
  return { categoryTotals, source, tool, run };
}

describe("fatos financeiros do diagnóstico", () => {
  it("sums real categories and calculates their expense share without inventing categories", () => {
    const facts = financialDiagnosis([income(300000), expense("Moradia", 100000), expense("Mercado", 20000), expense("Moradia", 30000)], []);
    expect(facts.summary).toEqual({ income: 300000, expense: 150000, balance: 150000 });
    expect(facts.categories).toEqual([
      { category: "Moradia", amount_cents: 130000, share: 130000 / 150000 * 100 },
      { category: "Mercado", amount_cents: 20000, share: 20000 / 150000 * 100 },
    ]);
  });
  it("distinguishes missing records, zero expenses and zero net result", () => {
    expect(financialDiagnosis([], []).summary).toBeNull();
    expect(financialDiagnosis([income(10000)], []).summary).toEqual({ income: 10000, expense: 0, balance: 10000 });
    expect(financialDiagnosis([income(10000), expense("Outros", 10000)], []).summary?.balance).toBe(0);
    expect(financialDiagnosis([expense("Outros", 0)], []).categories[0]?.share).toBeNull();
  });
  it("rejects unsafe or invalid totals", () => {
    expect(() => financialDiagnosis([income(NaN)], [])).toThrow();
    expect(() => financialDiagnosis([income(Number.MAX_SAFE_INTEGER), income(1)], [])).toThrow();
  });
});

describe("diagnóstico sob demanda", () => {
  it.each(["Faça meu diagnóstico financeiro deste mês.", "Diagnóstico de novembro de 2026", "Quero uma análise financeira", "Avalie minhas finanças"])("allows explicit request: %s", content => {
    expect(diagnosisRequested([{ role: "user", content }])).toBe(true);
  });
  it.each(["Qual meu saldo?", "Quanto entrou este mês?", "Não faça diagnóstico financeiro", "Sem diagnóstico, liste minhas transações", "Obrigado pelo diagnóstico", "O que é Diagnóstico Financeiro?"])("does not run automatically: %s", content => {
    expect(diagnosisRequested([{ role: "user", content }])).toBe(false);
  });
  it("does not authorise a diagnosis from earlier user or assistant messages", () => {
    expect(diagnosisRequested([
      { role: "user", content: "Faça meu diagnóstico financeiro" },
      { role: "assistant", content: "Diagnóstico" },
      { role: "user", content: "Quais as últimas transações?" },
    ])).toBe(false);
  });
});

describe("ferramenta de diagnóstico", () => {
  it("returns evidenced positives, attention and review opportunities in BRL", async () => {
    const { source, run } = fixture([income(300000), expense("Moradia", 150000), expense("Mercado", 30000)], [income(250000), expense("Moradia", 100000), expense("Mercado", 50000)]);
    const result = await run("2026-11");
    expect(result.visao_geral.map(row => row.valor)).toEqual(["R$ 3.000,00", "R$ 1.800,00", "R$ 1.200,00", "60,00%"]);
    expect(result.historico).toBe("disponivel");
    expect(result.pontos_positivos).toHaveLength(1);
    expect(result.pontos_positivos[0]?.evidencia).toContain("R$ 1.200,00");
    expect(result.pontos_atencao).toHaveLength(2);
    expect(result.pontos_atencao[0]?.evidencia).toContain("20,00%");
    expect(result.pontos_atencao[1]?.evidencia).toContain("83,33%");
    expect(result.oportunidades.map(row => row.titulo)).toEqual(["Revisar Moradia", "Revisar Mercado"]);
    for (const finding of [...result.pontos_positivos, ...result.pontos_atencao, ...result.oportunidades]) {
      expect(finding.evidencia).toContain("R$");
      expect(finding.orientacao.length).toBeGreaterThan(0);
    }
    expect(result.categorias).toContainEqual(expect.objectContaining({ categoria: "Mercado", direcao: "Redução", diferenca: "-R$ 200,00" }));
    expect(source.listTransactions).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("US$");
  });
  it("only highlights a spending reduction when supported by both months", async () => {
    const { run } = fixture([income(10000), expense("Outros", 5000)], [income(10000), expense("Outros", 10000)]);
    const result = await run();
    expect(result.pontos_positivos).toHaveLength(2);
    expect(result.pontos_positivos[1]?.evidencia).toContain("-50,00%");
    expect(result.pontos_atencao).toHaveLength(1);
  });
  it("does not label equal expenses or zero net result positive or negative", async () => {
    const { run } = fixture([income(10000), expense("Outros", 10000)], [income(10000), expense("Outros", 10000)]);
    const result = await run();
    expect(result.visao_geral[2]?.valor).toBe("R$ 0,00");
    expect(result.pontos_positivos).toEqual([]);
    expect(result.pontos_atencao).toHaveLength(1);
    expect(result.categorias[0]?.direcao).toBe("Sem alteração");
  });
  it("reports negative result and zero income without dividing by zero", async () => {
    const { run } = fixture([expense("Moradia", 125050)]);
    const result = await run();
    expect(result.visao_geral.map(row => row.valor)).toEqual(["R$ 0,00", "R$ 1.250,50", "-R$ 1.250,50", "Não calculável"]);
    expect(result.pontos_positivos).toEqual([]);
    expect(result.pontos_atencao).toHaveLength(2);
    expect(result.historico).toBe("insuficiente");
  });
  it("keeps zero previous expenses distinct from unavailable history", async () => {
    const { run } = fixture([income(10000), expense("Outros", 1000)], [income(10000)]);
    const result = await run();
    expect(result.historico).toBe("disponivel");
    expect(result.categorias[0]).toMatchObject({ valor_anterior: "R$ 0,00", diferenca: "R$ 10,00", variacao_percentual: "Não calculável", direcao: "Aumento" });
  });
  it("returns no findings or invented zero totals for an empty period", async () => {
    const { categoryTotals, run } = fixture([]);
    const result = await run();
    expect(result.tem_lancamentos).toBe(false);
    expect(result.visao_geral.slice(0, 3).map(row => row.valor)).toEqual(["Sem lançamentos", "Sem lançamentos", "Sem lançamentos"]);
    expect(result.pontos_positivos).toEqual([]);
    expect(result.pontos_atencao).toEqual([]);
    expect(result.oportunidades).toEqual([]);
    expect(categoryTotals).toHaveBeenCalledTimes(1);
  });
  it("does not invent savings opportunities without recorded expenses", async () => {
    const { run } = fixture([income(10000)]);
    const result = await run();
    expect(result.visao_geral[3]?.valor).toBe("0,00%");
    expect(result.oportunidades).toEqual([]);
    expect(result.categorias).toEqual([]);
  });
  it.each([
    [null, "2026-12-01", "2027-01-01", "2026-11-01"],
    ["2026-01", "2026-01-01", "2026-02-01", "2025-12-01"],
    ["2024-02", "2024-02-01", "2024-03-01", "2024-01-01"],
  ])("respects requested month and boundaries: %s", async (mes, from, to, previousFrom) => {
    const { categoryTotals, run } = fixture([income(100)]);
    const result = await run(mes);
    expect(result.periodo).toEqual({ from, to });
    expect(categoryTotals.mock.calls).toEqual([[{ from, to }], [{ from: previousFrom, to: from }]]);
    expect(result.observacoes.some(note => note.includes("em andamento"))).toBe(mes === null);
  });
  it("preserves current totals but distinguishes a history failure from no history", async () => {
    const { categoryTotals, run } = fixture([income(10000), expense("Saúde", 1000)]);
    categoryTotals.mockReset().mockResolvedValueOnce([income(10000), expense("Saúde", 1000)]).mockRejectedValueOnce(new Error("failed"));
    const result = await run();
    expect(result.historico).toBe("falha");
    expect(result.visao_geral[0]?.valor).toBe("R$ 100,00");
    expect(result.categorias).toEqual([]);
    expect(result.pontos_positivos).toHaveLength(1);
  });
  it("rejects failed current totals, invalid months and identity injection", async () => {
    const { source, tool, categoryTotals, run } = fixture([]);
    categoryTotals.mockReset().mockRejectedValue(new Error("failed"));
    await expect(run()).rejects.toThrow("failed");
    await expect(run("2026-13")).rejects.toThrow();
    await expect(tool.run(source, { mes: null, user_id: "other" }, ctx)).rejects.toThrow();
  });
  it("rejects demo and MCP sources without querying them", async () => {
    const { source, tool, categoryTotals } = fixture([]);
    for (const kind of ["demo", "mcp"] as const) {
      expect(await tool.run({ ...source, kind }, { mes: null }, ctx)).toMatchObject({ disponivel: false });
    }
    const { categoryTotals: _unused, ...incomplete } = source;
    expect(await tool.run(incomplete, { mes: null }, ctx)).toMatchObject({ disponivel: false });
    expect(categoryTotals).not.toHaveBeenCalled();
  });
});