import { HistoryChart } from "@/components/HistoryChart";
import { MonthNav } from "@/components/MonthNav";
import { monthLabel, parseMonth, shiftMonth } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getMonthlyHistory, getUpcomingInstallments } from "@/lib/queries";

export default async function AnalysisPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = parseMonth((await searchParams).mes);
  const [history, installments] = await Promise.all([
    getMonthlyHistory(month, 6),
    getUpcomingInstallments(shiftMonth(month, 1)),
  ]);
  const current = history[5].categories;
  const previous = history[4].categories;
  const changes = [...new Set([...Object.keys(current), ...Object.keys(previous)])]
    .map((category) => {
      const now = current[category] ?? 0;
      return { category, now, diff: now - (previous[category] ?? 0) };
    })
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

  return (
    <div className="space-y-6">
      <MonthNav month={month} basePath="/analise" />

      <section className="space-y-2.5">
        <h2 className="section-title">Últimos 6 meses</h2>
        <HistoryChart key={month} history={history} />
      </section>

      <section className="space-y-2.5">
        <h2 className="section-title">Comparado com o mês anterior</h2>
        {changes.length === 0 ? (
          <p className="card p-4 text-sm text-muted">Nenhuma despesa nesses dois meses para comparar.</p>
        ) : (
          <ul className="card divide-y divide-border">
            {changes.map((c) => (
              <li key={c.category} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{c.category}</span>
                  <span className="tabular block text-xs text-muted">{formatBRL(c.now)} neste mês</span>
                </span>
                <span
                  className={`tabular shrink-0 text-sm font-semibold ${
                    c.diff > 0 ? "text-expense" : c.diff < 0 ? "text-income" : "text-muted"
                  }`}
                >
                  {c.diff === 0 ? "igual" : `${formatBRL(Math.abs(c.diff))} a ${c.diff > 0 ? "mais" : "menos"}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2.5">
        <h2 className="section-title">Parcelas que ainda vêm</h2>
        {installments.length === 0 ? (
          <p className="card p-4 text-sm text-muted">Nenhuma parcela nos próximos meses.</p>
        ) : (
          <ul className="card divide-y divide-border">
            {installments.map((i) => (
              <li key={i.month} className="flex justify-between gap-3 px-4 py-3">
                <span>{monthLabel(i.month)}</span>
                <span className="figure font-semibold">{formatBRL(i.total)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
