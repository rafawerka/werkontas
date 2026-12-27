"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { addList, addListItems, clearDoneItems, deleteList, toggleListItem } from "@/app/life-actions";
import type { ListView } from "@/lib/life-queries";
import { ConfirmDialog } from "./Dialogs";
import { CheckButton } from "./Form";
import { PlusIcon, TrashIcon } from "./Icons";

function ListCard({ list }: { list: ListView }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addListItems, null);
  const [confirming, setConfirming] = useState(false);
  const [busy, startTransition] = useTransition();
  const done = list.items.filter((i) => i.done).length;
  return (
    <li className="card">
      <div className="flex items-center justify-between gap-2 pt-2 pr-1 pl-4">
        <h2 className="min-w-0 truncate font-display text-lg font-semibold">{list.name}</h2>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Excluir lista ${list.name}`}
          className="grid size-11 shrink-0 place-items-center text-muted hover:text-danger"
        >
          <TrashIcon className="size-[18px]" />
        </button>
      </div>
      <ul>
        {list.items.map((i) => (
          <li key={i.id} className="flex items-center pr-4 pl-1.5">
            <CheckButton round checked={i.done} label={i.text} onToggle={(next) => toggleListItem(i.id, next)} />
            <span className={`min-w-0 flex-1 break-words ${i.done ? "text-muted line-through" : ""}`}>{i.text}</span>
          </li>
        ))}
      </ul>
      <form action={action} className="flex gap-2 p-3">
        <input type="hidden" name="listId" value={list.id} />
        <input
          name="text"
          required
          maxLength={2000}
          autoComplete="off"
          placeholder="Arroz, café, sabão"
          aria-label={`Adicionar em ${list.name}`}
          className="field"
        />
        <button type="submit" className="btn btn-secondary shrink-0 px-3" disabled={pending} aria-label="Adicionar item">
          <PlusIcon />
        </button>
      </form>
      {state && !state.ok && <p className="px-4 pb-3 text-sm text-danger">{state.message}</p>}
      {done > 0 && (
        <button
          type="button"
          disabled={busy}
          onClick={() => startTransition(async () => void (await clearDoneItems(list.id)))}
          className="w-full border-t border-border py-3 text-sm font-medium text-primary"
        >
          Limpar {done === 1 ? "o item marcado" : `os ${done} itens marcados`}
        </button>
      )}
      {confirming && (
        <ConfirmDialog
          title="Excluir lista?"
          message={`"${list.name}" e os itens dela serão excluídos.`}
          pending={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={() => startTransition(async () => void (await deleteList(list.id)))}
        />
      )}
    </li>
  );
}

export function ListsView({ lists }: { lists: ListView[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addList, null);
  return (
    <>
      <form action={action} className="flex gap-2">
        <input
          name="name"
          required
          maxLength={80}
          autoComplete="off"
          placeholder={lists.length ? "Nova lista" : "Nome da primeira lista, ex.: Mercado"}
          aria-label="Nome da lista"
          className="field"
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={pending}>
          Criar
        </button>
      </form>
      {state && !state.ok && <p className="text-sm text-danger">{state.message}</p>}
      <ul className="grid items-start gap-3 sm:grid-cols-2">
        {lists.map((l) => (
          <ListCard key={l.id} list={l} />
        ))}
      </ul>
    </>
  );
}
