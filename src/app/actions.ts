"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { checkPassword, createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";
import { requireSession } from "@/lib/session";
import { formatBRL, parseAmount } from "@/lib/money";
import { getCategories, isKnownCategory } from "@/lib/category-store";
import { addMonths, splitInstallments } from "@/lib/schedule";
import { isValidISODate, todayISO } from "@/lib/dates";
import { counterpartyFromDescription } from "@/lib/counterparty";
import { parseQuickEntry } from "@/lib/quick-entry";
import { applyRule, categorizeCounterparty, deleteRule, loadRules } from "@/lib/rules";
import { createConnectToken, getItem, getMeuPluggyConnectorId, isPluggyConfigured } from "@/lib/pluggy/client";
import { syncAllItems, syncItem } from "@/lib/pluggy/sync";
import { importKeys, mapImportedRow } from "@/lib/import/map";

const { accounts, transactions, budgets, pluggyItems, recurringMonths } = schema;

export type ActionState = { ok: boolean; message?: string } | null;

function refresh() {
  revalidatePath("/", "layout");
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Erro inesperado.";
}

// ---------- Login ----------

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const password = String(formData.get("password") ?? "");
  if (!(await checkPassword(password))) {
    await new Promise((r) => setTimeout(r, 800));
    return { ok: false, message: "Senha incorreta." };
  }
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- Lançamentos ----------

const amountField = z.string().transform((v, ctx) => {
  const cents = parseAmount(v);
  if (cents === null || cents <= 0) {
    ctx.addIssue({ code: "custom", message: "Informe um valor maior que zero." });
    return z.NEVER;
  }
  if (cents > 100_000_000_00) {
    ctx.addIssue({ code: "custom", message: "Valor muito alto." });
    return z.NEVER;
  }
  return cents;
});

const transactionSchema = z
  .object({
    id: z.coerce.number().int().positive().optional(),
    kind: z.enum(["despesa", "receita"]),
    amount: amountField,
    description: z.string().trim().min(1, "Informe uma descrição.").max(200),
    category: z.string(),
    accountId: z.coerce.number().int().positive(),
    date: z.string().refine(isValidISODate, "Data inválida."),
    installments: z.coerce.number().int().min(1).max(48).default(1),
  });

export async function saveTransaction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const raw = Object.fromEntries(formData);
  const parsed = transactionSchema.safeParse({ ...raw, id: raw.id || undefined });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const { id, amount, installments, ...data } = parsed.data;
  if (!(await isKnownCategory(data.kind, data.category))) return { ok: false, message: "Categoria inválida." };
  const remember = formData.get("remember") === "on";
  const db = await getDb();
  const [acc] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, data.accountId));
  if (!acc) return { ok: false, message: "Conta inválida." };

  const values = { ...data, amountCents: amount };
  let party = counterpartyFromDescription(data.description);
  if (id) {
    const [current] = await db
      .select({ source: transactions.source, counterparty: transactions.counterparty, label: transactions.counterpartyLabel })
      .from(transactions)
      .where(eq(transactions.id, id));
    if (!current) return { ok: false, message: "Lançamento não encontrado." };
    // Lançamentos do banco mantêm o recebedor original; nos manuais ele segue a descrição.
    if (current.source !== "manual" && current.counterparty) {
      party = { key: current.counterparty, label: current.label ?? data.description };
    }
    await db
      .update(transactions)
      .set({ ...values, counterparty: party.key, counterpartyLabel: party.label })
      .where(eq(transactions.id, id));
  } else {
    const count = data.kind === "despesa" ? installments : 1;
    if (amount < count) return { ok: false, message: "Valor muito baixo para tantas parcelas." };
    const group = count > 1 ? crypto.randomUUID() : null;
    await db.insert(transactions).values(
      splitInstallments(amount, count).map((amountCents, i) => ({
        ...data,
        amountCents,
        date: addMonths(data.date, i),
        source: "manual",
        counterparty: party.key,
        counterpartyLabel: party.label,
        installmentGroup: group,
        installmentNumber: group ? i + 1 : null,
        installmentTotal: group ? count : null,
      })),
    );
  }
  if (remember) {
    await categorizeCounterparty({
      counterparty: party.key,
      label: party.label,
      kind: data.kind,
      category: data.category,
      remember: true,
    });
  }
  refresh();
  return { ok: true };
}

