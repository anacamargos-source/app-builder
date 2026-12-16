import type { Kind } from "@/lib/finance";

export type AccountType = "checking" | "savings" | "credit_card" | "investment";

export type Account = {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  /** Positive for money held; negative for money owed (credit card bill). */
  balance_cents: number;
  credit_limit_cents?: number;
};

export type LumiTransaction = {
  id: string;
  account_id: string;
  /** YYYY-MM-DD */
  date: string;
  description: string;
  category: string;
  kind: Kind;
  amount_cents: number;
};

/**
 * Where Lumi's financial data comes from. The demo source is local and fictional; a future
 * source backed by an MCP client (a bank aggregator, for example) implements this same
 * contract, so tools and chat code do not change when it is added.
 */
export interface FinanceSource {
  readonly id: string;
  readonly label: string;
  readonly kind: "demo" | "mcp";
  listAccounts(): Promise<Account[]>;
  /** Transactions with from <= date < to (YYYY-MM-DD), newest first. */
  listTransactions(range: { from: string; to: string }): Promise<LumiTransaction[]>;
}
