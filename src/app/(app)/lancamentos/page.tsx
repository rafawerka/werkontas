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
      <div className="flex justify-between px-1 text-sm">
        <span>
          <span className="text-muted">Receitas </span>
          <span className="tabular font-semibold text-income">{formatBRL(income)}</span>
        </span>
        <span>
          <span className="text-muted">Despesas </span>
          <span className="tabular font-semibold text-expense">{formatBRL(expense)}</span>
        </span>
      </div>
      <TransactionsView
        transactions={transactions}
        accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
      />
    </div>
  );
}
