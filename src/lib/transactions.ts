import { supabase } from "@/integrations/supabase/client";
import { monthRange, type Kind } from "@/lib/finance";

export type Transaction = {
  id: string;
  kind: string;
  amount_cents: number;
  description: string;
  category: string;
  occurred_on: string;
};

export type CategoryTotal = { kind: string; category: string; total_cents: number };

export const PAGE_SIZE = 100;

export async function fetchTotals(month: string): Promise<CategoryTotal[]> {
  const { from, to } = monthRange(month);
  const { data, error } = await supabase.rpc("transaction_totals", { from_date: from, to_date: to });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchTransactions(month: string, limit: number): Promise<Transaction[]> {
  const { from, to } = monthRange(month);
  const { data, error } = await supabase
    .from("transactions")
    .select("id, kind, amount_cents, description, category, occurred_on")
    .gte("occurred_on", from)
    .lt("occurred_on", to)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type NewTransaction = {
  kind: Kind;
  amount_cents: number;
  description: string;
  category: string;
  occurred_on: string;
};

export async function addTransaction(input: NewTransaction): Promise<void> {
  const { error } = await supabase.from("transactions").insert(input);
  if (error) throw new Error(error.message);
}

export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
