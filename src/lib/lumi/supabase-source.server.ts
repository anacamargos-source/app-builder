import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { authenticateRequest } from "@/integrations/supabase/auth-factory.server";
import type { Database } from "@/integrations/supabase/types";
import type { FinanceSource, LumiTransaction } from "@/lib/lumi/types";
import type { CategoryTotal, Transaction } from "@/lib/transactions";

const rowSchema = z.object({
  id: z.string(),
  kind: z.enum(["income", "expense"]),
  amount_cents: z.number().int().positive().refine(Number.isSafeInteger),
  description: z.string(),
  category: z.string(),
  occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export function toLumiTransaction(row: Transaction): LumiTransaction {
  const valid = rowSchema.parse(row);
  return {
    id: valid.id,
    account_id: null,
    date: valid.occurred_on,
    description: valid.description,
    category: valid.category,
    kind: valid.kind,
    amount_cents: valid.amount_cents,
    currency: "BRL",
  };
}

/** Only used with a request-authenticated client. No browser identity or admin client. */
export function sourceForAuthenticatedUser(client: SupabaseClient<Database>, userId: string): FinanceSource {
  if (!userId) throw new Error("Unauthorized");
  return {
    id: "transactions",
    label: "Seus lançamentos registrados na Lumi (BRL)",
    kind: "supabase",
    hasTransactions: true,
    listAccounts: async () => [],
    async listTransactions({ from, to, limit = 10 }) {
      const { data, error } = await client.from("transactions")
        .select("id, kind, amount_cents, description, category, occurred_on")
        .eq("user_id", userId)
        .gte("occurred_on", from).lt("occurred_on", to)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .limit(Math.min(50, Math.max(1, limit)));
      if (error) throw new Error("Não foi possível consultar os lançamentos.");
      return (data ?? []).map(toLumiTransaction);
    },
    async categoryTotals({ from, to }): Promise<CategoryTotal[]> {
      // SECURITY INVOKER RPC applies the caller's RLS. Unlike the paged list it totals all rows.
      const { data, error } = await client.rpc("transaction_totals", { from_date: from, to_date: to });
      if (error) throw new Error("Não foi possível consultar os totais.");
      return z.array(z.object({
        kind: z.enum(["income", "expense"]), category: z.string(),
        total_cents: z.number().int().nonnegative().refine(Number.isSafeInteger),
      })).parse(data ?? []);
    },
  };
}

export async function createSupabaseSource(request: Request): Promise<FinanceSource> {
  const authenticated = await authenticateRequest(request);
  if (!authenticated?.userId || !authenticated.accessToken) throw new Error("Unauthorized");
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Configuração de dados indisponível.");
  const client = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${authenticated.accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return sourceForAuthenticatedUser(client, authenticated.userId);
}