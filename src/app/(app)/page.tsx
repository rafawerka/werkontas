import { AccountCard } from "@/components/AccountCard";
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
    <div className="space-y-6">
      <MonthNav month={month} basePath="/" />

      <section className="banknote px-5 pt-5 pb-6" aria-label="Saldo do mês">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-medium banknote-muted">Saldo do mês</p>
          <p className="font-display text-sm font-semibold text-gold">werkontas</p>
        </div>
        <p
          className={`figure mt-3 text-[2.6rem] leading-none font-bold ${data.balance < 0 ? "note-expense" : ""}`}
        >
          {formatBRL(data.balance)}
        </p>
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--note-rule)] pt-4">
          <div>
            <dt className="text-xs banknote-muted">Receitas</dt>
            <dd className="figure mt-0.5 text-lg font-semibold note-income">{formatBRL(data.income)}</dd>
          </div>
          <div>
            <dt className="text-xs banknote-muted">Despesas</dt>
            <dd className="figure mt-0.5 text-lg font-semibold note-expense">{formatBRL(data.expense)}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-2.5">
        <h2 className="section-title">Contas</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.accounts.map((a) => (
            <li key={a.id}>
              <AccountCard name={a.name} kind={a.kind} value={a.value} />
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2.5">
        <h2 className="section-title">Gastos por categoria</h2>
        {data.categories.length === 0 ? (
          <p className="card p-4 text-sm text-muted">Nenhuma despesa neste mês.</p>
        ) : (
          <ul className="card space-y-4 p-4">
            {data.categories.map((c) => (
              <li key={c.category}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{c.category}</span>
                  <span className="tabular">
                    {formatBRL(c.total)}
                    <span className="ml-2 inline-block w-9 text-right text-xs text-muted">
                      {Math.round((c.total / data.expense) * 100)}%
                    </span>
                  </span>
                </div>
                <div className="meter">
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
