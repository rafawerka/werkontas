import { AccountCard } from "@/components/AccountCard";
import { Tilt } from "@/components/Tilt";
import { DailyAllowance } from "@/components/DailyAllowance";
import { MonthNav } from "@/components/MonthNav";
import { NewTransaction } from "@/components/TransactionsView";
import { currentMonth, parseMonth, todayISO } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getCards, getSavings } from "@/lib/card-queries";
import { getMonthOverview } from "@/lib/queries";
import { getBills } from "@/lib/recurring";

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = parseMonth((await searchParams).mes);
  const isCurrent = month === currentMonth();
  const [data, bills, cards, savings] = await Promise.all([
    getMonthOverview(month),
    getBills(month),
    isCurrent ? getCards() : [],
    isCurrent ? getSavings() : [],
  ]);
  // No mês atual valem os números do banco; nos outros, a soma dos lançamentos.
  const accountCards = data.accounts.map((a) => {
    const open = cards.find((c) => c.id === a.id)?.status?.open;
    if (open) return { ...a, value: open.totalCents, label: "Fatura aberta" };
    if (isCurrent && a.bankBalance !== null) return { ...a, value: a.bankBalance, label: "Saldo no banco" };
    return { ...a, label: undefined };
  });
  const saved = savings.reduce((n, s) => n + s.balanceCents, 0);
  const maxCategory = data.categories[0]?.total ?? 0;

  return (
    <div className="space-y-6">
      <MonthNav month={month} basePath="/dinheiro" />

      <Tilt className="rounded-[1.125rem]">
        <section className="banknote px-5 pt-5 pb-6" aria-label="Saldo do mês">
          <p className="text-sm font-medium banknote-muted">Saldo do mês</p>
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
      </Tilt>

      {isCurrent && (
        <DailyAllowance income={data.income} expense={data.expense} bills={bills} today={todayISO()} />
      )}

      <section className="space-y-2.5">
        <h2 className="section-title">Contas</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {accountCards.map((a) => (
            <li key={a.id}>
              <AccountCard name={a.name} kind={a.kind} value={a.value} label={a.label} />
            </li>
          ))}
        </ul>
      </section>

      {savings.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-3 pr-1">
            <h2 className="section-title">Dinheiro guardado</h2>
            <span className="figure font-semibold">{formatBRL(saved)}</span>
          </div>
          <ul className="card divide-y divide-border">
            {savings.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{s.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {s.kind === "cofrinho" ? "Cofrinho" : "Investimento"}
                    {s.bank && `, ${s.bank}`}
                  </span>
                </span>
                <span className="figure shrink-0 font-semibold">{formatBRL(s.balanceCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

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
