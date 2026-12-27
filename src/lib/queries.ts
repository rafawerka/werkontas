import "server-only";
import { and, asc, desc, eq, gte, isNotNull, lt, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "./db";
import { monthRange, shiftMonth } from "./dates";
import { normalizeText } from "./categorize";
import { getCategories } from "./category-store";
import { postDueRecurring } from "./recurring";
import { backfillCounterparties, listRules } from "./rules";

const { accounts, transactions, budgets, pluggyItems } = schema;

export async function getAccounts() {
  const db = await getDb();
  const list = await db.select().from(accounts).orderBy(asc(accounts.position), asc(accounts.id));
  if (list.length > 0) return list;
  // Primeiro acesso: cria as duas contas padrão.
  return db
    .insert(accounts)
    .values([
      { name: "Mercado Pago (débito)", kind: "debito", position: 0 },
      { name: "Nubank (crédito)", kind: "credito", position: 1 },
    ])
    .returning();
}

export type AccountOption = { id: number; name: string; kind: "debito" | "credito" };

async function monthTotals(month: string) {
  await postDueRecurring();
  const db = await getDb();
  const { start, end } = monthRange(month);
  return db
    .select({
      accountId: transactions.accountId,
      kind: transactions.kind,
      category: transactions.category,
      total: sql<number>`coalesce(sum(${transactions.amountCents}), 0)`.mapWith(Number),
    })
    .from(transactions)
    .where(and(gte(transactions.date, start), lt(transactions.date, end)))
    .groupBy(transactions.accountId, transactions.kind, transactions.category);
}

export async function getMonthOverview(month: string) {
  const [rows, accs] = await Promise.all([monthTotals(month), getAccounts()]);

  let income = 0;
  let expense = 0;
  const byCategory = new Map<string, number>();
  const byAccount = new Map<number, { income: number; expense: number }>();

  for (const r of rows) {
    const acc = byAccount.get(r.accountId) ?? { income: 0, expense: 0 };
    if (r.kind === "receita") {
      income += r.total;
      acc.income += r.total;
    } else {
      expense += r.total;
      acc.expense += r.total;
      byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + r.total);
    }
    byAccount.set(r.accountId, acc);
  }

  return {
    income,
    expense,
    balance: income - expense,
    accounts: accs.map((a) => {
      const t = byAccount.get(a.id) ?? { income: 0, expense: 0 };
      return {
        id: a.id,
        name: a.name,
        kind: a.kind,
        bankBalance: a.kind === "debito" ? a.balanceCents : null,
        // Débito: entradas - saídas. Crédito: fatura = gastos - estornos.
        value: a.kind === "credito" ? t.expense - t.income : t.income - t.expense,
        income: t.income,
        expense: t.expense,
      };
    }),
    categories: [...byCategory.entries()]
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total),
  };
}

async function selectTransactions(where: SQL | undefined) {
  const db = await getDb();
  return db
    .select({
      id: transactions.id,
      kind: transactions.kind,
      amountCents: transactions.amountCents,
      description: transactions.description,
      category: transactions.category,
      accountId: transactions.accountId,
      accountName: accounts.name,
      date: transactions.date,
      source: transactions.source,
      counterparty: transactions.counterparty,
      counterpartyLabel: transactions.counterpartyLabel,
      installmentGroup: transactions.installmentGroup,
      installmentNumber: transactions.installmentNumber,
      installmentTotal: transactions.installmentTotal,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(where)
    .orderBy(desc(transactions.date), desc(transactions.id));
}

export async function getMonthTransactions(month: string) {
  await postDueRecurring();
  const { start, end } = monthRange(month);
  return selectTransactions(and(gte(transactions.date, start), lt(transactions.date, end)));
}

/** Busca em todos os meses. O texto ignora acentos e maiúsculas. */
export async function searchTransactions(filter: { text: string; category: string; accountId: number | null }) {
  await postDueRecurring();
  const rows = await selectTransactions(
    and(
      filter.category ? eq(transactions.category, filter.category) : undefined,
      filter.accountId ? eq(transactions.accountId, filter.accountId) : undefined,
    ),
  );
  const text = normalizeText(filter.text);
  if (!text) return rows;
  return rows.filter((r) => normalizeText(`${r.description} ${r.counterpartyLabel ?? ""}`).includes(text));
}

/** Receitas, despesas e gastos por categoria de cada mês, do mais antigo ao mais novo. */
export async function getMonthlyHistory(lastMonth: string, count: number) {
  await postDueRecurring();
  const db = await getDb();
  const first = shiftMonth(lastMonth, 1 - count);
  const monthExpr = sql<string>`to_char(${transactions.date}, 'YYYY-MM')`;
  const rows = await db
    .select({
      month: monthExpr,
      kind: transactions.kind,
      category: transactions.category,
      total: sql<number>`sum(${transactions.amountCents})`.mapWith(Number),
    })
    .from(transactions)
    .where(and(gte(transactions.date, `${first}-01`), lt(transactions.date, monthRange(lastMonth).end)))
    .groupBy(monthExpr, transactions.kind, transactions.category);
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(first, i);
    const own = rows.filter((r) => r.month === month);
    const sum = (kind: "despesa" | "receita") => own.filter((r) => r.kind === kind).reduce((n, r) => n + r.total, 0);
    return {
      month,
      income: sum("receita"),
      expense: sum("despesa"),
      categories: Object.fromEntries(own.filter((r) => r.kind === "despesa").map((r) => [r.category, r.total])) as Record<
        string,
        number
      >,
    };
  });
}
export type MonthHistory = Awaited<ReturnType<typeof getMonthlyHistory>>[number];

