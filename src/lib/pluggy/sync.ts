import "server-only";
import { and, asc, eq, gte, inArray, isNull, lte, notInArray, sql } from "drizzle-orm";
import { isBillPayment } from "../categorize";
import { getDb, schema } from "../db";
import { shiftMonth, todayISO, toLocalDate } from "../dates";
import { addDays } from "../schedule";
import { bankOf, type Bank } from "./banks";
import { getItem, listAccounts, listCardBills, listInvestments, listTransactions, type PluggyAccount } from "./client";
import { matchExisting } from "./match";
import { mapPluggyTransaction, type PluggyTransaction } from "./map";
import { applyRule, loadRules } from "../rules";

const { accounts, cardBills, cardPayments, pluggyItems, savings, transactions } = schema;

export interface SyncResult {
  inserted: number;
  errors: string[];
}

const cents = (value: number) => Math.round(value * 100);
/** Vencimentos são datas puras com hora zerada; converter o fuso voltaria um dia. */
const plainDate = (value: string) => value.slice(0, 10);

/**
 * Liga uma conta da Pluggy a uma conta local livre do mesmo tipo e do mesmo
 * banco. Uma conta local de outro banco nunca é usada: a conta do Nubank não
 * pode virar a do Mercado Pago. Sem conta livre, cria uma nova.
 */
async function resolveLocalAccount(acc: PluggyAccount, bank: Bank | null): Promise<number> {
  const db = await getDb();
  const [linked] = await db.select().from(accounts).where(eq(accounts.pluggyAccountId, acc.id));
  if (linked) return linked.id;

  const kind = acc.type === "CREDIT" ? "credito" : "debito";
  const candidates = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.kind, kind), isNull(accounts.pluggyAccountId)))
    .orderBy(asc(accounts.position), asc(accounts.id));
  const free =
    candidates.find((c) => bank && bankOf(c.name) === bank) ?? candidates.find((c) => !bank || !bankOf(c.name));
  if (free) {
    await db.update(accounts).set({ pluggyAccountId: acc.id }).where(eq(accounts.id, free.id));
    return free.id;
  }
  const name = bank ? `${bank} (${kind === "credito" ? "crédito" : "débito"})` : acc.marketingName || acc.name;
  const [created] = await db
    .insert(accounts)
    .values({ name, kind, pluggyAccountId: acc.id, position: 99 })
    .returning({ id: accounts.id });
  return created.id;
}

/** Grava os lançamentos novos. Os que já foram anotados à mão são ligados ao banco, não duplicados. */
async function saveTransactions(rows: (typeof transactions.$inferInsert & { externalId: string })[]): Promise<number> {
  if (rows.length === 0) return 0;
  const db = await getDb();
  const accountId = rows[0].accountId;
  const known = new Set<string | null>();
  for (let i = 0; i < rows.length; i += 500) {
    const ids = rows.slice(i, i + 500).map((r) => r.externalId);
    const found = await db.select({ id: transactions.externalId }).from(transactions).where(inArray(transactions.externalId, ids));
    found.forEach((f) => known.add(f.id));
  }
  const fresh = rows.filter((r) => !known.has(r.externalId));
  if (fresh.length === 0) return 0;

  const dates = fresh.map((r) => r.date).sort();
  const typed = await db
    .select({ id: transactions.id, kind: transactions.kind, amountCents: transactions.amountCents, date: transactions.date })
    .from(transactions)
    .where(
      and(
        eq(transactions.accountId, accountId),
        inArray(transactions.source, ["manual", "fixa"]),
        gte(transactions.date, addDays(dates[0], -3)),
        lte(transactions.date, addDays(dates[dates.length - 1], 3)),
      ),
    );
  const matches = matchExisting(fresh, typed);
  for (const [externalId, id] of matches) {
    await db.update(transactions).set({ externalId, source: "pluggy" }).where(eq(transactions.id, id));
  }

  let inserted = 0;
  const toInsert = fresh.filter((r) => !matches.has(r.externalId));
  for (let i = 0; i < toInsert.length; i += 200) {
    const res = await db
      .insert(transactions)
      .values(toInsert.slice(i, i + 200))
      // Já existe: mantém a versão do banco de dados (preserva edições do usuário).
      .onConflictDoNothing({ target: transactions.externalId })
      .returning({ id: transactions.id });
    inserted += res.length;
  }
  return inserted;
}

