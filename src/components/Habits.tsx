"use client";

import { useCallback, useOptimistic, useState, useTransition } from "react";
import { deleteHabit, saveHabit, toggleHabit } from "@/app/life-actions";
import { dayLabel } from "@/lib/dates";
import type { HabitView } from "@/lib/life-queries";
import { CheckButton, Field, FormSheet } from "./Form";
import { CheckIcon, FlameIcon } from "./Icons";
import { AddButton } from "./TransactionsView";

const DAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const weekdayName = (date: string) => dayLabel(date).slice(0, 3).toLowerCase();

function Streak({ days }: { days: number }) {
  if (days === 0) return null;
  return (
    <span className="tabular flex shrink-0 items-center gap-1 text-sm font-semibold text-warn">
      <FlameIcon className="size-4" />
      {days} {days === 1 ? "dia" : "dias"}
    </span>
  );
}

/** Versão curta, para a tela Hoje. */
export function TodayHabits({ habits, today }: { habits: HabitView[]; today: string }) {
  return (
    <ul className="card divide-y divide-border">
      {habits.map((h) => (
        <li key={h.id} className="flex min-h-14 items-center gap-1 pr-4 pl-1.5">
          <CheckButton round checked={h.doneToday} label={h.name} onToggle={(next) => toggleHabit(h.id, today, next)} />
          <span className={`min-w-0 flex-1 truncate font-medium ${h.doneToday ? "text-muted" : ""}`}>{h.name}</span>
          <Streak days={h.streak} />
        </li>
      ))}
    </ul>
  );
}

function DayDot({ habit, day }: { habit: HabitView; day: HabitView["week"][number] }) {
  const [done, setDone] = useOptimistic(day.done);
  const [, startTransition] = useTransition();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={`${habit.name}, ${dayLabel(day.date)}`}
      onClick={() =>
        startTransition(async () => {
          setDone(!done);
          await toggleHabit(habit.id, day.date, !done);
        })
      }
      className="flex flex-1 flex-col items-center gap-1.5 py-1 text-xs text-muted"
    >
      {weekdayName(day.date)}
      <span
        className={`grid size-9 place-items-center rounded-full border-2 ${
          done
            ? "border-primary bg-primary text-primary-fg"
            : day.active
              ? "border-muted/40 hover:border-primary"
              : "border-dashed border-border"
        }`}
      >
        {done ? <CheckIcon className="size-4 stroke-[3]" /> : <span className="tabular">{Number(day.date.slice(8))}</span>}
      </span>
    </button>
  );
}

export function HabitsView({ habits }: { habits: HabitView[] }) {
  const [editing, setEditing] = useState<HabitView | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);
  const current = editing === "new" ? undefined : (editing ?? undefined);
  return (
    <>
      {habits.length === 0 ? (
        <p className="card p-4 text-sm text-muted">
          Nenhum hábito ainda. Toque no + para criar um, como beber água, treinar ou estudar.
        </p>
      ) : (
        <ul className="space-y-3">
          {habits.map((h) => (
            <li key={h.id} className="card p-3">
              <button
                type="button"
                onClick={() => setEditing(h)}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left"
              >
                <span className="min-w-0 truncate font-semibold">{h.name}</span>
                {h.streak > 0 ? (
                  <Streak days={h.streak} />
                ) : (
                  <span className="shrink-0 text-xs text-muted">{h.total > 0 ? "Recomece hoje" : "Comece hoje"}</span>
                )}
              </button>
              <div className="flex">
                {h.week.map((day) => (
                  <DayDot key={day.date} habit={h} day={day} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      <AddButton label="Novo hábito" onClick={() => setEditing("new")} />
      {editing && (
        <FormSheet
          title={current ? "Editar hábito" : "Novo hábito"}
          id={current?.id}
          action={saveHabit}
          onClose={close}
          remove={
            current && {
              question: "Excluir hábito?",
              message: `"${current.name}" e todo o histórico dele serão excluídos.`,
              run: () => deleteHabit(current.id),
            }
          }
        >
          <Field label="Hábito">
            <input name="name" required maxLength={80} placeholder="Ex.: beber água" defaultValue={current?.name} className="field" />
          </Field>
          <fieldset>
            <legend className="mb-1 text-sm text-muted">Em quais dias</legend>
            <div className="grid grid-cols-7 gap-1">
              {DAYS.map((d, i) => (
                <label
                  key={d}
                  className="grid h-11 cursor-pointer place-items-center rounded-lg bg-surface-2 text-sm font-medium text-muted has-checked:bg-primary has-checked:text-primary-fg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
                >
                  <input
                    type="checkbox"
                    name="weekday"
                    value={i}
                    defaultChecked={current ? current.weekdays.includes(String(i)) : true}
                    className="sr-only"
                  />
                  {d}
                </label>
              ))}
            </div>
          </fieldset>
        </FormSheet>
      )}
    </>
  );
}
