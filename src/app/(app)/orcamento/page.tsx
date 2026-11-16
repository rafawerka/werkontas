import { BudgetList } from "@/components/BudgetList";
import { MonthNav } from "@/components/MonthNav";
import { parseMonth } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getBudgetOverview } from "@/lib/queries";

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = parseMonth((await searchParams).mes);
  const items = await getBudgetOverview(month);
  const limited = items.filter((i) => i.limitCents > 0);
  const totalLimit = limited.reduce((n, i) => n + i.limitCents, 0);
  const totalSpent = limited.reduce((n, i) => n + i.spentCents, 0);

  return (
    <div className="space-y-4">
      <MonthNav month={month} basePath="/orcamento" />
      {totalLimit > 0 && (
        <section className="card p-4">
          <p className="text-sm text-muted">Gasto nas categorias com limite</p>
          <p className="tabular mt-1 text-xl font-semibold">
            {formatBRL(totalSpent)} <span className="text-base font-normal text-muted">de {formatBRL(totalLimit)}</span>
          </p>
          <p className={`tabular text-sm ${totalLimit - totalSpent < 0 ? "text-danger" : "text-muted"}`}>
            {totalLimit - totalSpent < 0
              ? `${formatBRL(totalSpent - totalLimit)} acima do limite`
              : `${formatBRL(totalLimit - totalSpent)} disponíveis`}
          </p>
        </section>
      )}
      <p className="px-1 text-xs text-muted">Toque no valor para definir o limite mensal. Deixe vazio para remover.</p>
      <BudgetList items={items} />
    </div>
  );
}
