import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const accountKind = pgEnum("account_kind", ["debito", "credito"]);
export const txKind = pgEnum("tx_kind", ["despesa", "receita"]);

export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  kind: accountKind("kind").notNull(),
  pluggyAccountId: text("pluggy_account_id").unique(),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    kind: txKind("kind").notNull(),
    // Sempre positivo; o sinal vem de `kind`.
    amountCents: integer("amount_cents").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    // manual | pluggy | import
    source: text("source").notNull().default("manual"),
    // Id da Pluggy ou chave de importação; evita duplicatas.
    externalId: text("external_id").unique(),
    // Recebedor/pagador ("doc:<cpf/cnpj>" ou "desc:<nome>"), usado pelas regras.
    counterparty: text("counterparty"),
    counterpartyLabel: text("counterparty_label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("transactions_date_idx").on(t.date), index("transactions_counterparty_idx").on(t.counterparty)],
);

/** "Todo gasto com este recebedor é desta categoria." */
export const categoryRules = pgTable(
  "category_rules",
  {
    id: serial("id").primaryKey(),
    counterparty: text("counterparty").notNull(),
    label: text("label").notNull(),
    kind: txKind("kind").notNull(),
    category: text("category").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("category_rules_counterparty_kind").on(t.counterparty, t.kind)],
);

export const budgets = pgTable("budgets", {
  category: text("category").primaryKey(),
  limitCents: integer("limit_cents").notNull(),
});

export const pluggyItems = pgTable("pluggy_items", {
  id: text("id").primaryKey(),
  connectorName: text("connector_name"),
  status: text("status"),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Account = typeof accounts.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type PluggyItem = typeof pluggyItems.$inferSelect;
export type CategoryRule = typeof categoryRules.$inferSelect;
