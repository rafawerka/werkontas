export const EXPENSE_CATEGORIES = [
  "Alimentação",
  "Mercado",
  "Transporte",
  "Moradia",
  "Saúde",
  "Lazer",
  "Compras",
  "Assinaturas",
  "Cigarro",
  "Outros",
] as const;

export const INCOME_CATEGORIES = ["Bolsa", "Salário", "Renda extra", "Outros"] as const;

export type TxKind = "despesa" | "receita";

export function categoriesFor(kind: TxKind): readonly string[] {
  return kind === "receita" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

export function isValidCategory(kind: TxKind, category: string): boolean {
  return categoriesFor(kind).includes(category);
}
