"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { addCategory, deleteCategory } from "@/app/money-actions";
import type { CustomCategory } from "@/lib/db/schema";
import { ConfirmDialog } from "./Dialogs";
import { TrashIcon } from "./Icons";

export function CategoryManager({ categories }: { categories: CustomCategory[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addCategory, null);
  const [deleting, setDeleting] = useState<CustomCategory | null>(null);
  const [removing, startTransition] = useTransition();
  return (
    <div className="card divide-y divide-border">
      <form action={action} className="space-y-2 p-4">
        <div className="flex gap-2">
          <input name="name" required maxLength={30} placeholder="Ex.: Pets" aria-label="Nome da categoria" className="field" />
          <select name="kind" aria-label="Tipo" className="field w-auto">
            <option value="despesa">Despesa</option>
            <option value="receita">Receita</option>
          </select>
        </div>
        <button type="submit" className="btn btn-secondary w-full" disabled={pending}>
          Criar categoria
        </button>
        {state && !state.ok && (
          <p role="alert" className="text-sm text-danger">
            {state.message}
          </p>
        )}
      </form>
      {categories.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-2 py-1.5 pr-1 pl-4">
          <span className="min-w-0 truncate">
            {c.name} <span className="text-xs text-muted">{c.kind === "receita" ? "receita" : "despesa"}</span>
          </span>
          <button
            type="button"
            onClick={() => setDeleting(c)}
            aria-label={`Excluir categoria ${c.name}`}
            className="grid size-11 place-items-center text-muted hover:text-danger"
          >
            <TrashIcon className="size-[18px]" />
          </button>
        </div>
      ))}
      {deleting && (
        <ConfirmDialog
          title="Excluir categoria?"
          message={`Os lançamentos em "${deleting.name}" passam para "Outros". O limite e as regras dela também são excluídos.`}
          pending={removing}
          onCancel={() => setDeleting(null)}
          onConfirm={() =>
            startTransition(async () => {
              await deleteCategory(deleting.id);
              setDeleting(null);
            })
          }
        />
      )}
    </div>
  );
}
