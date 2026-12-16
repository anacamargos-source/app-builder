import { AuthButtons } from "@/components/finance/AuthButtons";
import { formatBRL } from "@/lib/finance";

const sample = [
  { label: "Salário", category: "Ganho", cents: 420000, income: true },
  { label: "Aluguel", category: "Moradia", cents: 145000, income: false },
  { label: "Feira da semana", category: "Mercado", cents: 23890, income: false },
  { label: "Passagens", category: "Transporte", cents: 8800, income: false },
];

export function Landing({ errorDescription, hasError }: { hasError: boolean; errorDescription?: string }) {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-6">
        <span className="font-display text-2xl font-semibold tracking-tight">Caderneta</span>
      </header>

      <main className="mx-auto grid max-w-5xl gap-12 px-5 pt-8 pb-20 md:grid-cols-[1.1fr_1fr] md:items-center md:pt-16">
        <div>
          <p className="text-sm font-medium tracking-[0.18em] text-primary uppercase">Finanças pessoais</p>
          <h1 className="mt-4 font-display text-5xl leading-[1.05] font-medium tracking-tight text-balance sm:text-6xl">
            Saiba para onde vai o seu dinheiro.
          </h1>
          <p className="mt-6 max-w-md text-lg text-muted-foreground">
            Anote cada gasto e cada ganho em segundos e veja, sem planilha, quanto sobra no fim do mês.
          </p>

          {hasError && (
            <div role="alert" className="mt-6 max-w-md rounded-lg border border-expense/40 bg-expense/10 px-4 py-3 text-sm">
              <p className="font-medium">A entrada não foi concluída.</p>
              {errorDescription && <p className="mt-1 text-muted-foreground">{errorDescription}</p>}
              <p className="mt-1 text-muted-foreground">Use os botões abaixo para tentar de novo.</p>
            </div>
          )}

          <div className="mt-8">
            <AuthButtons />
          </div>
        </div>

        <div aria-hidden className="rotate-1 rounded-2xl border bg-card p-6 shadow-ledger sm:p-8">
          <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">Exemplo · saldo do mês</p>
          <p className="mt-2 font-display text-5xl font-medium text-income tabular-nums">
            {formatBRL(242310)}
          </p>
          <ul className="mt-6">
            {sample.map((row) => (
              <li
                key={row.label}
                className="flex items-baseline justify-between gap-4 border-t border-dashed py-3"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{row.label}</span>
                  <span className="text-xs text-muted-foreground">{row.category}</span>
                </span>
                <span className={`shrink-0 tabular-nums ${row.income ? "text-income" : "text-expense"}`}>
                  {row.income ? "+" : "−"} {formatBRL(row.cents)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
