import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, LogOut, Trash2, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { TransactionForm } from "@/components/finance/TransactionForm";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";
import {
  AUTH_LOCALE,
  dayLabel,
  formatBRL,
  monthLabel,
  shiftMonth,
  summarize,
} from "@/lib/finance";
import {
  PAGE_SIZE,
  deleteTransaction,
  fetchTotals,
  fetchTransactions,
  type Transaction,
} from "@/lib/transactions";
import { cn } from "@/lib/utils";

type User = { id: string; name?: string; email?: string; image?: string | null };

function UserBar({ user }: { user: User }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const label = user.name ?? user.email ?? "Minha conta";

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <Avatar className="size-8">
        {user.image && <AvatarImage src={user.image} alt="" />}
        <AvatarFallback>{label.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="hidden max-w-40 truncate text-sm sm:inline">{label}</span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          const { error } = lovable.auth.openAccount({ locale: AUTH_LOCALE });
          if (error) toast.error("Não foi possível abrir a página da conta.");
        }}
      >
        <UserRound />
        <span className="hidden sm:inline">Gerenciar conta</span>
        <span className="sr-only sm:hidden">Gerenciar conta</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() =>
          void lovable.auth.signOut({ callbackURL: "/" }).then(({ error }) => {
            if (error) {
              toast.error("Não foi possível sair. Tente de novo.");
              return;
            }
            queryClient.clear();
            void router.invalidate();
          })
        }
      >
        <LogOut />
        Sair
      </Button>
    </div>
  );
}

function groupByDay(rows: Transaction[]): Array<[string, Transaction[]]> {
  const groups = new Map<string, Transaction[]>();
  for (const row of rows) {
    const list = groups.get(row.occurred_on);
    if (list) list.push(row);
    else groups.set(row.occurred_on, [row]);
  }
  return [...groups.entries()];
}

export function Dashboard({ user, month }: { user: User; month: string }) {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(PAGE_SIZE);

  const totals = useQuery({
    queryKey: ["transactions", user.id, month, "totals"],
    queryFn: () => fetchTotals(month),
  });
  const list = useQuery({
    queryKey: ["transactions", user.id, month, "list", limit],
    queryFn: () => fetchTransactions(month, limit),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: deleteTransaction,
    onSuccess: async () => {
      toast.success("Lançamento apagado");
      await queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: () => toast.error("Não foi possível apagar. Tente de novo."),
  });

  const summary = summarize(totals.data ?? []);
  const expenseByCategory = (totals.data ?? [])
    .filter((row) => row.kind === "expense")
    .sort((a, b) => b.total_cents - a.total_cents);
  const rows = list.data ?? [];

  return (
    <div className="min-h-screen pb-16">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-5 sm:px-5">
        <span className="font-display text-2xl font-semibold tracking-tight">Caderneta</span>
        <UserBar user={user} />
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-5">
        <nav aria-label="Mês" className="flex items-center justify-between gap-2 border-y py-2">
          <Button asChild variant="ghost" size="icon" aria-label="Mês anterior">
            <Link to="/" search={{ mes: shiftMonth(month, -1) }}>
              <ChevronLeft />
            </Link>
          </Button>
          <h1 className="font-display text-xl font-medium first-letter:uppercase">{monthLabel(month)}</h1>
          <Button asChild variant="ghost" size="icon" aria-label="Próximo mês">
            <Link to="/" search={{ mes: shiftMonth(month, 1) }}>
              <ChevronRight />
            </Link>
          </Button>
        </nav>

        <section aria-label="Resumo do mês" className="py-8">
          {totals.isError ? (
            <p role="alert" className="text-expense">
              Não foi possível carregar o resumo deste mês.
            </p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-[1.4fr_1fr_1fr] sm:items-end">
              <div>
                <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">Saldo do mês</p>
                <p
                  data-testid="balance"
                  className={cn(
                    "mt-1 font-display text-5xl font-medium tabular-nums sm:text-6xl",
                    summary.balance < 0 ? "text-expense" : "text-foreground",
                    totals.isPending && "opacity-40",
                  )}
                >
                  {formatBRL(summary.balance)}
                </p>
              </div>
              <div className="border-l-2 border-income pl-4">
                <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">Ganhos</p>
                <p data-testid="income" className="mt-1 text-2xl text-income tabular-nums">
                  {formatBRL(summary.income)}
                </p>
              </div>
              <div className="border-l-2 border-expense pl-4">
                <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">Gastos</p>
                <p data-testid="expense" className="mt-1 text-2xl text-expense tabular-nums">
                  {formatBRL(summary.expense)}
                </p>
              </div>
            </div>
          )}
        </section>

        <div className="grid gap-8 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start">
          <div className="grid gap-6">
            <TransactionForm key={month} month={month} />

            {expenseByCategory.length > 0 && (
              <section className="rounded-2xl border bg-card p-5 sm:p-6">
                <h2 className="font-display text-xl font-medium">Para onde foi</h2>
                <ul className="mt-4 grid gap-3">
                  {expenseByCategory.map((row) => (
                    <li key={row.category}>
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="truncate">{row.category}</span>
                        <span className="shrink-0 tabular-nums">{formatBRL(row.total_cents)}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-expense"
                          style={{ width: `${Math.max(2, (row.total_cents / summary.expense) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <section aria-label="Lançamentos">
            <h2 className="font-display text-2xl font-medium">Lançamentos</h2>
            {list.isError ? (
              <p role="alert" className="mt-4 text-expense">
                Não foi possível carregar os lançamentos.
              </p>
            ) : list.isPending ? (
              <p className="mt-4 text-muted-foreground">Carregando…</p>
            ) : rows.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
                Nada anotado neste mês ainda. Comece pelo primeiro gasto ou ganho.
              </p>
            ) : (
              <div className="mt-2">
                {groupByDay(rows).map(([day, items]) => (
                  <div key={day}>
                    <h3 className="mt-5 text-xs tracking-[0.14em] text-muted-foreground uppercase">
                      {dayLabel(day)}
                    </h3>
                    <ul>
                      {items.map((row) => (
                        <li
                          key={row.id}
                          className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-dashed py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{row.description}</p>
                            <p className="text-xs text-muted-foreground">{row.category}</p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 tabular-nums",
                              row.kind === "income" ? "text-income" : "text-expense",
                            )}
                          >
                            {row.kind === "income" ? "+" : "−"} {formatBRL(row.amount_cents)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="shrink-0 text-muted-foreground hover:text-expense"
                            aria-label={`Apagar ${row.description}`}
                            disabled={remove.isPending}
                            onClick={() => {
                              if (window.confirm(`Apagar "${row.description}"?`)) remove.mutate(row.id);
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {rows.length >= limit && (
                  <Button
                    variant="outline"
                    className="mt-5 w-full"
                    onClick={() => setLimit((value) => value + PAGE_SIZE)}
                  >
                    Ver mais lançamentos
                  </Button>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