export async function quickAdd(text: string): Promise<ActionState> {
  await requireSession();
  const entry = parseQuickEntry(String(text).slice(0, 300));
  if (!entry) return { ok: false, message: 'Não entendi. Tente algo como "gastei 50 com comida".' };

  const db = await getDb();
  const accs = await db.select().from(accounts).orderBy(accounts.position, accounts.id);
  const account = accs.find((a) => a.kind === (entry.account ?? "debito")) ?? accs[0];
  if (!account) return { ok: false, message: "Nenhuma conta cadastrada." };

  const party = counterpartyFromDescription(entry.description);
  // Sem categoria na frase: usa a regra do recebedor, se existir.
  if (entry.category === "Outros") {
    entry.category = applyRule(await loadRules(), entry.kind, party.key, entry.category);
  }
  await db.insert(transactions).values({
    kind: entry.kind,
    amountCents: entry.amountCents,
    description: entry.description,
    category: entry.category,
    accountId: account.id,
    date: todayISO(),
    source: "manual",
    counterparty: party.key,
    counterpartyLabel: party.label,
  });
  refresh();
  return {
    ok: true,
    message: `${entry.kind === "receita" ? "Receita" : "Despesa"} de ${formatBRL(entry.amountCents)} em ${entry.category} (${account.name}).`,
  };
}

// ---------- Categorizar ----------

const categorizeSchema = z
  .object({
    counterparty: z.string().min(1).max(200),
    label: z.string().trim().min(1).max(200),
    kind: z.enum(["despesa", "receita"]),
    category: z.string(),
    remember: z.boolean(),
  });

export async function setCounterpartyCategory(input: z.input<typeof categorizeSchema>): Promise<ActionState> {
  await requireSession();
  const parsed = categorizeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (!(await isKnownCategory(parsed.data.kind, parsed.data.category))) {
    return { ok: false, message: "Categoria inválida." };
  }
  const count = await categorizeCounterparty(parsed.data);
  refresh();
  return {
    ok: true,
    message: `${count} ${count === 1 ? "lançamento movido" : "lançamentos movidos"} para ${parsed.data.category}.`,
  };
}

export async function removeCategoryRule(id: number): Promise<ActionState> {
  await requireSession();
  const parsed = z.number().int().positive().safeParse(id);
  if (!parsed.success) return { ok: false, message: "Regra inválida." };
  await deleteRule(parsed.data);
  refresh();
  return { ok: true };
}

/** Com `allInstallments`, apaga também as outras parcelas da mesma compra. */
export async function deleteTransaction(id: number, allInstallments = false): Promise<ActionState> {
  await requireSession();
  const parsed = z.number().int().positive().safeParse(id);
  if (!parsed.success) return { ok: false, message: "Lançamento inválido." };
  const db = await getDb();
  // Se era uma conta fixa, ela volta a ficar pendente (e não é lançada de novo sozinha).
  await db.update(recurringMonths).set({ paid: false }).where(eq(recurringMonths.transactionId, parsed.data));
  const [deleted] = await db
    .delete(transactions)
    .where(eq(transactions.id, parsed.data))
    .returning({ group: transactions.installmentGroup });
  if (allInstallments === true && deleted?.group) {
    await db.delete(transactions).where(eq(transactions.installmentGroup, deleted.group));
  }
  refresh();
  return { ok: true };
}

// ---------- Orçamento ----------

export async function saveBudget(category: string, amount: string): Promise<ActionState> {
  await requireSession();
  if (!(await getCategories()).despesa.includes(category)) {
    return { ok: false, message: "Categoria inválida." };
  }
  const cents = amount.trim() === "" ? 0 : parseAmount(amount);
  if (cents === null || cents < 0) return { ok: false, message: "Valor inválido." };

  const db = await getDb();
  if (cents === 0) {
    await db.delete(budgets).where(eq(budgets.category, category));
  } else {
    await db
      .insert(budgets)
      .values({ category, limitCents: cents })
      .onConflictDoUpdate({ target: budgets.category, set: { limitCents: cents } });
  }
  refresh();
  return { ok: true };
}

// ---------- Contas ----------

