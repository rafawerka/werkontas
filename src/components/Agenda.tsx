"use client";

import { useCallback, useState } from "react";
import { deleteEvent, saveEvent } from "@/app/life-actions";
import type { EventOnDay } from "@/lib/life-queries";
import { isRepeat, REPEAT_LABELS } from "@/lib/schedule";
import { Field, FormSheet, RepeatSelect } from "./Form";
import { AddButton } from "./TransactionsView";

export function EventList({ events, day, canAdd = false }: { events: EventOnDay[]; day: string; canAdd?: boolean }) {
  const [editing, setEditing] = useState<EventOnDay | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);
  const current = editing === "new" ? undefined : (editing ?? undefined);
  return (
    <>
      {events.length > 0 && (
        <ul className="card divide-y divide-border">
          {events.map((e) => (
            <li key={`${e.id}-${e.day}`}>
              <button type="button" onClick={() => setEditing(e)} className="flex w-full gap-4 px-4 py-3 text-left">
                <span className="figure w-14 shrink-0 font-semibold text-primary">{e.time ?? "Dia todo"}</span>
                <span className="min-w-0">
                  <span className="block font-medium break-words">{e.title}</span>
                  {(e.place || e.repeat || e.notes) && (
                    <span className="block text-xs break-words text-muted">
                      {[e.place, isRepeat(e.repeat) ? REPEAT_LABELS[e.repeat].toLowerCase() : null, e.notes]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {canAdd && <AddButton label="Novo compromisso" onClick={() => setEditing("new")} />}
      {editing && (
        <FormSheet
          title={current ? "Editar compromisso" : "Novo compromisso"}
          id={current?.id}
          action={saveEvent}
          onClose={close}
          remove={
            current && {
              question: "Excluir compromisso?",
              message: `"${current.title}" será excluído${current.repeat ? ", com todas as repetições" : ""}.`,
              run: () => deleteEvent(current.id),
            }
          }
        >
          <Field label="O que é">
            <input name="title" required maxLength={200} placeholder="Ex.: dentista" defaultValue={current?.title} className="field" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={current?.repeat ? "Começou em" : "Data"}>
              <input type="date" name="date" required defaultValue={current?.date ?? day} className="field" />
            </Field>
            <Field label="Hora (opcional)">
              <input type="time" name="time" defaultValue={current?.time ?? ""} className="field" />
            </Field>
          </div>
          <Field label="Repetir">
            <RepeatSelect defaultValue={current?.repeat} />
          </Field>
          <Field label="Onde">
            <input name="place" maxLength={200} defaultValue={current?.place ?? ""} className="field" />
          </Field>
          <Field label="Detalhes">
            <textarea name="notes" rows={2} maxLength={2000} defaultValue={current?.notes ?? ""} className="field" />
          </Field>
        </FormSheet>
      )}
    </>
  );
}
