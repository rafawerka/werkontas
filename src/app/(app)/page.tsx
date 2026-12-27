import Link from "next/link";
import { EventList } from "@/components/Agenda";
import { BillRow } from "@/components/Bills";
import { CardSummary } from "@/components/CardBills";
import { DailyAllowance } from "@/components/DailyAllowance";
import { TodayHabits } from "@/components/Habits";
import { QuickCapture } from "@/components/QuickCapture";
import { TaskList } from "@/components/Tasks";
import { getCards } from "@/lib/card-queries";
import { currentMonth, dayLabel, shiftMonth, todayISO } from "@/lib/dates";
import { getEventsBetween, getHabits, getOpenTasks } from "@/lib/life-queries";
import { getMonthOverview } from "@/lib/queries";
import { getBills } from "@/lib/recurring";
import { addDays } from "@/lib/schedule";

function Section({ title, href, link, children }: { title: string; href: string; link: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3 pr-1">
        <h2 className="section-title">{title}</h2>
        <Link href={href} className="text-sm font-medium text-primary hover:underline">
          {link}
        </Link>
      </div>
      {children}
    </section>
  );
}

export default async function TodayPage() {
  const today = todayISO();
  const month = currentMonth();
  const next = shiftMonth(month, 1);
  const [events, tasks, habits, money, bills, nextBills, cards] = await Promise.all([
    getEventsBetween(today, addDays(today, 1)),
    getOpenTasks(),
    getHabits(),
    getMonthOverview(month),
    getBills(month),
    getBills(next),
    getCards(),
  ]);
  const dueTasks = tasks.filter((t) => t.dueDate && t.dueDate <= today);
  const todayHabits = habits.filter((h) => h.today);
  const limit = addDays(today, 7);
  const soon = [...bills.map((b) => ({ b, m: month })), ...nextBills.map((b) => ({ b, m: next }))].filter(
    ({ b }) => !b.paid && b.dueDate <= limit,
  );

  return (
    <div className="space-y-6">
      <h1 className="page-title px-1">{dayLabel(today)}</h1>
      <QuickCapture today={today} />

      {events.length > 0 && (
        <Section title="Compromissos" href="/agenda" link="Ver agenda">
          <EventList events={events} day={today} />
        </Section>
      )}

      <Section title="Para fazer" href="/tarefas" link="Todas as tarefas">
        {dueTasks.length > 0 ? (
          <TaskList tasks={dueTasks} today={today} />
        ) : (
          <p className="card p-4 text-sm text-muted">Nenhuma tarefa para hoje.</p>
        )}
      </Section>

      <Section title="Hábitos de hoje" href="/habitos" link="Ver hábitos">
        {todayHabits.length > 0 ? (
          <TodayHabits habits={todayHabits} today={today} />
        ) : (
          <p className="card p-4 text-sm text-muted">
            {habits.length ? "Nenhum hábito marcado para hoje." : "Crie um hábito e acompanhe sua sequência aqui."}
          </p>
        )}
      </Section>

      {cards.some((c) => c.status) && (
        <Section title="Fatura" href="/fatura" link="Ver fatura">
          <div className="space-y-2">
            {cards.map((c) => (
              <CardSummary key={c.id} card={c} today={today} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Dinheiro" href="/dinheiro" link="Ver resumo">
        <DailyAllowance income={money.income} expense={money.expense} bills={bills} today={today} />
      </Section>

      {soon.length > 0 && (
        <Section title="Contas dos próximos 7 dias" href="/fixas" link="Contas fixas">
          <ul className="card divide-y divide-border">
            {soon.map(({ b, m }) => (
              <BillRow key={`${b.id}-${m}`} bill={b} month={m} today={today} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