/** Quanto das próximas faturas já está comprometido com parcelas. */
export async function getUpcomingInstallments(fromMonth: string) {
  const db = await getDb();
  const monthExpr = sql<string>`to_char(${transactions.date}, 'YYYY-MM')`;
  return db
    .select({ month: monthExpr, total: sql<number>`sum(${transactions.amountCents})`.mapWith(Number) })
    .from(transactions)
    .where(and(isNotNull(transactions.installmentGroup), gte(transactions.date, `${fromMonth}-01`)))
    .groupBy(monthExpr)
    .orderBy(monthExpr);
}

export type TransactionRow = Awaited<ReturnType<typeof selectTransactions>>[number];

export async function getBudgetOverview(month: string) {
  const db = await getDb();
  const [limits, rows, categories] = await Promise.all([db.select().from(budgets), monthTotals(month), getCategories()]);
  const spent = new Map<string, number>();
  for (const r of rows) {
    if (r.kind === "despesa") spent.set(r.category, (spent.get(r.category) ?? 0) + r.total);
  }
  const limitMap = new Map(limits.map((b) => [b.category, b.limitCents]));
  return categories.despesa.map((category) => ({
    category,
    limitCents: limitMap.get(category) ?? 0,
    spentCents: spent.get(category) ?? 0,
  }));
}

export type CounterpartyGroup = {
  counterparty: string;
  label: string;
  kind: "despesa" | "receita";
  count: number;
  totalCents: number;
  categories: string[];
  ruleCategory: string | null;
  lastDescription: string;
};

/** Lançamentos do mês agrupados por recebedor (despesas) ou pagador (receitas). */
export async function getCounterpartyGroups(month: string, kind: "despesa" | "receita") {
  await backfillCounterparties();
  const db = await getDb();
  const { start, end } = monthRange(month);
  const [rows, rules] = await Promise.all([
    db
      .select({
        counterparty: transactions.counterparty,
        label: transactions.counterpartyLabel,
        description: transactions.description,
        category: transactions.category,
        amountCents: transactions.amountCents,
      })
      .from(transactions)
      .where(and(gte(transactions.date, start), lt(transactions.date, end), eq(transactions.kind, kind)))
      .orderBy(desc(transactions.date), desc(transactions.id)),
    listRules(),
  ]);
  const ruleMap = new Map(rules.filter((r) => r.kind === kind).map((r) => [r.counterparty, r.category]));

  const groups = new Map<string, CounterpartyGroup>();
  for (const r of rows) {
    const key = r.counterparty ?? r.description;
    const g = groups.get(key) ?? {
      counterparty: key,
      label: r.label ?? r.description,
      kind,
      count: 0,
      totalCents: 0,
      categories: [],
      ruleCategory: ruleMap.get(key) ?? null,
      lastDescription: r.description,
    };
    g.count++;
    g.totalCents += r.amountCents;
    if (!g.categories.includes(r.category)) g.categories.push(r.category);
    groups.set(key, g);
  }
  // Primeiro o que ainda está em "Outros", depois os maiores valores.
  return [...groups.values()].sort((a, b) => {
    const ao = a.categories.includes("Outros") ? 0 : 1;
    const bo = b.categories.includes("Outros") ? 0 : 1;
    return ao - bo || b.totalCents - a.totalCents;
  });
}

export { listRules };

export async function getPluggyItems() {
  const db = await getDb();
  return db.select().from(pluggyItems).orderBy(asc(pluggyItems.createdAt));
}
