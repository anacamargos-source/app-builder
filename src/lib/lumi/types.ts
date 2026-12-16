import type { Currency, Kind } from "@/lib/finance";
import type { CategoryTotal } from "@/lib/transactions";

export type AccountType = "checking" | "savings" | "credit_card";

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  /** Checking and savings: money in the account. Credit card: amount owed. Never negative. */
  current_cents: number;
  /** Checking and savings: money free to use. Credit card: credit still free. null when not reported. */
  available_cents: number | null;
  /** Total credit limit of a card. null when not reported. */
  credit_limit_cents: number | null;
};

export type LumiTransaction = {
  id: string;
  account_id: string | null;
  /** YYYY-MM-DD */
  date: string;
  description: string;
  category: string;
  kind: Kind;
  amount_cents: number;
  currency: Currency;
};

/**
 * Where Lumi's financial data comes from. The demo source is a local sample; a future source
 * backed by an MCP client (a bank aggregator, for example) implements this same contract, so
 * tools and chat code do not change when it is added.
 */
export interface FinanceSource {
  readonly id: string;
  readonly label: string;
  readonly kind: "demo" | "mcp" | "supabase";
  /** False when the source has no transaction data at all; tools then report the limitation. */
  readonly hasTransactions: boolean;
  /** Database aggregates over the whole period, independently of the recent list. */
  categoryTotals?(range: { from: string; to: string }): Promise<CategoryTotal[]>;
  listAccounts(): Promise<Account[]>;
  /** Transactions with from <= date < to (YYYY-MM-DD), newest first. */
  listTransactions(range: { from: string; to: string; limit?: number }): Promise<LumiTransaction[]>;
}
