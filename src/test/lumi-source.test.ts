import { describe, expect, it, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { createSupabaseSource, sourceForAuthenticatedUser, toLumiTransaction } from "@/lib/lumi/supabase-source.server";
import { findTool } from "@/lib/lumi/tools";
import { authenticateRequest } from "@/integrations/supabase/auth-factory.server";

vi.mock("@/integrations/supabase/auth-factory.server", () => ({ authenticateRequest: vi.fn() }));
const row = { id: "a", kind: "expense", amount_cents: 125050, description: "Aluguel", category: "Moradia", occurred_on: "2026-12-02" };

function fixture(fail = false) {
  const records = [{ ...row, user_id: "owner" }, { ...row, id: "private", user_id: "other" }];
  let owner: string | undefined;
  const q = {
    select: vi.fn().mockReturnThis(), eq: vi.fn((key: string, value: string) => { if (key === "user_id") owner = value; return q; }),
    gte: vi.fn().mockReturnThis(), lt: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    limit: vi.fn(async () => ({ data: records.filter(r => r.user_id === owner), error: fail ? { message: "denied" } : null })),
  };
  const client = { from: vi.fn(() => q), rpc: vi.fn(async () => ({ data: [
    { kind: "income", category: "Salário", total_cents: 300000 },
    { kind: "expense", category: "Moradia", total_cents: 125050 },
  ], error: fail ? { message: "denied" } : null })) };
  return { q, client, source: sourceForAuthenticatedUser(client as unknown as SupabaseClient<Database>, "owner") };
}

beforeEach(() => vi.clearAllMocks());
describe("fonte de lançamentos reais", () => {
  it("maps dates and cents to BRL without fabricating an account", () => {
    expect(toLumiTransaction(row)).toEqual({ id: "a", kind: "expense", amount_cents: 125050, description: "Aluguel", category: "Moradia", date: "2026-12-02", currency: "BRL", account_id: null });
  });
  it("rejects unrecognised kinds", () => {
    expect(() => toLumiTransaction({ ...row, kind: "transfer" })).toThrow();
  });
  it("adds ownership and bounded date filters to the authenticated client's queries", async () => {
    const { source, q } = fixture();
    const rows = await source.listTransactions({ from: "2026-12-01", to: "2027-01-01", limit: 10 });
    expect(rows.map(r => r.id)).toEqual(["a"]);
    expect(q.eq).toHaveBeenCalledWith("user_id", "owner");
    expect(q.gte).toHaveBeenCalledWith("occurred_on", "2026-12-01");
    expect(q.lt).toHaveBeenCalledWith("occurred_on", "2027-01-01");
    expect(q.limit).toHaveBeenCalledWith(10);
  });
  it("reports bank accounts and balances unavailable instead of returning demo figures", async () => {
    const { source } = fixture();
    for (const name of ["listar_contas", "consultar_saldos"]) {
      expect(await findTool(name)?.run(source, {}, { today: "2026-12-16" })).toMatchObject({ disponivel: false });
    }
  });
  it("totals the whole period with the RPC, not the limited transaction list, in BRL", async () => {
    const { source, q, client } = fixture();
    const output = await findTool("movimentacoes_por_categoria")?.run(source, { mes: "2026-12" }, { today: "2026-12-16" });
    expect(output).toMatchObject({ resumo: [
      { valor: "R$ 3.000,00" }, { valor: "R$ 1.250,50" }, { valor: "R$ 1.749,50" },
    ] });
    expect(output).toMatchObject({ percentuais: { disponivel: true, despesas_sobre_receitas: "41,68%", receita_restante: "58,32%" } });
    expect(client.rpc).toHaveBeenCalledWith("transaction_totals", { from_date: "2026-12-01", to_date: "2027-01-01" });
    expect(q.select).not.toHaveBeenCalled();
  });
  it("fails closed on query errors", async () => {
    const { source } = fixture(true);
    await expect(source.listTransactions({ from: "2026-12-01", to: "2027-01-01" })).rejects.toThrow();
    await expect(source.categoryTotals?.({ from: "2026-12-01", to: "2027-01-01" })).rejects.toThrow();
  });
  it("compares two complete months through the existing authenticated RPC", async () => {
    const { source, client, q } = fixture();
    client.rpc.mockResolvedValueOnce({ data: [
      { kind: "income", category: "Salário", total_cents: 300000 },
      { kind: "expense", category: "Moradia", total_cents: 125050 },
    ], error: null }).mockResolvedValueOnce({ data: [
      { kind: "income", category: "Salário", total_cents: 200000 },
      { kind: "expense", category: "Moradia", total_cents: 100000 },
    ], error: null });
    const output = await findTool("comparacao_mensal")?.run(source, { mes: "2026-12" }, { today: "2026-12-16" });
    expect(client.rpc.mock.calls).toEqual([
      ["transaction_totals", { from_date: "2026-12-01", to_date: "2027-01-01" }],
      ["transaction_totals", { from_date: "2026-11-01", to_date: "2026-12-01" }],
    ]);
    expect(output).toMatchObject({ indicadores: [
      { indicador: "Receitas", diferenca: "R$ 1.000,00", variacao_percentual: "50,00%" },
      { indicador: "Despesas", diferenca: "R$ 250,50", variacao_percentual: "25,05%" },
      { indicador: "Resultado líquido", diferenca: "R$ 749,50", variacao_percentual: "74,95%" },
    ] });
    expect(q.select).not.toHaveBeenCalled();
  });
  it("reports no income without losing the real expense totals", async () => {
    const { source, client } = fixture();
    client.rpc.mockResolvedValueOnce({ data: [{ kind: "expense", category: "Moradia", total_cents: 125050 }], error: null });
    const output = await findTool("movimentacoes_por_categoria")?.run(source, { mes: "2026-12" }, { today: "2026-12-16" });
    expect(output).toMatchObject({ percentuais: { disponivel: false }, resumo: [{ valor: "R$ 0,00" }, { valor: "R$ 1.250,50" }, { valor: "-R$ 1.250,50" }] });
    expect(JSON.stringify(output)).not.toContain("US$");
  });
  it("does not calculate percentages for an MCP or demonstration source", async () => {
    const { source } = fixture();
    const output = await findTool("movimentacoes_por_categoria")?.run({ ...source, kind: "demo" }, { mes: "2026-12" }, { today: "2026-12-16" });
    expect(output).toMatchObject({ percentuais: { disponivel: false } });
  });
  it("fails closed without a session or access token", async () => {
    vi.mocked(authenticateRequest).mockResolvedValueOnce(null);
    await expect(createSupabaseSource(new Request("http://localhost/api/chat"))).rejects.toThrow("Unauthorized");
    vi.mocked(authenticateRequest).mockResolvedValueOnce({ userId: "owner", claims: {}, accessToken: "" });
    await expect(createSupabaseSource(new Request("http://localhost/api/chat"))).rejects.toThrow("Unauthorized");
  });
  it("uses authenticated full-period totals for the diagnosis without consulting a paged list", async () => {
    const { source, client, q } = fixture();
    const output = await findTool("diagnostico_financeiro")?.run(source, { mes: "2026-12" }, { today: "2026-12-16" });
    expect(output).toMatchObject({ moeda: "BRL", tem_lancamentos: true, visao_geral: [
      { valor: "R$ 3.000,00" }, { valor: "R$ 1.250,50" }, { valor: "R$ 1.749,50" }, { valor: "41,68%" },
    ] });
    expect(client.rpc.mock.calls).toEqual([
      ["transaction_totals", { from_date: "2026-12-01", to_date: "2027-01-01" }],
      ["transaction_totals", { from_date: "2026-11-01", to_date: "2026-12-01" }],
    ]);
    expect(q.select).not.toHaveBeenCalled();
  });
});