/** Saldo, limite, faturas fechadas, vencimento e pagamentos do cartão. */
async function saveAccountDetails(acc: PluggyAccount, accountId: number, txs: PluggyTransaction[]): Promise<void> {
  const db = await getDb();
  const credit = acc.creditData;
  await db
    .update(accounts)
    .set({
      balanceCents: acc.balance == null ? null : cents(acc.balance),
      limitCents: credit?.creditLimit == null ? null : cents(credit.creditLimit),
      availableCents: credit?.availableCreditLimit == null ? null : cents(credit.availableCreditLimit),
      syncedAt: new Date(),
    })
    .where(eq(accounts.id, accountId));
  if (acc.type !== "CREDIT") return;

  const payments = txs
    .filter((tx) => tx.amount < 0 && isBillPayment(tx.description, tx.category))
    .map((tx) => ({
      externalId: `pluggy:${tx.id}`,
      accountId,
      date: toLocalDate(tx.date),
      amountCents: cents(-tx.amount),
    }));
  if (payments.length) await db.insert(cardPayments).values(payments).onConflictDoNothing();

  // Nem todo banco manda faturas; sem elas o app calcula pelos lançamentos.
  const bills = (await listCardBills(acc.id).catch(() => [])).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  for (const bill of bills) {
    const dueDate = plainDate(bill.dueDate);
    const values = {
      dueDate,
      totalCents: cents(bill.totalAmount),
      minimumCents: bill.minimumPaymentAmount == null ? null : cents(bill.minimumPaymentAmount),
      bankPaidCents: cents((bill.payments ?? []).reduce((sum, p) => sum + p.amount, 0)),
    };
    await db
      .insert(cardBills)
      .values({ accountId, dueMonth: dueDate.slice(0, 7), ...values })
      .onConflictDoUpdate({ target: [cardBills.accountId, cardBills.dueMonth], set: values });
  }

  // Sugere os dias da fatura só enquanto a pessoa não definiu os dela.
  const last = bills.at(-1);
  const due = last?.dueDate ?? credit?.balanceDueDate;
  if (!due) return;
  const closing = last?.billClosingDate ?? credit?.balanceCloseDate;
  const closingDate = closing ? plainDate(closing) : addDays(plainDate(due), -7);
  await db
    .update(accounts)
    .set({
      dueDay: sql`coalesce(${accounts.dueDay}, ${Number(due.slice(8, 10))}::int)`,
      closingDay: sql`coalesce(${accounts.closingDay}, ${Number(closingDate.slice(8))}::int)`,
    })
    .where(eq(accounts.id, accountId));
}

/** Cofrinhos (reservas da conta) e investimentos, com o valor de agora. */
async function saveSavings(itemId: string, accs: PluggyAccount[], bank: Bank | null): Promise<void> {
  const db = await getDb();
  const pots = accs.flatMap((acc) =>
    (acc.bankData?.reservedBalances ?? []).map((r, i) => ({
      id: `reserva:${acc.id}:${r.identification || r.name || i}`,
      itemId,
      kind: "cofrinho",
      name: r.name?.trim() || "Cofrinho",
      bank,
      balanceCents: cents(
        (r.availableAmounts ?? []).filter((a) => (a.currencyCode ?? "BRL") === "BRL").reduce((sum, a) => sum + a.amount, 0),
      ),
    })),
  );
  const investments = await listInvestments(itemId).catch(() => null);
  const rows = [
    ...pots,
    ...(investments ?? [])
      .filter((inv) => inv.status !== "TOTAL_WITHDRAWAL" && (inv.currencyCode ?? "BRL") === "BRL")
      .map((inv) => ({
        id: `investimento:${inv.id}`,
        itemId,
        kind: "investimento",
        name: inv.name,
        bank,
        balanceCents: cents(inv.balance),
      })),
  ].filter((r) => r.balanceCents > 0);

  await db.transaction(async (tx) => {
    // Se a consulta de investimentos falhou, mantém os últimos valores dela.
    const replaced = investments ? ["cofrinho", "investimento"] : ["cofrinho"];
    await tx.delete(savings).where(
      and(
        eq(savings.itemId, itemId),
        inArray(savings.kind, replaced),
        rows.length ? notInArray(savings.id, rows.map((r) => r.id)) : undefined,
      ),
    );
    for (const row of rows) {
      await tx.insert(savings).values(row).onConflictDoUpdate({ target: savings.id, set: row });
    }
  });
}

export async function syncItem(itemId: string): Promise<number> {
  const db = await getDb();
  const [stored] = await db.select().from(pluggyItems).where(eq(pluggyItems.id, itemId));

  try {
    const item = await getItem(itemId);
    // Primeira sincronização: 12 meses. Depois: desde 15 dias antes da última.
    const from = stored?.lastSyncAt
      ? new Date(stored.lastSyncAt.getTime() - 15 * 24 * 3600 * 1000).toISOString().slice(0, 10)
      : `${shiftMonth(todayISO().slice(0, 7), -12)}-01`;
    const to = todayISO();

    let inserted = 0;
    const rules = await loadRules();
    const accs = await listAccounts(itemId);
    // O MeuPluggy não diz o nome do banco; o código dele aparece na conta.
    const bank =
      accs
        .map((acc) => bankOf(`${acc.name} ${acc.marketingName ?? ""}`, acc.bankData?.transferNumber))
        .find((b) => b !== null) ?? bankOf(item.connector?.name ?? "");
    for (const acc of accs) {
      if (acc.type !== "BANK" && acc.type !== "CREDIT") continue;
      const accountId = await resolveLocalAccount(acc, bank);
      const txs = await listTransactions(acc.id, from, to);
      const rows = txs
        .map((tx) => mapPluggyTransaction(tx, acc.type))
        .filter((r) => r !== null)
        .map((r) => ({
          ...r,
          // Regra do usuário para este recebedor tem prioridade.
          category: applyRule(rules, r.kind, r.counterparty, r.category),
          accountId,
          source: "pluggy",
        }));
      inserted += await saveTransactions(rows);
      await saveAccountDetails(acc, accountId, txs);
    }
    await saveSavings(itemId, accs, bank);

    await db
      .update(pluggyItems)
      .set({ status: item.status, connectorName: bank ?? item.connector?.name, lastSyncAt: new Date(), lastError: null })
      .where(eq(pluggyItems.id, itemId));
    return inserted;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.update(pluggyItems).set({ lastError: message.slice(0, 500) }).where(eq(pluggyItems.id, itemId));
    throw err;
  }
}

export async function syncAllItems(): Promise<SyncResult> {
  const db = await getDb();
  const items = await db.select().from(pluggyItems);
  const result: SyncResult = { inserted: 0, errors: [] };
  for (const item of items) {
    try {
      result.inserted += await syncItem(item.id);
    } catch (err) {
      result.errors.push(`${item.connectorName ?? item.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return result;
}
