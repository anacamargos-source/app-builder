import type { Account, FinanceSource } from "@/lib/lumi/types";

/**
 * The local demonstration sample: four accounts in US dollars, exactly as specified.
 * It has no transactions, and none may be invented here.
 */
export const DEMO_ACCOUNTS: readonly Account[] = [
  {
    id: "plaid-checking",
    name: "Plaid Checking",
    type: "checking",
    currency: "USD",
    current_cents: 11000,
    available_cents: 10000,
    credit_limit_cents: null,
  },
  {
    id: "plaid-saving",
    name: "Plaid Saving",
    type: "savings",
    currency: "USD",
    current_cents: 21000,
    available_cents: 20000,
    credit_limit_cents: null,
  },
  {
    id: "plaid-credit-card",
    name: "Plaid Credit Card",
    type: "credit_card",
    currency: "USD",
    current_cents: 41000,
    available_cents: null,
    credit_limit_cents: null,
  },
  {
    id: "plaid-business-credit-card",
    name: "Plaid Business Credit Card",
    type: "credit_card",
    currency: "USD",
    current_cents: 502000,
    available_cents: 498000,
    credit_limit_cents: null,
  },
];

export function createDemoSource(): FinanceSource {
  return {
    id: "demo",
    label: "Amostra local de demonstração (dados fictícios)",
    kind: "demo",
    hasTransactions: false,
    listAccounts: async () => DEMO_ACCOUNTS.map((account) => ({ ...account })),
    listTransactions: async () => [],
  };
}
