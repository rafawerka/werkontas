"use client";

import { useCallback, useState } from "react";
import { deleteNote, saveNote } from "@/app/life-actions";
import { normalizeText } from "@/lib/categorize";
import { formatDateTime } from "@/lib/dates";
import type { Note } from "@/lib/db/schema";
import { Field, FormSheet } from "./Form";
import { AddButton } from "./TransactionsView";

export function NotesView({ notes }: { notes: Note[] }) {
  const [editing, setEditing] = useState<Note | "new" | null>(null);
  const [query, setQuery] = useState("");
  const close = useCallback(() => setEditing(null), []);
  const current = editing === "new" ? undefined : (editing ?? undefined);
  const wanted = normalizeText(query);
  const visible = notes.filter((n) => normalizeText(`${n.title} ${n.body}`).includes(wanted));

  return (
    <>
      {notes.length > 3 && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar nas notas"
          aria-label="Buscar nas notas"
          className="field"
        />
      )}
      {visible.length === 0 ? (
        <p className="card p-4 text-sm text-muted">
          {notes.length ? "Nenhuma nota com esse texto." : "Nenhuma nota ainda. Toque no + para anotar uma ideia, um endereço ou o que quiser."}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visible.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => setEditing(n)} className="card h-full w-full p-4 text-left hover:border-primary/40">
                {n.title && <span className="block font-semibold break-words">{n.title}</span>}
                {n.body && <span className="mt-1 line-clamp-5 text-sm break-words whitespace-pre-wrap text-muted">{n.body}</span>}
                <span className="mt-3 block text-xs text-muted">
                  {n.pinned && <strong className="font-semibold text-primary">Fixada, </strong>}
                  {formatDateTime(n.updatedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddButton label="Nova nota" onClick={() => setEditing("new")} />
      {editing && (
        <FormSheet
          title={current ? "Editar nota" : "Nova nota"}
          id={current?.id}
          action={saveNote}
          onClose={close}
          remove={
            current && {
              question: "Excluir nota?",
              message: "Essa ação não pode ser desfeita.",
              run: () => deleteNote(current.id),
            }
          }
        >
          <Field label="Título">
            <input name="title" maxLength={200} defaultValue={current?.title} className="field" />
          </Field>
          <Field label="Texto">
            <textarea name="body" rows={10} maxLength={50000} defaultValue={current?.body} className="field" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="pinned" defaultChecked={current?.pinned} className="size-4 accent-[var(--primary)]" />
            Manter no topo
          </label>
        </FormSheet>
      )}
    </>
  );
}
