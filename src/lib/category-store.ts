import "server-only";
import { cache } from "react";
import { asc } from "drizzle-orm";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type CategoryLists, type TxKind } from "./categories";
import { getDb, schema } from "./db";

export const listCustomCategories = cache(async () => {
  const db = await getDb();
  return db.select().from(schema.customCategories).orderBy(asc(schema.customCategories.name));
});

/** Categorias prontas + as criadas no app, com "Outros" sempre por último. */
export async function getCategories(): Promise<CategoryLists> {
  const custom = await listCustomCategories();
  const build = (kind: TxKind, base: readonly string[]) => [
    ...base.filter((c) => c !== "Outros"),
    ...custom.filter((c) => c.kind === kind).map((c) => c.name),
    "Outros",
  ];
  return { despesa: build("despesa", EXPENSE_CATEGORIES), receita: build("receita", INCOME_CATEGORIES) };
}

export async function isKnownCategory(kind: TxKind, category: string): Promise<boolean> {
  return (await getCategories())[kind].includes(category);
}
