import Link from "next/link";
import { EventList } from "@/components/Agenda";
import { BillRow } from "@/components/Bills";
import { MonthNav } from "@/components/MonthNav";
import { TaskList } from "@/components/Tasks";
import { dayLabel, isValidISODate, parseMonth, todayISO } from "@/lib/dates";
import { getAgendaMonth } from "@/lib/life-queries";
import { monthGrid } from "@/lib/schedule";

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export default async function AgendaPage({ searchParams }: { searchParams: Promise<{ mes?: string; dia?: string }> }) {
  const params = await searchParams;
  const today = todayISO();
  const month = parseMonth(params.mes);
  const asked = String(params.dia ?? "");
  const day =
    isValidISODate(asked) && asked.startsWith(month) ? asked : today.startsWith(month) ? today : `${month}-01`;
  const { events, tasks, bills } = await getAgendaMonth(month);

  const dayEvents = events.filter((e) => e.day === day);
  const dayTasks = tasks.filter((t) => t.dueDate === day);
  const dayBills = bills.filter((b) => b.dueDate === day);
  const empty = !dayEvents.length && !dayTasks.length && !dayBills.length;

  return (
    <div className="space-y-5">
      <MonthNav month={month} basePath="/agenda" />

      <div className="card p-2 sm:p-3">
        <div aria-hidden className="grid grid-cols-7 text-center text-xs text-muted">
          {WEEKDAYS.map((d) => (
            <span key={d} className="py-1.5">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {monthGrid(month)
            .flat()
            .map((date, i) => {
              if (!date) return <span key={`vazio-${i}`} />;
              const marks = [
                { on: events.some((e) => e.day === date), color: "bg-[var(--chart-income)]", name: "compromisso" },
                { on: tasks.some((t) => t.dueDate === date), color: "bg-warn", name: "tarefa" },
                { on: bills.some((b) => b.dueDate === date && !b.paid), color: "bg-[var(--chart-expense)]", name: "conta fixa" },
              ].filter((m) => m.on);
              const selected = date === day;
              return (
                <Link
                  key={date}
                  href={`/agenda?mes=${month}&dia=${date}`}
                  scroll={false}
                  aria-current={selected ? "date" : undefined}
                  aria-label={[dayLabel(date), ...marks.map((m) => m.name)].join(", ")}
                  className={`tabular flex h-12 flex-col items-center justify-center gap-1 rounded-lg text-sm ${
                    selected
                      ? "bg-primary font-semibold text-primary-fg"
                      : date === today
                        ? "bg-surface-2 font-semibold"
                        : "hover:bg-surface-2"
                  }`}
                >
                  {Number(date.slice(8))}
                  <span className="flex h-1.5 gap-0.5">
                    {marks.map((m) => (
                      <span key={m.name} className={`size-1.5 rounded-full ${selected ? "bg-primary-fg" : m.color}`} />
                    ))}
                  </span>
                </Link>
              );
            })}
        </div>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
          <li className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[var(--chart-income)]" /> Compromisso
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-warn" /> Tarefa
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[var(--chart-expense)]" /> Conta fixa a pagar
          </li>
        </ul>
      </div>

      <section className="space-y-3">
        <h2 className="section-title">{day === today ? "Hoje" : dayLabel(day)}</h2>
        <EventList key={day} events={dayEvents} day={day} canAdd />
        {dayTasks.length > 0 && <TaskList tasks={dayTasks} today={today} />}
        {dayBills.length > 0 && (
          <ul className="card divide-y divide-border">
            {dayBills.map((b) => (
              <BillRow key={b.id} bill={b} month={month} today={today} />
            ))}
          </ul>
        )}
        {empty && <p className="card p-4 text-sm text-muted">Dia livre. Toque no + para marcar um compromisso.</p>}
      </section>
    </div>
  );
}
