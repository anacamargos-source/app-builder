import { CircleSlash } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  NOT_REPORTED,
  accountsOutputSchema,
  balancesOutputSchema,
  monthlyComparisonOutputSchema,
  unavailableOutputSchema,
  type AccountView,
  type AmountView,
} from "@/lib/lumi/views";

const TONE: Record<AmountView["natureza"], string> = {
  dinheiro: "text-income",
  divida: "text-expense",
  credito: "text-foreground",
  limite: "text-foreground",
};

function Amount({ item, className }: { item: AmountView; className?: string }) {
  const missing = item.valor === NOT_REPORTED;
  return (
    <span
      className={cn(
        "tabular-nums",
        missing ? "text-sm font-normal text-muted-foreground italic" : TONE[item.natureza],
        className,
      )}
    >
      {item.valor}
    </span>
  );
}

function AccountCard({ account }: { account: AccountView }) {
  return (
    <li className="rounded-xl border bg-card p-4 shadow-ledger">
      <p className="text-xs tracking-[0.14em] text-muted-foreground uppercase">{account.tipo}</p>
      <p className="mt-1 font-display text-lg leading-tight font-medium">{account.nome}</p>
      <dl className="mt-3 grid gap-1.5 text-sm">
        {account.valores.map((item) => (
          <div key={item.rotulo} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
            <dt className="text-muted-foreground">{item.rotulo}</dt>
            <dd className="text-right font-medium">
              <Amount item={item} />
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function SummaryCards({ items, notes }: { items: AmountView[]; notes: string[] }) {
  return (
    <div className="grid gap-2">
      <dl aria-label="Resumo dos saldos" className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.rotulo} className="rounded-xl border bg-card p-3 shadow-ledger sm:p-4">
            <dt className="text-xs text-muted-foreground">{item.rotulo}</dt>
            <dd className="mt-1 font-display text-base leading-tight font-medium whitespace-nowrap sm:text-xl">
              <Amount item={item} />
            </dd>
          </div>
        ))}
      </dl>
      {notes.length > 0 && (
        <ul className="grid gap-1 text-xs text-muted-foreground">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Renders a finished tool result as cards. Returns null for results that have no card layout. */
export function ToolResultCards({ name, output }: { name: string; output: unknown }) {
  const unavailable = unavailableOutputSchema.safeParse(output);
  if (unavailable.success) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed bg-card p-4 text-sm">
        <CircleSlash className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div>
          <p className="font-medium">Dado indisponível</p>
          <p className="mt-1 text-muted-foreground">{unavailable.data.aviso}</p>
        </div>
      </div>
    );
  }
  if (name === "comparacao_mensal") {
    const parsed = monthlyComparisonOutputSchema.safeParse(output);
    if (!parsed.success) return null;
    const data = parsed.data;
    const cards = [
      ...data.indicadores.map(item => ({ ...item, title: item.indicador })),
      ...data.categorias.map(item => ({ ...item, title: `Despesas · ${item.categoria}` })),
    ];
    return (
      <section aria-label="Comparação mensal" className="grid min-w-0 gap-3">
        <p className="text-sm font-medium">{data.mes} em comparação com {data.mes_anterior}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {cards.map(item => (
            <div key={item.title} className="min-w-0 rounded-xl border bg-card p-4 shadow-ledger">
              <p className="font-medium">{item.title}</p>
              <dl className="mt-2 grid gap-2 text-sm">
                {[
                  [data.mes, item.valor_mes], [data.mes_anterior, item.valor_anterior],
                  ["Diferença", item.diferenca], ["Variação", item.variacao_percentual], ["Comparação", item.direcao],
                ].map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right tabular-nums break-words">{value}</dd>
                  </div>
                ))}
              </dl>
              {item.aviso && <p className="mt-2 text-xs text-muted-foreground">{item.aviso}</p>}
            </div>
          ))}
        </div>
        <ul className="grid gap-1 text-xs text-muted-foreground">
          {data.observacoes.map(note => <li key={note}>{note}</li>)}
        </ul>
      </section>
    );
  }
  if (name === "consultar_saldos" || name === "movimentacoes_por_categoria") {
    const parsed = balancesOutputSchema.safeParse(output);
    return parsed.success ? <SummaryCards items={parsed.data.resumo} notes={parsed.data.observacoes} /> : null;
  }
  if (name === "listar_contas") {
    const parsed = accountsOutputSchema.safeParse(output);
    return parsed.success ? (
      <ul aria-label="Contas" className="grid gap-2 sm:grid-cols-2">
        {parsed.data.contas.map((account) => (
          <AccountCard key={account.id} account={account} />
        ))}
      </ul>
    ) : null;
  }
  return null;
}