export async function renameAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = z
    .object({ id: z.coerce.number().int().positive(), name: z.string().trim().min(1, "Informe um nome.").max(60) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const db = await getDb();
  await db.update(accounts).set({ name: parsed.data.name }).where(eq(accounts.id, parsed.data.id));
  refresh();
  return { ok: true, message: "Nome salvo." };
}

// ---------- Pluggy ----------

const itemIdSchema = z.string().uuid();

export async function getPluggyConnectToken(
  itemId?: string,
): Promise<{ ok: true; token: string; connectorId: number | null } | { ok: false; message: string }> {
  await requireSession();
  if (!isPluggyConfigured()) return { ok: false, message: "Configure as credenciais da Pluggy no servidor." };
  try {
    const update = itemId ? itemIdSchema.parse(itemId) : undefined;
    const [token, connectorId] = await Promise.all([createConnectToken(update), getMeuPluggyConnectorId()]);
    return { ok: true, token, connectorId };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function registerPluggyItem(itemId: string): Promise<ActionState> {
  await requireSession();
  const parsed = itemIdSchema.safeParse(itemId);
  if (!parsed.success) return { ok: false, message: "Conexão inválida." };
  try {
    // Confirma que o item existe e pertence às nossas credenciais.
    const item = await getItem(parsed.data);
    const db = await getDb();
    await db
      .insert(pluggyItems)
      .values({ id: item.id, connectorName: item.connector?.name, status: item.status })
      .onConflictDoUpdate({ target: pluggyItems.id, set: { status: item.status } });
    const inserted = await syncItem(item.id);
    refresh();
    return { ok: true, message: `Banco conectado. ${inserted} lançamentos importados.` };
  } catch (err) {
    refresh();
    return { ok: false, message: errorMessage(err) };
  }
}

export async function syncNow(): Promise<ActionState> {
  await requireSession();
  if (!isPluggyConfigured()) return { ok: false, message: "Configure as credenciais da Pluggy no servidor." };
  const result = await syncAllItems();
  refresh();
  if (result.errors.length) return { ok: false, message: `Erros: ${result.errors.join(" | ")}` };
  return { ok: true, message: `${result.inserted} novos lançamentos.` };
}

export async function removePluggyItem(itemId: string): Promise<ActionState> {
  await requireSession();
  const parsed = itemIdSchema.safeParse(itemId);
  if (!parsed.success) return { ok: false, message: "Conexão inválida." };
  const db = await getDb();
  await db.delete(pluggyItems).where(eq(pluggyItems.id, parsed.data));
  refresh();
  return { ok: true };
}

// ---------- Importação de arquivo ----------

const importSchema = z.object({
  accountId: z.number().int().positive(),
  positiveIsExpense: z.boolean(),
  rows: z
    .array(
      z.object({
        date: z.string().refine(isValidISODate),
        description: z.string().trim().min(1).max(200),
        amountCents: z.number().int().refine((v) => Math.abs(v) <= 100_000_000_00),
        fitId: z.string().max(200).optional(),
      }),
    )
    .min(1, "Nenhuma linha para importar.")
    .max(5000, "Arquivo muito grande (máximo 5000 linhas)."),
});

export async function importTransactions(input: z.input<typeof importSchema>): Promise<ActionState> {
  await requireSession();
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const { accountId, positiveIsExpense, rows } = parsed.data;

  const db = await getDb();
  const [acc] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId));
  if (!acc) return { ok: false, message: "Conta inválida." };

  const keys = importKeys(accountId, rows);
  const rules = await loadRules();
  const values = rows.flatMap((row, i) => {
    const mapped = mapImportedRow(row, { positiveIsExpense });
    if (!mapped) return [];
    const party = counterpartyFromDescription(mapped.description);
    return [
      {
        ...mapped,
        category: applyRule(rules, mapped.kind, party.key, mapped.category),
        counterparty: party.key,
        counterpartyLabel: party.label,
        accountId,
        source: "import",
        externalId: keys[i],
      },
    ];
  });

  let inserted = 0;
  for (let i = 0; i < values.length; i += 200) {
    const res = await db
      .insert(transactions)
      .values(values.slice(i, i + 200))
      .onConflictDoNothing({ target: transactions.externalId })
      .returning({ id: transactions.id });
    inserted += res.length;
  }
  refresh();
  const ignored = rows.length - inserted;
  return {
    ok: true,
    message: `${inserted} lançamentos importados${ignored ? `, ${ignored} ignorados (repetidos ou pagamento de fatura)` : ""}.`,
  };
}
