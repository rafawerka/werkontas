"use client";

import { useState, useTransition } from "react";
import { saveBudget } from "@/app/actions";
import { formatAmountInput, formatBRL, parseAmount } from "@/lib/money";
import { MoneyInput } from "./MoneyInput";

type Item = { category: string; limitCents: number; spentCents: number };

export function budgetColor(pct: number): string {
  if (pct > 100) return "bg-danger";
  if (pct > 80) return "bg-warn";
  return "bg-primary";
}

function BudgetRow({ item }: { item: Item }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const pct = item.limitCents ? (item.spentCents / item.limitCents) * 100 : 0;

  function commit(value: string) {
    const cents = value.trim() === "" ? 0 : parseAmount(value);
    if (cents === item.limitCents) return;
    startTransition(async () => {
      const res = await saveBudget(item.category, value);
      setError(res?.ok ? null : (res?.message ?? "Erro ao salvar."));
    });
  }

  return (
    <li className="space-y-2 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{item.category}</p>
          <p className="tabular text-xs text-muted">
            {formatBRL(item.spentCents)}
            {item.limitCents ? ` de ${formatBRL(item.limitCents)}` : " gastos, sem limite"}
          </p>
        </div>
        <div className={`w-36 shrink-0 ${pending ? "opacity-60" : ""}`}>
          <MoneyInput
            aria-label={`Limite de ${item.category}`}
            placeholder="Sem limite"
            defaultValue={item.limitCents ? formatAmountInput(item.limitCents) : ""}
            onCommit={commit}
            className="py-2 text-right"
          />
        </div>
      </div>
      {item.limitCents > 0 && (
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div className={`h-full rounded-full ${budgetColor(pct)}`} style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
          <span
            className={`tabular w-11 text-right text-xs font-semibold ${
              pct > 100 ? "text-danger" : pct > 80 ? "text-warn" : "text-muted"
            }`}
          >
            {Math.round(pct)}%
          </span>
        </div>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </li>
  );
}

export function BudgetList({ items }: { items: Item[] }) {
  return (
    <ul className="card divide-y divide-border">
      {items.map((item) => (
        <BudgetRow key={item.category} item={item} />
      ))}
    </ul>
  );
}
