"use client";

import { useCallback, useState } from "react";
import { deleteGoal, moveGoalMoney, saveGoal } from "@/app/money-actions";
import type { Goal } from "@/lib/db/schema";
import { formatAmountInput, formatBRL } from "@/lib/money";
import { Field, FormSheet } from "./Form";
import { MoneyInput } from "./MoneyInput";
import { AddButton } from "./TransactionsView";

function monthsLeft(today: string, deadline: string): number {
  const [y1, m1] = today.split("-").map(Number);
  const [y2, m2] = deadline.split("-").map(Number);
  return Math.max(1, (y2 - y1) * 12 + (m2 - m1));
}

function hint(goal: Goal, today: string): string {
  const missing = goal.targetCents - goal.savedCents;
  if (missing <= 0) return "Meta alcançada!";
  if (!goal.deadline) return `Faltam ${formatBRL(missing)}`;
  const date = goal.deadline.split("-").reverse().join("/");
  if (goal.deadline < today) return `Faltam ${formatBRL(missing)}. O prazo era ${date}`;
  return `Guarde ${formatBRL(Math.ceil(missing / monthsLeft(today, goal.deadline)))} por mês até ${date}`;
}

export function GoalsView({ goals, today }: { goals: Goal[]; today: string }) {
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [moving, setMoving] = useState<Goal | null>(null);
  const closeEdit = useCallback(() => setEditing(null), []);
  const closeMove = useCallback(() => setMoving(null), []);
  const current = editing === "new" ? undefined : (editing ?? undefined);

  return (
    <>
      {goals.length === 0 ? (
        <p className="card p-4 text-sm text-muted">
          Nenhuma meta ainda. Toque no + e diga quanto você quer juntar, por exemplo para uma viagem.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {goals.map((g) => {
            const pct = Math.min(100, Math.floor((g.savedCents / g.targetCents) * 100));
            return (
              <li key={g.id} className="card flex flex-col gap-3 p-4">
                <button type="button" onClick={() => setEditing(g)} className="text-left">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{g.name}</span>
                    <span className="tabular text-sm text-muted">{pct}%</span>
                  </span>
                  <span className="figure mt-2 block text-2xl font-semibold">{formatBRL(g.savedCents)}</span>
                  <span className="tabular block text-xs text-muted">de {formatBRL(g.targetCents)}</span>
                </button>
                <div className="meter">
                  <div
                    className={`h-full rounded-full ${pct >= 100 ? "bg-income" : "bg-primary"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="flex-1 text-sm text-muted">{hint(g, today)}</p>
                <button type="button" className="btn btn-secondary" onClick={() => setMoving(g)}>
                  Guardar ou retirar
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <AddButton label="Nova meta" onClick={() => setEditing("new")} />

      {editing && (
        <FormSheet
          title={current ? "Editar meta" : "Nova meta"}
          id={current?.id}
          action={saveGoal}
          onClose={closeEdit}
          remove={
            current && {
              question: "Excluir meta?",
              message: `"${current.name}" e o valor anotado nela serão excluídos.`,
              run: () => deleteGoal(current.id),
            }
          }
        >
          <Field label="Nome">
            <input name="name" required maxLength={80} placeholder="Ex.: viagem" defaultValue={current?.name} className="field" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quanto quer juntar">
              <MoneyInput
                name="target"
                required
                placeholder="0,00"
                defaultValue={current ? formatAmountInput(current.targetCents) : ""}
              />
            </Field>
            <Field label="Até quando (opcional)">
              <input type="date" name="deadline" defaultValue={current?.deadline ?? ""} className="field" />
            </Field>
          </div>
        </FormSheet>
      )}

      {moving && (
        <FormSheet title={moving.name} id={moving.id} action={moveGoalMoney} onClose={closeMove} submitLabel="Confirmar">
          <Field label="O que você quer fazer">
            <select name="direction" className="field">
              <option value="guardar">Guardar dinheiro</option>
              <option value="retirar">Retirar dinheiro</option>
            </select>
          </Field>
          <Field label="Valor">
            <MoneyInput name="amount" required placeholder="0,00" autoFocus />
          </Field>
          <p className="text-xs text-muted">Isso só atualiza a meta. O saldo das suas contas não muda.</p>
        </FormSheet>
      )}
    </>
  );
}
