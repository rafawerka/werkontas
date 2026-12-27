import {
  boolean,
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
  // Cartão: dias em que a fatura fecha e vence. O Open Finance não informa o fechamento.
  closingDay: integer("closing_day"),
  dueDay: integer("due_day"),
  // Informados pelo banco na última sincronização.
  balanceCents: integer("balance_cents"),
  limitCents: integer("limit_cents"),
  availableCents: integer("available_cents"),
  syncedAt: timestamp("synced_at", { withTimezone: true }),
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
    // Compra parcelada: mesmo grupo em todas as parcelas.
    installmentGroup: text("installment_group"),
    installmentNumber: integer("installment_number"),
    installmentTotal: integer("installment_total"),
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

/** Fatura de um cartão, identificada pelo mês do vencimento. */
export const cardBills = pgTable(
  "card_bills",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    dueMonth: text("due_month").notNull(),
    // Dados do banco; vazios quando a fatura é calculada pelos lançamentos.
    dueDate: date("due_date", { mode: "string" }),
    totalCents: integer("total_cents"),
    minimumCents: integer("minimum_cents"),
    bankPaidCents: integer("bank_paid_cents"),
    // Marcada como paga à mão.
    paid: boolean("paid").notNull().default(false),
  },
  (t) => [unique("card_bills_account_month").on(t.accountId, t.dueMonth)],
);

/** Pagamentos de fatura vistos no cartão (não entram como receita). */
export const cardPayments = pgTable("card_payments", {
  externalId: text("external_id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  date: date("date", { mode: "string" }).notNull(),
  amountCents: integer("amount_cents").notNull(),
});

/** Dinheiro guardado no banco: cofrinhos, caixinhas e investimentos. */
export const savings = pgTable("savings", {
  id: text("id").primaryKey(),
  itemId: text("item_id")
    .notNull()
    .references(() => pluggyItems.id, { onDelete: "cascade" }),
  // cofrinho | investimento
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  bank: text("bank"),
  balanceCents: integer("balance_cents").notNull(),
});

/** Aparelhos que recebem o aviso diário. */
export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Valores internos do app (chaves das notificações, data do último aviso). */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Categorias criadas no app, além das que já vêm prontas. */
export const customCategories = pgTable(
  "custom_categories",
  {
    id: serial("id").primaryKey(),
    kind: txKind("kind").notNull(),
    name: text("name").notNull(),
  },
  (t) => [unique("custom_categories_kind_name").on(t.kind, t.name)],
);

/** Contas fixas: aluguel, assinaturas, bolsa... */
export const recurring = pgTable("recurring", {
  id: serial("id").primaryKey(),
  kind: txKind("kind").notNull(),
  amountCents: integer("amount_cents").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  // Dia do vencimento (1 a 31); em meses curtos vale o último dia.
  day: integer("day").notNull(),
  startMonth: text("start_month").notNull(),
  // Lança sozinho no dia do vencimento.
  autoPost: boolean("auto_post").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Situação de cada conta fixa em cada mês. Sem linha = ainda não tratada. */
export const recurringMonths = pgTable(
  "recurring_months",
  {
    id: serial("id").primaryKey(),
    recurringId: integer("recurring_id")
      .notNull()
      .references(() => recurring.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    // false = desmarcada à mão; não é lançada de novo sozinha.
    paid: boolean("paid").notNull(),
    transactionId: integer("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
  },
  (t) => [unique("recurring_months_unique").on(t.recurringId, t.month)],
);

export const goals = pgTable("goals", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  targetCents: integer("target_cents").notNull(),
  savedCents: integer("saved_cents").notNull().default(0),
  deadline: date("deadline", { mode: "string" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Organização ----------

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  notes: text("notes"),
  dueDate: date("due_date", { mode: "string" }),
  important: boolean("important").notNull().default(false),
  // diaria | semanal | mensal | anual
  repeat: text("repeat"),
  doneAt: timestamp("done_at", { withTimezone: true }),
  // Tarefa repetida que gerou esta; permite desfazer a conclusão.
  spawnedFrom: integer("spawned_from"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const habits = pgTable("habits", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  // Dias da semana em que vale: "0123456" (0 = domingo).
  weekdays: text("weekdays").notNull().default("0123456"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const habitLogs = pgTable(
  "habit_logs",
  {
    id: serial("id").primaryKey(),
    habitId: integer("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
  },
  (t) => [unique("habit_logs_unique").on(t.habitId, t.date)],
);

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  // "HH:MM"; vazio = dia todo.
  time: text("time"),
  place: text("place"),
  notes: text("notes"),
  repeat: text("repeat"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  pinned: boolean("pinned").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const lists = pgTable("lists", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const listItems = pgTable("list_items", {
  id: serial("id").primaryKey(),
  listId: integer("list_id")
    .notNull()
    .references(() => lists.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  done: boolean("done").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Account = typeof accounts.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type PluggyItem = typeof pluggyItems.$inferSelect;
export type CategoryRule = typeof categoryRules.$inferSelect;
export type CustomCategory = typeof customCategories.$inferSelect;
export type Recurring = typeof recurring.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Habit = typeof habits.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type Note = typeof notes.$inferSelect;
