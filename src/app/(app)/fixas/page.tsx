import { BillsView } from "@/components/Bills";
import { MonthNav } from "@/components/MonthNav";
import { parseMonth, todayISO } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getAccounts } from "@/lib/queries";
import { getBills } from "@/lib/recurring";

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const month = parseMonth((await searchParams).mes);
  const [bills, accounts] = await Promise.all([getBills(month), getAccounts()]);
  const expenses = bills.filter((b) => b.kind === "despesa");
  const total = expenses.reduce((n, b) => n + b.amountCents, 0);
  const pending = expenses.filter((b) => !b.paid).reduce((n, b) => n + b.amountCents, 0);

  return (
    <div className="space-y-4">
      <MonthNav month={month} basePath="/fixas" />
      <dl className="card grid grid-cols-2 divide-x divide-border">
        <div className="px-4 py-3">
          <dt className="text-xs text-muted">Falta pagar</dt>
          <dd className="figure font-semibold">{formatBRL(pending)}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-xs text-muted">Total de despesas fixas</dt>
          <dd className="figure font-semibold">{formatBRL(total)}</dd>
        </div>
      </dl>
      <BillsView
        bills={bills}
        accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
        month={month}
        today={todayISO()}
      />
    </div>
  );
}
