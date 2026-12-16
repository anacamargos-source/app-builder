
type PlaidAccount = {
  account_id: string;
  name: string;
  official_name: string | null;
  type: string;
  subtype: string | null;
  balances: {
    current: number | null;
    available: number | null;
    limit: number | null;
    iso_currency_code: string | null;
  };
};

type PlaidTransaction = {
  transaction_id: string;
  account_id: string;
  date: string;
  name: string;
  merchant_name: string | null;
  amount: number;
  category: string[] | null;
  personal_finance_category?: {
    primary?: string;
    detailed?: string;
  } | null;
};

type PlaidSyncResponse = {
  accounts: PlaidAccount[];
  added: PlaidTransaction[];
  modified: PlaidTransaction[];
  removed: { transaction_id: string }[];
  next_cursor: string;
  has_more: boolean;
};

export type PlaidSandboxData = {
  accounts: PlaidAccount[];
  transactions: {
    id: string;
    account_id: string;
    date: string;
    description: string;
    category: string;
    kind: "income" | "expense";
    amount_cents: number;
    currency: string;
  }[];
  source: "Plaid Sandbox";
};

const PLAID_BASE_URL = "https://sandbox.plaid.com";

function getPlaidCredentials() {
  const clientId = process.env["PLAID_CLIENT_ID"];
  const secret = process.env["PLAID_SECRET"];
  const accessToken = process.env["PLAID_ACCESS_TOKEN"];

  if (!clientId || !secret || !accessToken) {
    throw new Error("Credenciais do Plaid não configuradas no servidor.");
  }

  return { clientId, secret, accessToken };
}

async function plaidPost<T>(
  endpoint: string,
  body: Record<string, unknown>,
): Promise<T> {
  const credentials = getPlaidCredentials();

  const response = await fetch(`${PLAID_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Plaid-Version": "2020-09-14",
    },
    body: JSON.stringify({
      client_id: credentials.clientId,
      secret: credentials.secret,
      ...body,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    const errorCode =
      typeof data === "object" && data !== null && "error_code" in data
        ? String(data.error_code)
        : "UNKNOWN_ERROR";

    throw new Error(`Falha na consulta Plaid: ${errorCode}`);
  }

  return data as T;
}

export async function getPlaidSandboxData(): Promise<PlaidSandboxData> {
  const { accessToken } = getPlaidCredentials();

  const accountsResponse = await plaidPost<{
    accounts: PlaidAccount[];
  }>("/accounts/get", {
    access_token: accessToken,
  });

  const transactions: PlaidTransaction[] = [];
  let cursor: string | undefined;
  let hasMore = true;
  let pages = 0;

  while (hasMore && pages < 20) {
    const page = await plaidPost<PlaidSyncResponse>(
      "/transactions/sync",
      {
        access_token: accessToken,
        ...(cursor ? { cursor } : {}),
      },
    );

    transactions.push(...page.added, ...page.modified);
    cursor = page.next_cursor;
    hasMore = page.has_more;
    pages++;
  }

  return {
    source: "Plaid Sandbox",
    accounts: accountsResponse.accounts,
    transactions: transactions.map((transaction) => ({
      id: transaction.transaction_id,
      account_id: transaction.account_id,
      date: transaction.date,
      description:
        transaction.merchant_name || transaction.name,
      category:
        transaction.personal_finance_category?.primary ||
        transaction.category?.[0] ||
        "Outros",
      kind: transaction.amount < 0 ? "income" : "expense",
      amount_cents: Math.round(Math.abs(transaction.amount) * 100),
      currency: "USD",
    })),
  };
}

