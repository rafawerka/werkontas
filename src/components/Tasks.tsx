"use client";

import { useActionState, useCallback, useState } from "react";
import type { ActionState } from "@/app/actions";
import { deleteTask, saveTask, toggleTask } from "@/app/life-actions";
import { dayLabel, shortDate } from "@/lib/dates";
import type { Task } from "@/lib/db/schema";
import { addDays, isRepeat, REPEAT_LABELS } from "@/lib/schedule";
import { CheckButton, Field, FormSheet, RepeatSelect } from "./Form";
import { PlusIcon, StarIcon } from "./Icons";

function dueText(date: string, today: string): string {
  if (date === today) return "Hoje";
  if (date === addDays(today, 1)) return "Amanhã";
  if (date === addDays(today, -1)) return "Ontem";
  return date > today && date <= addDays(today, 6) ? dayLabel(date).split(",")[0] : shortDate(date);
}

export function TaskForm({ task, onClose }: { task: Task; onClose: () => void }) {
  return (
    <FormSheet
      title="Editar tarefa"
      id={task.id}
      action={saveTask}
      onClose={onClose}
      remove={{
        question: "Excluir tarefa?",
        message: `"${task.title}" será excluída${task.repeat ? " e não vai mais se repetir" : ""}.`,
        run: () => deleteTask(task.id),
      }}
    >
      <Field label="Tarefa">
        <input name="title" required maxLength={200} defaultValue={task.title} className="field" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Para quando">
          <input type="date" name="dueDate" defaultValue={task.dueDate ?? ""} className="field" />
        </Field>
        <Field label="Repetir">
          <RepeatSelect defaultValue={task.repeat} />
        </Field>
      </div>
      <Field label="Detalhes">
        <textarea name="notes" rows={3} maxLength={2000} defaultValue={task.notes ?? ""} className="field" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="important" defaultChecked={task.important} className="size-4 accent-[var(--primary)]" />
        Importante
      </label>
    </FormSheet>
  );
}

export function TaskList({ tasks, today }: { tasks: Task[]; today: string }) {
  const [editing, setEditing] = useState<Task | null>(null);
  const close = useCallback(() => setEditing(null), []);
  return (
    <>
      <ul className="card divide-y divide-border">
        {tasks.map((t) => {
          const done = !!t.doneAt;
          const late = !done && !!t.dueDate && t.dueDate < today;
          const details = [
            t.dueDate && !done ? dueText(t.dueDate, today) : null,
            isRepeat(t.repeat) ? REPEAT_LABELS[t.repeat].toLowerCase() : null,
            t.notes ? "com detalhes" : null,
          ].filter(Boolean);
          return (
            <li key={t.id} className="flex items-center pl-1.5">
              <CheckButton checked={done} label={`Concluir ${t.title}`} onToggle={(next) => toggleTask(t.id, next)} />
              <button
                type="button"
                onClick={() => setEditing(t)}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pr-4 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className={`block break-words ${done ? "text-muted line-through" : "font-medium"}`}>{t.title}</span>
                  {details.length > 0 && (
                    <span className={`block text-xs ${late ? "font-medium text-danger" : "text-muted"}`}>{details.join(", ")}</span>
                  )}
                </span>
                {t.important && !done && (
                  <span role="img" aria-label="Importante" className="shrink-0 text-warn">
                    <StarIcon className="size-5 fill-current" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {editing && <TaskForm task={editing} onClose={close} />}
    </>
  );
}

/** Campo sempre visível: escrever e dar Enter já cria. */
export function NewTask({ today, defaultToday = false }: { today: string; defaultToday?: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveTask, null);
  return (
    <form action={action} className="card space-y-2 p-3">
      <div className="flex gap-2">
        <input
          name="title"
          required
          maxLength={200}
          autoComplete="off"
          placeholder="O que você precisa fazer?"
          aria-label="Nova tarefa"
          className="field"
        />
        <button type="submit" className="btn btn-primary shrink-0 px-3" disabled={pending} aria-label="Adicionar tarefa">
          <PlusIcon />
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          key={today}
          type="date"
          name="dueDate"
          aria-label="Para quando"
          defaultValue={defaultToday ? today : ""}
          className="field w-auto flex-1 py-2 text-sm"
        />
        <div className="flex-1 [&_select]:py-2 [&_select]:text-sm">
          <RepeatSelect />
        </div>
      </div>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
