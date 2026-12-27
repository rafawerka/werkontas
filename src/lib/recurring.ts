import "server-only";
import { cache } from "react";
import { and, asc, eq, gte, inArray, isNull, lt, lte } from "drizzle-orm";
import { counterpartyFromDescription } from "./counterparty";
import { currentMonth, monthRange, shiftMonth, todayISO } from "./dates";
import { getDb, schema } from "./db";
import type { Recurring } from "./db/schema";
import { dateInMonth } from "./schedule";

const { accounts, recurring, recurringMonths, transactions } = schema;

/** Quantos meses atrás o lançamento automático ainda recupera. */
const CATCH_UP_MONTHS = 11;

/**
 * Marca a conta fixa como paga no mês. Se o banco já trouxe um lançamento
 * igual, usa esse; senão cria um. Pode ser chamada mais de uma vez.
 */
export async function payRecurring(rec: Recurring, month: string, date: string): Promise<void> {
  const db = await getDb();
  const { start, end } = monthRange(month);
  const [fromBank] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .leftJoin(recurringMonths, eq(recurringMonths.transactionId, transactions.id))
    .where(
      and(
        eq(transactions.kind, rec.kind),
        eq(transactions.accountId, rec.accountId),
        eq(transactions.amountCents, rec.amountCents),
        inArray(transactions.source, ["pluggy", "import"]),
        gte(transactions.date, start),
        lt(transactions.date, end),
        isNull(recurringMonths.id),
      ),
    )
    .limit(1);

  let transactionId = fromBank?.id;
  if (!transactionId) {
    const party = counterpartyFromDescription(rec.description);
    const externalId = `fixa:${rec.id}:${month}`;
    await db
      .insert(transactions)
      .values({
        kind: rec.kind,
        amountCents: rec.amountCents,
        description: rec.description,
        category: rec.category,
        accountId: rec.accountId,
        date,
        source: "fixa",
        externalId,
        counterparty: party.key,
        counterpartyLabel: party.label,
      })
      .onConflictDoNothing({ target: transactions.externalId });
    const [own] = await db.select({ id: transactions.id }).from(transactions).where(eq(transactions.externalId, externalId));
    transactionId = own?.id;
  }
  await db
    .insert(recurringMonths)
    .values({ recurringId: rec.id, month, paid: true, transactionId })
    .onConflictDoUpdate({
      target: [recurringMonths.recurringId, recurringMonths.month],
      set: { paid: true, transactionId },
    });
}

/** Desmarca o pagamento e apaga o lançamento, se foi o app que criou. */
export async function unpayRecurring(recurringId: number, month: string): Promise<void> {
  const db = await getDb();
  await db
    .insert(recurringMonths)
    .values({ recurringId, month, paid: false })
    .onConflictDoUpdate({
      target: [recurringMonths.recurringId, recurringMonths.month],
      set: { paid: false, transactionId: null },
    });
  await db.delete(transactions).where(eq(transactions.externalId, `fixa:${recurringId}:${month}`));
}

/** Lança as contas fixas automáticas que já venceram. Uma vez por requisição. */
export const postDueRecurring = cache(async (): Promise<void> => {
  const db = await getDb();
  const month = currentMonth();
  const today = todayISO();
  const oldest = shiftMonth(month, -CATCH_UP_MONTHS);
  const recs = await db
    .select()
    .from(recurring)
    .where(and(eq(recurring.autoPost, true), lte(recurring.startMonth, month)));
  if (recs.length === 0) return;
  const rows = await db
    .select({ id: recurringMonths.recurringId, month: recurringMonths.month })
    .from(recurringMonths)
    .where(gte(recurringMonths.month, oldest));
  const handled = new Set(rows.map((r) => `${r.id}|${r.month}`));

  for (const rec of recs) {
    for (let m = rec.startMonth > oldest ? rec.startMonth : oldest; m <= month; m = shiftMonth(m, 1)) {
      const due = dateInMonth(m, rec.day);
      if (due <= today && !handled.has(`${rec.id}|${m}`)) await payRecurring(rec, m, due);
    }
  }
});

/** Contas fixas do mês, com vencimento e situação. */
export async function getBills(month: string) {
  await postDueRecurring();
  const db = await getDb();
  const rows = await db
    .select({ rec: recurring, accountName: accounts.name, paid: recurringMonths.paid, paidCents: transactions.amountCents })
    .from(recurring)
    .innerJoin(accounts, eq(accounts.id, recurring.accountId))
    .leftJoin(recurringMonths, and(eq(recurringMonths.recurringId, recurring.id), eq(recurringMonths.month, month)))
    .leftJoin(transactions, eq(transactions.id, recurringMonths.transactionId))
    .where(lte(recurring.startMonth, month))
    .orderBy(asc(recurring.day), asc(recurring.id));
  return rows.map(({ rec, accountName, paid, paidCents }) => ({
    ...rec,
    accountName,
    paid: paid ?? false,
    // Depois de paga, vale o valor do lançamento (a conta de luz muda todo mês).
    amountCents: paid && paidCents ? paidCents : rec.amountCents,
    baseCents: rec.amountCents,
    dueDate: dateInMonth(month, rec.day),
  }));
}

export type Bill = Awaited<ReturnType<typeof getBills>>[number];
