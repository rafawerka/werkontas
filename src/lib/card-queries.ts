import "server-only";
import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { cardStatus, dailyNotice, type DailyNotice } from "./card";
import { currentMonth, shiftMonth, todayISO } from "./dates";
import { getDb, schema } from "./db";
import { getAccounts } from "./queries";
import { getBills } from "./recurring";
import { addDays } from "./schedule";

const { cardBills, cardPayments, savings, transactions } = schema;

/** Cartões de crédito com a situação da fatura (null enquanto faltam os dias). */
export async function getCards() {
  const today = todayISO();
  const cards = (await getAccounts()).filter((a) => a.kind === "credito");
  if (cards.length === 0) return [];
  const ids = cards.map((c) => c.id);
  const since = addDays(today, -130);
  const db = await getDb();
  const [txs, payments, known] = await Promise.all([
    db
      .select({
        id: transactions.id,
        accountId: transactions.accountId,
        kind: transactions.kind,
        amountCents: transactions.amountCents,
        date: transactions.date,
        description: transactions.description,
        category: transactions.category,
        installmentNumber: transactions.installmentNumber,
        installmentTotal: transactions.installmentTotal,
      })
      .from(transactions)
      .where(and(inArray(transactions.accountId, ids), gte(transactions.date, since)))
      .orderBy(desc(transactions.date), desc(transactions.id)),
    db.select().from(cardPayments).where(and(inArray(cardPayments.accountId, ids), gte(cardPayments.date, since))),
    db.select().from(cardBills).where(inArray(cardBills.accountId, ids)),
  ]);

  return cards.map((card) => {
    const own = txs.filter((t) => t.accountId === card.id);
    const { closingDay, dueDay } = card;
    const status =
      closingDay && dueDay
        ? cardStatus({
            closingDay,
            dueDay,
            today,
            charges: own.map((t) => ({ date: t.date, cents: t.kind === "despesa" ? t.amountCents : -t.amountCents })),
            payments: payments.filter((p) => p.accountId === card.id).map((p) => ({ date: p.date, cents: p.amountCents })),
            known: known.filter((k) => k.accountId === card.id),
          })
        : null;
    return {
      id: card.id,
      name: card.name,
      closingDay,
      dueDay,
      limitCents: card.limitCents,
      availableCents: card.availableCents,
      connected: card.pluggyAccountId !== null,
      status,
      items: status ? own.filter((t) => t.date >= status.open.start && t.date < status.open.closeDate) : [],
    };
  });
}
export type CardView = Awaited<ReturnType<typeof getCards>>[number];

export async function getSavings() {
  const db = await getDb();
  return db.select().from(savings).orderBy(asc(savings.kind), desc(savings.balanceCents));
}

/** O aviso de hoje, ou null se não há cartão configurado nem conta para vencer. */
export async function getDailyNotice(): Promise<DailyNotice | null> {
  const today = todayISO();
  const month = currentMonth();
  const [cards, bills, nextBills] = await Promise.all([getCards(), getBills(month), getBills(shiftMonth(month, 1))]);
  return dailyNotice(
    cards.flatMap((c) => (c.status ? [{ name: c.name, status: c.status }] : [])),
    [...bills, ...nextBills].filter((b) => b.kind === "despesa" && !b.paid && b.dueDate <= addDays(today, 1)),
    today,
  );
}
