import { MonthNav } from "@/components/MonthNav";
import { TransactionsView } from "@/components/TransactionsView";
import { parseMonth } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getAccounts, getMonthTransactions } from "@/lib/queries";

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = parseMonth((await searchParams).mes);
  const [transactions, accounts] = await Promise.all([getMonthTransactions(month), getAccounts()]);

  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.kind === "receita") income += t.amountCents;
    else expense += t.amountCents;
  }

  return (
    <div className="space-y-4">
      <MonthNav month={month} basePath="/lancamentos" />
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
      <TransactionsView
        transactions={transactions}
        accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
      />
    </div>
  );
}
