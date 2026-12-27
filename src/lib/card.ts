import { shortDate, shiftMonth } from "./dates";
import { formatBRL } from "./money";
import { dateInMonth, daysBetween } from "./schedule";

/** Contas da fatura do cartão. A fatura é identificada pelo mês em que vence. */

export interface CardInput {
  closingDay: number;
  dueDay: number;
  today: string;
  /** Compras positivas, estornos negativos. */
  charges: { date: string; cents: number }[];
  payments: { date: string; cents: number }[];
  /** O que o banco ou a pessoa informou sobre cada fatura. */
  known: {
    dueMonth: string;
    dueDate: string | null;
    totalCents: number | null;
    bankPaidCents: number | null;
    paid: boolean;
  }[];
}

export interface CardBill {
  dueMonth: string;
  /** Compras de `start` (inclusive) até `closeDate` (exclusive) entram nesta fatura. */
  start: string;
  closeDate: string;
  dueDate: string;
  totalCents: number;
}

export interface CardStatus {
  open: CardBill;
  closed: CardBill & { remainingCents: number; paid: boolean; fromBank: boolean };
}

/** Compras feitas no dia do fechamento já caem na fatura seguinte. */
export function billDates(closingDay: number, dueDay: number, dueMonth: string) {
  const closeMonth = closingDay < dueDay ? dueMonth : shiftMonth(dueMonth, -1);
  return {
    start: dateInMonth(shiftMonth(closeMonth, -1), closingDay),
    closeDate: dateInMonth(closeMonth, closingDay),
    dueDate: dateInMonth(dueMonth, dueDay),
  };
}

const sumBetween = (rows: { date: string; cents: number }[], start: string, end: string) =>
  rows.filter((r) => r.date >= start && r.date < end).reduce((n, r) => n + r.cents, 0);

export function cardStatus({ closingDay, dueDay, today, charges, payments, known }: CardInput): CardStatus {
  let dueMonth = shiftMonth(today.slice(0, 7), -1);
  while (billDates(closingDay, dueDay, dueMonth).closeDate <= today) dueMonth = shiftMonth(dueMonth, 1);

  const build = (month: string): CardBill => {
    const dates = billDates(closingDay, dueDay, month);
    const info = known.find((k) => k.dueMonth === month);
    return {
      dueMonth: month,
      ...dates,
      dueDate: info?.dueDate ?? dates.dueDate,
      totalCents: sumBetween(charges, dates.start, dates.closeDate),
    };
  };

  const open = build(dueMonth);
  const last = build(shiftMonth(dueMonth, -1));
  const info = known.find((k) => k.dueMonth === last.dueMonth);
  const total = info?.totalCents ?? last.totalCents;
  // O que foi pago depois do fechamento quita a fatura fechada; o que sobrar adianta a aberta.
  const received = sumBetween(payments, last.closeDate, open.closeDate);
  const paidCents = Math.max(received, info?.bankPaidCents ?? 0);
  const paid = info?.paid || paidCents >= total;

  return {
    open: { ...open, totalCents: open.totalCents - Math.max(0, received - Math.max(0, total)) },
    closed: {
      ...last,
      totalCents: total,
      remainingCents: paid ? 0 : total - paidCents,
      paid,
      fromBank: info?.totalCents != null,
    },
  };
}

/** "hoje", "amanhã", "em 5 dias", "há 2 dias". */
export function relativeDay(date: string, today: string): string {
  const days = daysBetween(today, date);
  if (days === 0) return "hoje";
  if (days === 1) return "amanhã";
  if (days === -1) return "ontem";
  return days > 0 ? `em ${days} dias` : `há ${-days} dias`;
}

export interface DailyNotice {
  title: string;
  body: string;
}

/** Texto do aviso diário: faturas primeiro, depois as contas fixas de hoje e amanhã. */
export function dailyNotice(
  cards: { name: string; status: CardStatus }[],
  bills: { description: string; amountCents: number; dueDate: string }[],
  today: string,
): DailyNotice | null {
  const lines: string[] = [];
  let title = "";
  for (const { name, status } of cards) {
    const short = name.replace(/\s*\(.*?\)\s*/g, "").trim() || name;
    const { open, closed } = status;
    const when = (date: string) => `${relativeDay(date, today)} (${shortDate(date)})`;
    if (!closed.paid) {
      const verb = closed.dueDate < today ? "venceu" : "vence";
      title ||= `Fatura ${short}: pagar ${formatBRL(closed.remainingCents)}, ${verb} ${relativeDay(closed.dueDate, today)}`;
      lines.push(`${short}: ${formatBRL(closed.remainingCents)} a pagar, ${verb} ${when(closed.dueDate)}.`);
      lines.push(`Próxima fatura: ${formatBRL(open.totalCents)} até agora, fecha ${when(open.closeDate)}.`);
    } else {
      title ||= `Fatura ${short}: ${formatBRL(open.totalCents)}, nada a pagar hoje`;
      lines.push(`${short}: fecha ${when(open.closeDate)} e vence ${shortDate(open.dueDate)}.`);
    }
  }
  for (const b of bills) {
    const verb = b.dueDate < today ? "venceu" : "vence";
    title ||= `${b.description} ${verb} ${relativeDay(b.dueDate, today)}`;
    lines.push(`${b.description}: ${formatBRL(b.amountCents)}, ${verb} ${relativeDay(b.dueDate, today)}.`);
  }
  return lines.length ? { title, body: lines.join("\n") } : null;
}
