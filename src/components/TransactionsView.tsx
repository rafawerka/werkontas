"use client";

import { useCallback, useState, useTransition } from "react";
import { deleteTransaction } from "@/app/actions";
import { dayLabel } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import type { AccountOption, TransactionRow } from "@/lib/queries";
import { ConfirmDialog } from "./Dialogs";
import { PlusIcon, TrashIcon } from "./Icons";
import { TransactionForm, type EditableTransaction } from "./TransactionForm";

export function AddButton({ onClick, label = "Novo lançamento" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="fixed right-4 z-20 grid size-14 place-items-center rounded-2xl bg-primary text-primary-fg shadow-[0_8px_24px_-8px_color-mix(in_srgb,var(--primary)_70%,transparent)] hover:brightness-110 sm:right-[max(1.5rem,calc(50vw-21rem))]"
      style={{ bottom: "calc(5.25rem + env(safe-area-inset-bottom))" }}
    >
      <PlusIcon className="size-7" />
    </button>
  );
}

/** Botão "+" com o formulário de novo lançamento (usado no resumo). */
export function NewTransaction({ accounts }: { accounts: AccountOption[] }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <AddButton onClick={() => setOpen(true)} />
      {open && <TransactionForm accounts={accounts} onClose={close} />}
    </>
  );
}

export function TransactionsView({
  transactions,
  accounts,
  emptyMessage = "Nenhum lançamento neste mês. Toque no + para criar o primeiro.",
  showYear = false,
}: {
  transactions: TransactionRow[];
  accounts: AccountOption[];
  emptyMessage?: string;
  showYear?: boolean;
}) {
  const [allInstallments, setAllInstallments] = useState(false);
  const [editing, setEditing] = useState<EditableTransaction | "new" | null>(null);
  const [deleting, setDeleting] = useState<TransactionRow | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => setEditing(null), []);

  const groups = new Map<string, TransactionRow[]>();
  for (const t of transactions) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);

  function confirmDelete() {
    if (!deleting) return;
    startTransition(async () => {
      await deleteTransaction(deleting.id, allInstallments);
      setDeleting(null);
      setAllInstallments(false);
      setEditing(null);
    });
  }

  return (
    <>
      {transactions.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted">{emptyMessage}</p>
      ) : (
        <div className="space-y-5">
          {[...groups.entries()].map(([date, items]) => (
            <section key={date}>
              <h3 className="mb-2 px-1 text-sm font-semibold text-muted first-letter:uppercase">{dayLabel(date)}
                {showYear && ` de ${date.slice(0, 4)}`}
              </h3>
              <ul className="card divide-y divide-border">
                {items.map((t) => (
                  <li key={t.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(t)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-4 text-left hover:bg-surface-2/50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{t.description}</span>
                        <span className="block truncate text-xs text-muted">
                          {t.category}
                          {t.installmentTotal && ` · parcela ${t.installmentNumber} de ${t.installmentTotal}`} · {t.accountName}
                        </span>
                      </span>
                      <span className={`figure shrink-0 font-semibold ${t.kind === "receita" ? "text-income" : "text-expense"}`}>
                        {t.kind === "receita" ? "+" : "-"} {formatBRL(t.amountCents)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(t)}
                      aria-label={`Excluir ${t.description}`}
                      className="grid size-10 shrink-0 place-items-center text-muted hover:text-danger"
                    >
                      <TrashIcon className="size-[18px]" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <AddButton onClick={() => setEditing("new")} />

      {editing && (
        <TransactionForm
          key={editing === "new" ? "new" : editing.id}
          accounts={accounts}
          transaction={editing === "new" ? undefined : editing}
          onClose={close}
          onDelete={
            editing === "new" ? undefined : () => setDeleting(transactions.find((t) => t.id === editing.id) ?? null)
          }
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Excluir lançamento?"
          message={`"${deleting.description}" de ${formatBRL(deleting.amountCents)} será excluído. Essa ação não pode ser desfeita.`}
          pending={pending}
          onConfirm={confirmDelete}
          onCancel={() => {
            setDeleting(null);
            setAllInstallments(false);
          }}
        >
          {deleting.installmentTotal && (
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={allInstallments}
                onChange={(e) => setAllInstallments(e.target.checked)}
                className="mt-0.5 size-4 accent-[var(--primary)]"
              />
              Excluir também as outras parcelas desta compra
            </label>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}
