import { MonthNav } from "@/components/MonthNav";
import { NewTransaction } from "@/components/TransactionsView";
import { parseMonth } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getMonthOverview } from "@/lib/queries";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = parseMonth((await searchParams).mes);
  const data = await getMonthOverview(month);
  const maxCategory = data.categories[0]?.total ?? 0;

  return (
    <div className="space-y-5">
      <MonthNav month={month} basePath="/" />

      <section className="card p-5">
        <p className="text-sm text-muted">Saldo do mês</p>
        <p className={`tabular mt-1 text-3xl font-bold ${data.balance < 0 ? "text-expense" : ""}`}>
          {formatBRL(data.balance)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-surface-2 p-3">
            <p className="text-xs text-muted">Receitas</p>
            <p className="tabular font-semibold text-income">{formatBRL(data.income)}</p>
          </div>
          <div className="rounded-xl bg-surface-2 p-3">
            <p className="text-xs text-muted">Despesas</p>
            <p className="tabular font-semibold text-expense">{formatBRL(data.expense)}</p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-semibold text-muted">Contas</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.accounts.map((a) => (
            <li key={a.id} className="card p-4">
              <p className="truncate font-medium">{a.name}</p>
              <p className="text-xs text-muted">{a.kind === "credito" ? "Fatura do mês" : "Entradas menos saídas"}</p>
              <p
                className={`tabular mt-2 text-xl font-semibold ${
                  a.kind === "credito" ? "" : a.value < 0 ? "text-expense" : "text-income"
                }`}
              >
                {formatBRL(a.value)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-semibold text-muted">Gastos por categoria</h2>
        {data.categories.length === 0 ? (
          <p className="card p-4 text-sm text-muted">Nenhuma despesa neste mês.</p>
        ) : (
          <ul className="card space-y-3 p-4">
            {data.categories.map((c) => (
              <li key={c.category}>
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span>{c.category}</span>
                  <span className="tabular text-muted">
                    {formatBRL(c.total)}
                    <span className="ml-2 inline-block w-9 text-right text-xs">
                      {Math.round((c.total / data.expense) * 100)}%
                    </span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(c.total / maxCategory) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NewTransaction accounts={data.accounts.map(({ id, name, kind }) => ({ id, name, kind }))} />
    </div>
  );
}
