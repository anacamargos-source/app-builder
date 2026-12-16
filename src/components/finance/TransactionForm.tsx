import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  dayOf,
  monthOf,
  parseAmountToCents,
  type Kind,
} from "@/lib/finance";
import { addTransaction } from "@/lib/transactions";
import { cn } from "@/lib/utils";

function defaultDay(month: string): string {
  const today = new Date();
  return monthOf(today) === month ? dayOf(today) : `${month}-01`;
}

export function TransactionForm({ month }: { month: string }) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<Kind>("expense");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [day, setDay] = useState(() => defaultDay(month));
  const [error, setError] = useState<string | null>(null);

  const categories = kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  const save = useMutation({
    mutationFn: addTransaction,
    onSuccess: async () => {
      setAmount("");
      setDescription("");
      setError(null);
      toast.success(kind === "expense" ? "Gasto anotado" : "Ganho anotado");
      await queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: () => setError("Não foi possível salvar. Tente de novo."),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseAmountToCents(amount);
    const text = description.trim();
    if (cents === null) return setError("Digite um valor maior que zero, como 25,90.");
    if (!text) return setError("Escreva uma descrição.");
    if (text.length > 120) return setError("A descrição pode ter até 120 letras.");
    if (!category) return setError("Escolha uma categoria.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return setError("Escolha uma data.");
    setError(null);
    save.mutate({ kind, amount_cents: cents, description: text, category, occurred_on: day });
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border bg-card p-5 shadow-ledger sm:p-6" noValidate>
      <h2 className="font-display text-2xl font-medium">Novo lançamento</h2>

      <div role="radiogroup" aria-label="Tipo" className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {(["expense", "income"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={kind === option}
            onClick={() => {
              setKind(option);
              setCategory("");
            }}
            className={cn(
              "rounded-md px-3 py-2 text-sm font-medium transition-colors",
              kind === option
                ? option === "expense"
                  ? "bg-expense text-expense-foreground"
                  : "bg-income text-income-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option === "expense" ? "Gasto" : "Ganho"}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="amount">Valor (R$)</Label>
          <Input
            id="amount"
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-12 text-xl tabular-nums"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="description">Descrição</Label>
          <Input
            id="description"
            placeholder={kind === "expense" ? "Ex.: feira da semana" : "Ex.: salário"}
            maxLength={120}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="category">Categoria</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="category" className="w-full">
                <SelectValue placeholder="Escolher" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="day">Data</Label>
            <Input id="day" type="date" className="min-w-0" value={day} onChange={(e) => setDay(e.target.value)} />
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-expense">
          {error}
        </p>
      )}

      <Button type="submit" className="mt-5 w-full" size="lg" disabled={save.isPending}>
        {save.isPending ? "Salvando…" : "Anotar"}
      </Button>
    </form>
  );
}
