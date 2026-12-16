import { AuthButtons } from "@/components/finance/AuthButtons";
import { LumiMark } from "@/components/lumi/LumiMark";
import { LUMI_GREETING } from "@/lib/lumi/chat-protocol";

const sampleRows = [
  ["Plaid Checking", "saldo", "US$ 110,00"],
  ["Plaid Saving", "saldo", "US$ 210,00"],
  ["Plaid Credit Card", "dívida", "US$ 410,00"],
  ["Plaid Business Credit Card", "dívida", "US$ 5.020,00"],
];

export function Landing({ errorDescription, hasError }: { hasError: boolean; errorDescription?: string }) {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center gap-2 px-5 py-6">
        <LumiMark />
        <span className="font-display text-2xl font-semibold tracking-tight">Lumi</span>
      </header>

      <main className="mx-auto grid max-w-5xl gap-12 px-5 pt-8 pb-20 md:grid-cols-[1.1fr_1fr] md:items-center md:pt-16">
        <div>
          <p className="text-sm font-medium tracking-[0.18em] text-primary uppercase">Assistente financeira</p>
          <h1 className="mt-4 font-display text-5xl leading-[1.05] font-medium tracking-tight text-balance sm:text-6xl">
            Converse com o seu dinheiro.
          </h1>
          <p className="mt-6 max-w-md text-lg text-muted-foreground">
            Pergunte à Lumi sobre contas, saldos e dívidas e receba respostas claras, em português, com
            tabelas, cartões e resumos.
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
          <p className="mt-4 max-w-md text-sm text-muted-foreground">
            Modo de demonstração local: a Lumi responde com uma amostra de dados fictícios e ainda não está
            conectada à Plaid, à Pluggy nem a nenhum banco.
          </p>
        </div>

        <div aria-hidden className="rotate-1 rounded-2xl border bg-card p-6 shadow-ledger sm:p-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <LumiMark className="size-7" />
            <p className="font-display text-lg leading-snug">{LUMI_GREETING}</p>
          </div>
          <p className="mt-5 ml-auto w-fit rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground">
            Quais são minhas contas?
          </p>
          <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <LumiMark className="size-7" />
            <div>
              <p>A amostra de demonstração tem quatro contas.</p>
              <ul className="mt-3">
                {sampleRows.map(([name, label, total]) => (
                  <li
                    key={name}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-t border-dashed py-2 text-sm"
                  >
                    <span className="truncate">{name}</span>
                    <span className="tabular-nums">
                      <span className="text-muted-foreground">{label}</span> {total}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
