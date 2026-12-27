import { MonthNav } from "@/components/MonthNav";
import { TransactionSearch } from "@/components/TransactionSearch";
import { TransactionsView } from "@/components/TransactionsView";
import { getCategories } from "@/lib/category-store";
import { parseMonth } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getAccounts, getMonthTransactions, searchTransactions } from "@/lib/queries";

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<Record<"mes" | "q" | "categoria" | "conta", string | undefined>> }) {
  const params = await searchParams;
  const month = parseMonth(params.mes);
  const text = String(params.q ?? "").trim().slice(0, 100);
  const category = String(params.categoria ?? "");
  const accountId = /^\d{1,9}$/.test(params.conta ?? "") ? Number(params.conta) : null;
  const searching = !!(text || category || accountId);
  const [transactions, accounts, categories] = await Promise.all([
    searching ? searchTransactions({ text, category, accountId }) : getMonthTransactions(month),
    getAccounts(),
    getCategories(),
  ]);
  const options = accounts.map(({ id, name, kind }) => ({ id, name, kind }));

  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.kind === "receita") income += t.amountCents;
    else expense += t.amountCents;
  }

  return (
    <div className="space-y-4">
      {searching ? (
        <h1 className="page-title px-1">
          {transactions.length} {transactions.length === 1 ? "resultado" : "resultados"}
        </h1>
      ) : (
        <MonthNav month={month} basePath="/lancamentos" />
      )}
      <dl className="card grid grid-cols-2 divide-x divide-border">
        <div className="px-4 py-3">
          <dt className="text-xs text-muted">Receitas</dt>
          <dd className="figure font-semibold text-income">{formatBRL(income)}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-xs text-muted">Despesas</dt>
          <dd className="figure font-semibold text-expense">{formatBRL(expense)}</dd>
        </div>
      </dl>
      <TransactionSearch
        key={`${text}|${category}|${accountId}`}
        text={text}
        category={category}
        accountId={accountId}
        categories={[...new Set([...categories.despesa, ...categories.receita])]}
        accounts={options}
        active={searching}
      />
      <TransactionsView
        transactions={transactions}
        accounts={options}
        showYear={searching}
        emptyMessage={searching ? "Nada encontrado. Tente outro nome ou tire um filtro." : undefined}
      />
    </div>
  );
}
