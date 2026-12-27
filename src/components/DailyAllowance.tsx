import { formatBRL } from "@/lib/money";
import type { Bill } from "@/lib/recurring";
import { dailyAllowance } from "@/lib/schedule";

export function DailyAllowance({
  income,
  expense,
  bills,
  today,
}: {
  income: number;
  expense: number;
  bills: Bill[];
  today: string;
}) {
  const pending = (kind: Bill["kind"]) =>
    bills.filter((b) => b.kind === kind && !b.paid).reduce((n, b) => n + b.amountCents, 0);
  const pendingExpenseCents = pending("despesa");
  const { availableCents, perDayCents, daysLeft } = dailyAllowance({
    incomeCents: income,
    expenseCents: expense,
    pendingIncomeCents: pending("receita"),
    pendingExpenseCents,
    today,
  });
  const days = daysLeft === 1 ? "hoje, último dia do mês" : `nos ${daysLeft} dias que faltam`;

  return (
    <section className="card p-4">
      <h2 className="text-sm text-muted">Dá para gastar por dia</h2>
      <p className="figure mt-1 text-2xl font-semibold">{formatBRL(perDayCents)}</p>
      <p className="mt-1 text-sm text-muted">
        {availableCents > 0
          ? `Restam ${formatBRL(availableCents)} para usar ${days}.`
          : income === 0
            ? "Lance o que você recebeu neste mês para ver esse cálculo."
            : availableCents === 0
              ? "Você já usou tudo o que recebeu neste mês."
              : `As despesas do mês já passam das receitas em ${formatBRL(-availableCents)}.`}
        {availableCents > 0 && pendingExpenseCents > 0 && ` Já descontei ${formatBRL(pendingExpenseCents)} de contas fixas a pagar.`}
      </p>
    </section>
  );
}
