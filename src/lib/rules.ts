import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import type { TxKind } from "./categories";
import { counterpartyFromDescription } from "./counterparty";
import { getDb, schema } from "./db";

const { transactions, categoryRules } = schema;

export type RuleMap = Map<string, string>;

const ruleKey = (kind: TxKind, counterparty: string) => `${kind}|${counterparty}`;

export async function loadRules(): Promise<RuleMap> {
  const db = await getDb();
  const rules = await db.select().from(categoryRules);
  return new Map(rules.map((r) => [ruleKey(r.kind, r.counterparty), r.category]));
}

/** Categoria da regra do recebedor, se houver; senão a sugerida. */
export function applyRule(rules: RuleMap, kind: TxKind, counterparty: string, suggested: string): string {
  return rules.get(ruleKey(kind, counterparty)) ?? suggested;
}

/** Preenche o recebedor de lançamentos antigos (criados antes desse campo existir). */
export async function backfillCounterparties(): Promise<void> {
  const db = await getDb();
  const rows = await db
    .select({ id: transactions.id, description: transactions.description })
    .from(transactions)
    .where(isNull(transactions.counterparty));
  for (const row of rows) {
    const cp = counterpartyFromDescription(row.description);
    await db
      .update(transactions)
      .set({ counterparty: cp.key, counterpartyLabel: cp.label })
      .where(eq(transactions.id, row.id));
  }
}

/**
 * Muda a categoria de todos os lançamentos do recebedor. Com `remember`,
 * grava a regra para os próximos lançamentos também.
 */
export async function categorizeCounterparty(input: {
  counterparty: string;
  label: string;
  kind: TxKind;
  category: string;
  remember: boolean;
}): Promise<number> {
  const db = await getDb();
  if (input.remember) {
    await db
      .insert(categoryRules)
      .values({ counterparty: input.counterparty, label: input.label, kind: input.kind, category: input.category })
      .onConflictDoUpdate({
        target: [categoryRules.counterparty, categoryRules.kind],
        set: { category: input.category, label: input.label },
      });
  }
  const updated = await db
    .update(transactions)
    .set({ category: input.category })
    .where(and(eq(transactions.counterparty, input.counterparty), eq(transactions.kind, input.kind)))
    .returning({ id: transactions.id });
  return updated.length;
}

export async function deleteRule(id: number): Promise<void> {
  const db = await getDb();
  await db.delete(categoryRules).where(eq(categoryRules.id, id));
}

export async function listRules() {
  const db = await getDb();
  return db.select().from(categoryRules).orderBy(categoryRules.label);
}
