"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { ActionState } from "./actions";
import { getCategories, isKnownCategory } from "@/lib/category-store";
import { normalizeText } from "@/lib/categorize";
import { currentMonth, isValidISODate, shiftMonth, todayISO } from "@/lib/dates";
import { getDb, schema } from "@/lib/db";
import { parseAmount } from "@/lib/money";
import { payRecurring, unpayRecurring } from "@/lib/recurring";
import { dateInMonth } from "@/lib/schedule";
import { requireSession } from "@/lib/session";

const { accounts, budgets, categoryRules, customCategories, goals, recurring, transactions } = schema;

const MAX_CENTS = 20_000_000_00;
const idField = z.coerce.number().int().positive();
const amountField = z.string().transform((v, ctx) => {
  const cents = parseAmount(v);
  if (cents === null || cents <= 0 || cents > MAX_CENTS) {
    ctx.addIssue({ code: "custom", message: "Informe um valor válido, maior que zero." });
    return z.NEVER;
  }
  return cents;
});

function refresh(): ActionState {
  revalidatePath("/", "layout");
  return { ok: true };
}
const fail = (message: string): ActionState => ({ ok: false, message });

// ---------- Contas fixas ----------

const recurringSchema = z.object({
  id: idField.optional(),
  kind: z.enum(["despesa", "receita"]),
  amount: amountField,
  description: z.string().trim().min(1, "Informe um nome.").max(200),
  category: z.string(),
  accountId: idField,
  day: z.coerce.number().int("Dia inválido.").min(1, "Dia inválido.").max(31, "Dia inválido."),
  start: z.enum(["atual", "proximo"]).default("atual"),
});

export async function saveRecurring(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const raw = Object.fromEntries(formData);
  const parsed = recurringSchema.safeParse({ ...raw, id: raw.id || undefined });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { id, amount, start, ...data } = parsed.data;
  if (!(await isKnownCategory(data.kind, data.category))) return fail("Categoria inválida.");
  const db = await getDb();
  const [acc] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, data.accountId));
  if (!acc) return fail("Conta inválida.");

  const values = { ...data, amountCents: amount, autoPost: formData.get("autoPost") === "on" };
  if (id) await db.update(recurring).set(values).where(eq(recurring.id, id));
  else {
    const startMonth = start === "proximo" ? shiftMonth(currentMonth(), 1) : currentMonth();
    await db.insert(recurring).values({ ...values, startMonth });
  }
  return refresh();
}

export async function deleteRecurring(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(recurring).where(eq(recurring.id, idField.parse(id)));
  return refresh();
}

export async function setRecurringPaid(id: number, month: string, paid: boolean): Promise<ActionState> {
  await requireSession();
  const parsed = z
    .object({ id: idField, month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), paid: z.boolean() })
    .safeParse({ id, month, paid });
  if (!parsed.success) return fail("Conta fixa inválida.");
  const db = await getDb();
  const [rec] = await db.select().from(recurring).where(eq(recurring.id, parsed.data.id));
  if (!rec) return fail("Conta fixa não encontrada.");
  if (paid) await payRecurring(rec, month, month === currentMonth() ? todayISO() : dateInMonth(month, rec.day));
  else await unpayRecurring(rec.id, month);
  return refresh();
}

// ---------- Metas ----------

const goalSchema = z.object({
  id: idField.optional(),
  name: z.string().trim().min(1, "Informe um nome.").max(80),
  target: amountField,
  deadline: z.union([z.literal(""), z.string().refine(isValidISODate, "Data inválida.")]).default(""),
});

export async function saveGoal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const raw = Object.fromEntries(formData);
  const parsed = goalSchema.safeParse({ ...raw, id: raw.id || undefined });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { id, name, target, deadline } = parsed.data;
  const values = { name, targetCents: target, deadline: deadline || null };
  const db = await getDb();
  if (id) await db.update(goals).set(values).where(eq(goals.id, id));
  else await db.insert(goals).values(values);
  return refresh();
}

/** Guarda (ou retira) dinheiro da meta. Não mexe no saldo das contas. */
export async function moveGoalMoney(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z
    .object({ id: idField, amount: amountField, direction: z.enum(["guardar", "retirar"]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { id, amount, direction } = parsed.data;
  const db = await getDb();
  const delta = direction === "guardar" ? amount : -amount;
  const updated = await db
    .update(goals)
    .set({ savedCents: sql`${goals.savedCents} + ${delta}::int` })
    .where(and(eq(goals.id, id), sql`${goals.savedCents} + ${delta}::int between 0 and ${MAX_CENTS}::int`))
    .returning({ id: goals.id });
  if (updated.length === 0) return fail("Não há tudo isso guardado nesta meta.");
  return refresh();
}

export async function deleteGoal(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.delete(goals).where(eq(goals.id, idField.parse(id)));
  return refresh();
}

// ---------- Categorias próprias ----------

export async function addCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z
    .object({ kind: z.enum(["despesa", "receita"]), name: z.string().trim().min(1, "Informe um nome.").max(30) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { kind, name } = parsed.data;
  const existing = (await getCategories())[kind].map(normalizeText);
  if (existing.includes(normalizeText(name))) return fail("Essa categoria já existe.");
  const db = await getDb();
  await db.insert(customCategories).values({ kind, name }).onConflictDoNothing();
  return refresh();
}

/** Exclui a categoria; o que estava nela passa para "Outros". */
export async function deleteCategory(id: number): Promise<ActionState> {
  await requireSession();
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [cat] = await tx.delete(customCategories).where(eq(customCategories.id, idField.parse(id))).returning();
    if (!cat) return;
    for (const table of [transactions, recurring]) {
      await tx
        .update(table)
        .set({ category: "Outros" })
        .where(and(eq(table.kind, cat.kind), eq(table.category, cat.name)));
    }
    await tx.delete(categoryRules).where(and(eq(categoryRules.kind, cat.kind), eq(categoryRules.category, cat.name)));
    if (cat.kind === "despesa") await tx.delete(budgets).where(eq(budgets.category, cat.name));
  });
  return refresh();
}
