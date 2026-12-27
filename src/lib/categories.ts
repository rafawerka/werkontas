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

/** Nomes por tipo, incluindo as categorias criadas no app (ver category-store.ts). */
export type CategoryLists = Record<TxKind, string[]>;
