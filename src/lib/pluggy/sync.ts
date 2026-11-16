import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { normalizeText } from "../categorize";
import { getDb, schema } from "../db";
import { shiftMonth, todayISO } from "../dates";
import { getItem, listAccounts, listTransactions, type PluggyAccount } from "./client";
import { mapPluggyTransaction } from "./map";
import { applyRule, loadRules } from "../rules";

const { accounts, transactions, pluggyItems } = schema;

export interface SyncResult {
  inserted: number;
  errors: string[];
}

/**
 * Liga uma conta da Pluggy a uma conta local livre do mesmo tipo, preferindo
 * a de nome parecido (ex.: "Nubank (crédito)" para o cartão do Nubank).
 * Sem conta livre, cria uma nova.
 */
async function resolveLocalAccount(acc: PluggyAccount, connectorName: string): Promise<number> {
  const db = await getDb();
  const [linked] = await db.select().from(accounts).where(eq(accounts.pluggyAccountId, acc.id));
  if (linked) return linked.id;

  const kind = acc.type === "CREDIT" ? "credito" : "debito";
  const candidates = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.kind, kind), isNull(accounts.pluggyAccountId)))
    .orderBy(asc(accounts.position), asc(accounts.id));
  const bankText = normalizeText(`${acc.name} ${acc.marketingName ?? ""} ${connectorName}`);
  const free = candidates.find((c) => bankText.includes(bankWord(c.name))) ?? candidates[0];
  if (free) {
    await db.update(accounts).set({ pluggyAccountId: acc.id }).where(eq(accounts.id, free.id));
    return free.id;
  }
  const [created] = await db
    .insert(accounts)
    .values({ name: acc.marketingName || acc.name, kind, pluggyAccountId: acc.id, position: 99 })
    .returning({ id: accounts.id });
  return created.id;
}

/** Primeira palavra significativa do nome: "Mercado Pago (débito)" -> "mercado pago". */
function bankWord(name: string): string {
  const words = normalizeText(name.replace(/\(.*?\)/g, "")).split(" ").filter(Boolean);
  return words.slice(0, words[0] === "mercado" ? 2 : 1).join(" ") || "\u0000";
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
    for (const acc of await listAccounts(itemId)) {
      if (acc.type !== "BANK" && acc.type !== "CREDIT") continue;
      const accountId = await resolveLocalAccount(acc, item.connector?.name ?? "");
      const rows = (await listTransactions(acc.id, from, to))
        .map((tx) => mapPluggyTransaction(tx, acc.type))
        .filter((r) => r !== null)
        .map((r) => ({
          ...r,
          // Regra do usuário para este recebedor tem prioridade.
          category: applyRule(rules, r.kind, r.counterparty, r.category),
          accountId,
          source: "pluggy",
        }));

      for (let i = 0; i < rows.length; i += 200) {
        const res = await db
          .insert(transactions)
          .values(rows.slice(i, i + 200))
          // Já existe: mantém a versão do banco (preserva edições do usuário).
          .onConflictDoNothing({ target: transactions.externalId })
          .returning({ id: transactions.id });
        inserted += res.length;
      }
    }

    await db
      .update(pluggyItems)
      .set({ status: item.status, connectorName: item.connector?.name, lastSyncAt: new Date(), lastError: null })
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
