"use client";

import { useCallback, useState } from "react";
import { deleteRecurring, saveRecurring, setRecurringPaid } from "@/app/money-actions";
import type { TxKind } from "@/lib/categories";
import { shortDate } from "@/lib/dates";
import { formatAmountInput, formatBRL } from "@/lib/money";
import type { AccountOption } from "@/lib/queries";
import type { Bill } from "@/lib/recurring";
import { useCategories } from "./CategoriesProvider";
import { CheckButton, Field, FormSheet } from "./Form";
import { MoneyInput } from "./MoneyInput";
import { AddButton } from "./TransactionsView";

export function BillRow({
  bill,
  month,
  today,
  onEdit,
}: {
  bill: Bill;
  month: string;
  today: string;
  onEdit?: () => void;
}) {
  const income = bill.kind === "receita";
  const late = !bill.paid && bill.dueDate < today;
  const status = bill.paid ? (income ? "Recebida" : "Paga") : late ? "Atrasada" : bill.dueDate === today ? "Vence hoje" : "";
  const text = (
    <>
      <span className="min-w-0">
        <span className={`block truncate font-medium ${bill.paid ? "text-muted" : ""}`}>{bill.description}</span>
        <span className="block truncate text-xs text-muted">
          Dia {shortDate(bill.dueDate)}
          {status && <span className={late ? "font-semibold text-danger" : ""}>, {status.toLowerCase()}</span>}
          {onEdit && !bill.paid && bill.autoPost && !late && ", lança sozinha"}
        </span>
      </span>
      <span className={`figure shrink-0 font-semibold ${bill.paid ? "text-muted" : income ? "text-income" : ""}`}>
        {income ? "+ " : ""}
        {formatBRL(bill.amountCents)}
      </span>
    </>
  );
  const layout = "flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pr-4 text-left";
  return (
    <li className="flex items-center pl-1.5">
      <CheckButton
        checked={bill.paid}
        label={`${bill.description}: marcar como ${income ? "recebida" : "paga"}`}
        onToggle={(next) => setRecurringPaid(bill.id, month, next)}
      />
      {onEdit ? (
        <button type="button" onClick={onEdit} className={layout}>
          {text}
        </button>
      ) : (
        <div className={layout}>{text}</div>
      )}
    </li>
  );
}

function BillForm({ bill, accounts, onClose }: { bill?: Bill; accounts: AccountOption[]; onClose: () => void }) {
  const lists = useCategories();
  const [kind, setKind] = useState<TxKind>(bill?.kind ?? "despesa");
  return (
    <FormSheet
      title={bill ? "Editar conta fixa" : "Nova conta fixa"}
      id={bill?.id}
      action={saveRecurring}
      onClose={onClose}
      remove={
        bill && {
          question: "Excluir conta fixa?",
          message: `"${bill.description}" deixa de aparecer nos próximos meses. O que já foi lançado continua.`,
          run: () => deleteRecurring(bill.id),
        }
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo">
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as TxKind)} className="field">
            <option value="despesa">Despesa</option>
            <option value="receita">Receita</option>
          </select>
        </Field>
        <Field label="Valor">
          <MoneyInput name="amount" required placeholder="0,00" defaultValue={bill ? formatAmountInput(bill.baseCents) : ""} />
        </Field>
      </div>
      <Field label="Nome">
        <input
          name="description"
          required
          maxLength={200}
          placeholder={kind === "despesa" ? "Ex.: aluguel, internet, Spotify" : "Ex.: bolsa, salário"}
          defaultValue={bill?.description}
          className="field"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Categoria">
          <select key={kind} name="category" defaultValue={bill?.kind === kind ? bill.category : kind === "despesa" ? "Moradia" : undefined} className="field">
            {lists[kind].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Conta">
          <select name="accountId" defaultValue={bill?.accountId ?? accounts[0]?.id} className="field">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Todo dia">
          <input
            type="number"
            name="day"
            required
            min={1}
            max={31}
            inputMode="numeric"
            defaultValue={bill?.day}
            placeholder="1 a 31"
            className="field"
          />
        </Field>
        {!bill && (
          <Field label="Começa">
            <select name="start" className="field">
              <option value="atual">Neste mês</option>
              <option value="proximo">No mês que vem</option>
            </select>
          </Field>
        )}
      </div>
      <label className="flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-sm">
        <input
          type="checkbox"
          name="autoPost"
          defaultChecked={bill?.autoPost ?? true}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        <span>
          Lançar sozinha no vencimento.
          <span className="block text-xs text-muted">
            Se o banco conectado já traz esse gasto, desligue para não contar duas vezes.
          </span>
        </span>
      </label>
    </FormSheet>
  );
}

export function BillsView({
  bills,
  accounts,
  month,
  today,
}: {
  bills: Bill[];
  accounts: AccountOption[];
  month: string;
  today: string;
}) {
  const [editing, setEditing] = useState<Bill | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);
  return (
    <>
      {bills.length === 0 ? (
        <p className="card p-4 text-sm text-muted">
          Nenhuma conta fixa neste mês. Toque no + para cadastrar aluguel, assinaturas ou a sua bolsa.
        </p>
      ) : (
        <ul className="card divide-y divide-border">
          {bills.map((b) => (
            <BillRow key={b.id} bill={b} month={month} today={today} onEdit={() => setEditing(b)} />
          ))}
        </ul>
      )}
      <AddButton label="Nova conta fixa" onClick={() => setEditing("new")} />
      {editing && <BillForm bill={editing === "new" ? undefined : editing} accounts={accounts} onClose={close} />}
    </>
  );
}
