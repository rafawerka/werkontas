"use client";

import { useActionState, useEffect, useState } from "react";
import { saveTransaction, type ActionState } from "@/app/actions";
import type { TxKind } from "@/lib/categories";
import { todayISO } from "@/lib/dates";
import { formatAmountInput, formatBRL, parseAmount } from "@/lib/money";
import { splitInstallments } from "@/lib/schedule";
import type { AccountOption } from "@/lib/queries";
import { useCategories } from "./CategoriesProvider";
import { MoneyInput } from "./MoneyInput";
import { Sheet } from "./Dialogs";

export type EditableTransaction = {
  id: number;
  kind: TxKind;
  amountCents: number;
  description: string;
  category: string;
  accountId: number;
  date: string;
  counterpartyLabel?: string | null;
};

export function TransactionForm({
  accounts,
  transaction,
  onClose,
  onDelete,
}: {
  accounts: AccountOption[];
  transaction?: EditableTransaction;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveTransaction, null);
  const [kind, setKind] = useState<TxKind>(transaction?.kind ?? "despesa");
  const lists = useCategories();
  const [category, setCategory] = useState(transaction?.category ?? lists.despesa[0]);
  const categories = lists[kind];
  const [amount, setAmount] = useState("");
  const [installments, setInstallments] = useState(1);
  const total = parseAmount(amount) ?? 0;

  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  function changeKind(next: TxKind) {
    setKind(next);
    const list = lists[next];
    if (!list.includes(category)) setCategory(list[0]);
  }

  return (
    <Sheet title={transaction ? "Editar lançamento" : "Novo lançamento"} onClose={onClose}>
      <form action={action} className="space-y-4">
        {transaction && <input type="hidden" name="id" value={transaction.id} />}
        <input type="hidden" name="kind" value={kind} />

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
          {(["despesa", "receita"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => changeKind(k)}
              className={`rounded-lg py-2 text-sm font-semibold ${
                kind === k ? `bg-surface shadow-sm ${k === "despesa" ? "text-expense" : "text-income"}` : "text-muted"
              }`}
            >
              {k === "despesa" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="mb-1 block text-sm text-muted">Valor</span>
          <MoneyInput
            name="amount"
            required
            placeholder="0,00"
            defaultValue={transaction ? formatAmountInput(transaction.amountCents) : ""}
            autoFocus={!transaction}
            onValueChange={setAmount}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm text-muted">Descrição</span>
          <input name="description" required maxLength={200} defaultValue={transaction?.description} className="field" />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-sm text-muted">Categoria</span>
            <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className="field">
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-muted">Conta</span>
            <select name="accountId" defaultValue={transaction?.accountId ?? accounts[0]?.id} className="field">
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm text-muted">Data</span>
          <input type="date" name="date" required defaultValue={transaction?.date ?? todayISO()} className="field" />
        </label>

        {!transaction && kind === "despesa" && (
          <label className="block">
            <span className="mb-1 block text-sm text-muted">Parcelas</span>
            <select
              name="installments"
              value={installments}
              onChange={(e) => setInstallments(Number(e.target.value))}
              className="field"
            >
              <option value={1}>À vista</option>
              {Array.from({ length: 23 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n}>
                  {n}x{total >= n ? ` de ${formatBRL(splitInstallments(total, n)[0])}` : ""}
                </option>
              ))}
            </select>
            {installments > 1 && (
              <span className="mt-1 block text-xs text-muted">
                Informe o valor total da compra. Entra uma parcela por mês, a partir da data acima.
              </span>
            )}
          </label>
        )}

        {transaction && (category !== transaction.category || kind !== transaction.kind) && (
          <label className="flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-sm">
            <input type="checkbox" name="remember" defaultChecked className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>
              Sempre usar <strong>{category}</strong> para{" "}
              <strong>{transaction.counterpartyLabel || transaction.description}</strong>, inclusive nos lançamentos
              anteriores e nos próximos.
            </span>
          </label>
        )}

        {state && !state.ok && <p className="text-sm text-danger">{state.message}</p>}

        <div className={`grid gap-2 ${onDelete ? "grid-cols-[auto_1fr]" : ""}`}>
          {onDelete && (
            <button type="button" className="btn btn-secondary text-danger" onClick={onDelete}>
              Excluir
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
