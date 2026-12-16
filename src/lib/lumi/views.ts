import { z } from "zod";

/** Shapes the tools return. The model reads them and the chat renders the same data as cards. */

export const NOT_REPORTED = "não informado";

const amountSchema = z.object({
  rotulo: z.string(),
  valor: z.string(),
  /** dinheiro = money held, divida = money owed, credito = credit still free, limite = credit limit. */
  natureza: z.enum(["dinheiro", "divida", "credito", "limite"]),
});

export const accountViewSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tipo: z.string(),
  valores: z.array(amountSchema),
});

export const accountsOutputSchema = z.object({ contas: z.array(accountViewSchema) });

export const balancesOutputSchema = z.object({
  resumo: z.array(amountSchema),
  observacoes: z.array(z.string()),
  contas: z.array(accountViewSchema),
});

export const unavailableOutputSchema = z.object({ disponivel: z.literal(false), aviso: z.string() });

export type AmountView = z.infer<typeof amountSchema>;
export type AccountView = z.infer<typeof accountViewSchema>;
export type AccountsOutput = z.infer<typeof accountsOutputSchema>;
export type BalancesOutput = z.infer<typeof balancesOutputSchema>;
export type UnavailableOutput = z.infer<typeof unavailableOutputSchema>;
