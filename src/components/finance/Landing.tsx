import { AuthButtons } from "@/components/finance/AuthButtons";
import { LumiMark } from "@/components/lumi/LumiMark";
import { LUMI_GREETING } from "@/lib/lumi/chat-protocol";

const sampleRows = [
  ["Moradia", "R$ 2.220,00"],
  ["Mercado", "R$ 1.133,10"],
  ["Transporte", "R$ 472,10"],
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
            Pergunte à Lumi sobre suas contas, saldos e gastos e receba respostas claras, em português, com
            tabelas e resumos.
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
            Versão de demonstração: a Lumi responde com dados fictícios e não se conecta a bancos.
          </p>
        </div>

        <div aria-hidden className="rotate-1 rounded-2xl border bg-card p-6 shadow-ledger sm:p-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <LumiMark className="size-7" />
            <p className="font-display text-lg leading-snug">{LUMI_GREETING}</p>
          </div>
          <p className="mt-5 ml-auto w-fit rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground">
            Quais categorias concentram meus gastos?
          </p>
          <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <LumiMark className="size-7" />
            <div>
              <p>Neste mês, moradia lidera os seus gastos.</p>
              <ul className="mt-3">
                {sampleRows.map(([category, total]) => (
                  <li key={category} className="flex justify-between gap-4 border-t border-dashed py-2 text-sm">
                    <span>{category}</span>
                    <span className="tabular-nums">{total}</span>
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
