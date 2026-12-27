"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import type { ActionState } from "./actions";
import { isValidISODate, todayISO } from "@/lib/dates";
import { getDb, schema } from "@/lib/db";
import { isRepeat, nextOccurrence, REPEATS } from "@/lib/schedule";
import { requireSession } from "@/lib/session";

const { events, habitLogs, habits, listItems, lists, notes, tasks } = schema;

const idField = z.coerce.number().int().positive();
const dateField = z.string().refine(isValidISODate, "Data inválida.");
const optionalDate = z.union([z.literal(""), dateField]).default("");
const optionalText = (max: number) => z.string().trim().max(max).default("");
const repeatField = z.union([z.literal(""), z.enum(REPEATS)]).default("");

function refresh(): ActionState {
  revalidatePath("/", "layout");
  return { ok: true };
}
const fail = (message: string): ActionState => ({ ok: false, message });

function formValues(formData: FormData) {
  const raw = Object.fromEntries(formData);
  return { ...raw, id: raw.id || undefined };
}

// ---------- Tarefas ----------

const taskSchema = z.object({
  id: idField.optional(),
  title: z.string().trim().min(1, "Escreva a tarefa.").max(200),
  notes: optionalText(2000),
  dueDate: optionalDate,
  repeat: repeatField,
});

export async function saveTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = taskSchema.safeParse(formValues(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { id, title, notes: text, dueDate, repeat } = parsed.data;
  const values = {
    title,
    notes: text || null,
    // Para repetir é preciso uma data de partida.
    dueDate: dueDate || (repeat ? todayISO() : null),
    repeat: repeat || null,
    important: formData.get("important") === "on",
  };
  const db = await getDb();
  if (id) await db.update(tasks).set(values).where(eq(tasks.id, id));
  else await db.insert(tasks).values(values);
  return refresh();
}

/** Concluir uma tarefa repetida cria a próxima; desmarcar desfaz isso. */
export async function toggleTask(id: number, done: boolean): Promise<ActionState> {
  await requireSession();
  const taskId = idField.parse(id);
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [task] = await tx
      .update(tasks)
      .set({ doneAt: done ? new Date() : null })
      .where(and(eq(tasks.id, taskId), done ? isNull(tasks.doneAt) : isNotNull(tasks.doneAt)))
      .returning();
    if (!task) return;
    if (!done) {
      await tx.delete(tasks).where(and(eq(tasks.spawnedFrom, taskId), isNull(tasks.doneAt)));
      return;
    }
    if (!isRepeat(task.repeat) || !task.dueDate) return;
    const [child] = await tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.spawnedFrom, taskId));
    if (child) return;
    await tx.insert(tasks).values({
      title: task.title,
      notes: task.notes,
      important: task.important,
      repeat: task.repeat,
      dueDate: nextOccurrence(task.dueDate, task.repeat, todayISO()),
      spawnedFrom: taskId,
    });
  });
  return refresh();
}

export async function deleteTask(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(tasks).where(eq(tasks.id, idField.parse(id)));
  return refresh();
}

// ---------- Hábitos ----------

export async function saveHabit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const weekdays = [...new Set(formData.getAll("weekday").map(String))]
    .filter((d) => /^[0-6]$/.test(d))
    .sort()
    .join("");
  const parsed = z
    .object({ id: idField.optional(), name: z.string().trim().min(1, "Informe um nome.").max(80) })
    .safeParse(formValues(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  if (!weekdays) return fail("Escolha pelo menos um dia da semana.");
  const { id, name } = parsed.data;
  const db = await getDb();
  if (id) await db.update(habits).set({ name, weekdays }).where(eq(habits.id, id));
  else await db.insert(habits).values({ name, weekdays });
  return refresh();
}

export async function toggleHabit(id: number, date: string, done: boolean): Promise<ActionState> {
  await requireSession();
  const parsed = z.object({ habitId: idField, date: dateField }).safeParse({ habitId: id, date });
  if (!parsed.success || date > todayISO()) return fail("Data inválida.");
  const db = await getDb();
  if (done) await db.insert(habitLogs).values(parsed.data).onConflictDoNothing();
  else await db.delete(habitLogs).where(and(eq(habitLogs.habitId, parsed.data.habitId), eq(habitLogs.date, date)));
  return refresh();
}

export async function deleteHabit(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(habits).where(eq(habits.id, idField.parse(id)));
  return refresh();
}

// ---------- Agenda ----------

const eventSchema = z.object({
  id: idField.optional(),
  title: z.string().trim().min(1, "Informe um nome.").max(200),
  date: dateField,
  time: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida.")]).default(""),
  place: optionalText(200),
  notes: optionalText(2000),
  repeat: repeatField,
});

export async function saveEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = eventSchema.safeParse(formValues(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { id, title, date, ...rest } = parsed.data;
  const values = {
    title,
    date,
    time: rest.time || null,
    place: rest.place || null,
    notes: rest.notes || null,
    repeat: rest.repeat || null,
  };
  const db = await getDb();
  if (id) await db.update(events).set(values).where(eq(events.id, id));
  else await db.insert(events).values(values);
  return refresh();
}

export async function deleteEvent(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(events).where(eq(events.id, idField.parse(id)));
  return refresh();
}

// ---------- Notas ----------

export async function saveNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z
    .object({ id: idField.optional(), title: optionalText(200), body: z.string().max(50_000).default("") })
    .safeParse(formValues(formData));
  if (!parsed.success) return fail("A nota ficou grande demais.");
  const { id, title, body } = parsed.data;
  if (!title && !body.trim()) return fail("Escreva alguma coisa antes de salvar.");
  const values = { title, body, pinned: formData.get("pinned") === "on", updatedAt: new Date() };
  const db = await getDb();
  if (id) await db.update(notes).set(values).where(eq(notes.id, id));
  else await db.insert(notes).values(values);
  return refresh();
}

export async function deleteNote(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(notes).where(eq(notes.id, idField.parse(id)));
  return refresh();
}

// ---------- Listas ----------

export async function addList(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const name = z.string().trim().min(1).max(80).safeParse(formData.get("name"));
  if (!name.success) return fail("Informe um nome.");
  const db = await getDb();
  await db.insert(lists).values({ name: name.data });
  return refresh();
}

export async function deleteList(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(lists).where(eq(lists.id, idField.parse(id)));
  return refresh();
}

/** Aceita vários itens de uma vez, separados por vírgula. */
export async function addListItems(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const listId = idField.parse(formData.get("listId"));
  const items = String(formData.get("text") ?? "")
    .split(/,(?!\d)|\n/)
    .map((t) => t.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 50);
  if (items.length === 0) return fail("Escreva o item.");
  const db = await getDb();
  await db.insert(listItems).values(items.map((text) => ({ listId, text })));
  return refresh();
}

export async function toggleListItem(id: number, done: boolean): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.update(listItems).set({ done: done === true }).where(eq(listItems.id, idField.parse(id)));
  return refresh();
}

export async function clearDoneItems(listId: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(listItems).where(and(eq(listItems.listId, idField.parse(listId)), eq(listItems.done, true)));
  return refresh();
}
