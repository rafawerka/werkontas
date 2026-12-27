import "server-only";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, or } from "drizzle-orm";
import { monthRange, todayISO } from "./dates";
import { getDb, schema } from "./db";
import { getBills } from "./recurring";
import { addDays, habitStreak, occurrencesInRange, weekday } from "./schedule";

const { events, goals, habitLogs, habits, listItems, lists, notes, tasks } = schema;

export async function getOpenTasks() {
  const db = await getDb();
  return db
    .select()
    .from(tasks)
    .where(isNull(tasks.doneAt))
    .orderBy(asc(tasks.dueDate), desc(tasks.important), asc(tasks.id));
}

export async function getDoneTasks() {
  const db = await getDb();
  return db.select().from(tasks).where(isNotNull(tasks.doneAt)).orderBy(desc(tasks.doneAt)).limit(30);
}

export async function getHabits() {
  const db = await getDb();
  const today = todayISO();
  const [list, logs] = await Promise.all([
    db.select().from(habits).orderBy(asc(habits.id)),
    db.select().from(habitLogs).where(lte(habitLogs.date, today)),
  ]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return list.map((h) => {
    const done = new Set(logs.filter((l) => l.habitId === h.id).map((l) => l.date));
    return {
      id: h.id,
      name: h.name,
      weekdays: h.weekdays,
      today: h.weekdays.includes(String(weekday(today))),
      doneToday: done.has(today),
      streak: habitStreak(done, h.weekdays, today),
      total: done.size,
      week: week.map((date) => ({ date, done: done.has(date), active: h.weekdays.includes(String(weekday(date))) })),
    };
  });
}
export type HabitView = Awaited<ReturnType<typeof getHabits>>[number];

/** Eventos entre start (inclusive) e end (exclusive), já com as repetições. */
export async function getEventsBetween(start: string, end: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(events)
    .where(and(lt(events.date, end), or(isNotNull(events.repeat), gte(events.date, start))));
  return rows
    .flatMap((e) => occurrencesInRange(e.date, e.repeat, start, end).map((day) => ({ ...e, day })))
    .sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? "").localeCompare(b.time ?? "") || a.id - b.id);
}
export type EventOnDay = Awaited<ReturnType<typeof getEventsBetween>>[number];

export async function getAgendaMonth(month: string) {
  const { start, end } = monthRange(month);
  const db = await getDb();
  const [evs, due, bills] = await Promise.all([
    getEventsBetween(start, end),
    db
      .select()
      .from(tasks)
      .where(and(isNull(tasks.doneAt), gte(tasks.dueDate, start), lt(tasks.dueDate, end)))
      .orderBy(desc(tasks.important), asc(tasks.id)),
    getBills(month),
  ]);
  return { events: evs, tasks: due, bills };
}

export async function getNotes() {
  const db = await getDb();
  return db.select().from(notes).orderBy(desc(notes.pinned), desc(notes.updatedAt));
}

export async function getLists() {
  const db = await getDb();
  const [all, items] = await Promise.all([
    db.select().from(lists).orderBy(asc(lists.id)),
    db.select().from(listItems).orderBy(asc(listItems.done), asc(listItems.id)),
  ]);
  return all.map((l) => ({ id: l.id, name: l.name, items: items.filter((i) => i.listId === l.id) }));
}
export type ListView = Awaited<ReturnType<typeof getLists>>[number];

export async function getGoals() {
  const db = await getDb();
  return db.select().from(goals).orderBy(asc(goals.deadline), asc(goals.id));
}
