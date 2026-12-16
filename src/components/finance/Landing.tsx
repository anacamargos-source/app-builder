import { AuthButtons } from "@/components/finance/AuthButtons";
import { LumiMark } from "@/components/lumi/LumiMark";
import { LUMI_GREETING } from "@/lib/lumi/chat-protocol";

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
            Pergunte à Lumi sobre os gastos e ganhos que você registrou e receba respostas claras, em português, com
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
            A Lumi consulta seus lançamentos em reais. Não há conexão com a Plaid, a Pluggy ou bancos,
            nem consulta a contas ou saldos bancários.
          </p>
        </div>

        <div aria-hidden className="rotate-1 rounded-2xl border bg-card p-6 shadow-ledger sm:p-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <LumiMark className="size-7" />
            <p className="font-display text-lg leading-snug">{LUMI_GREETING}</p>
          </div>
          <p className="mt-5 ml-auto w-fit rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground">
            Como estão minhas movimentações por categoria?
          </p>
          <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <LumiMark className="size-7" />
            <div>
              <p>Entre para consultar seus lançamentos reais.</p>
              <p className="mt-3 text-sm text-muted-foreground">Registre gastos e ganhos em Lançamentos; depois, pergunte sobre suas movimentações aqui.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
