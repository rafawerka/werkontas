import { shiftMonth } from "./dates";

/** Contas com datas puras (AAAA-MM-DD), sem fuso horário. */

export const REPEATS = ["diaria", "semanal", "mensal", "anual"] as const;
export type Repeat = (typeof REPEATS)[number];

export const REPEAT_LABELS: Record<Repeat, string> = {
  diaria: "Todo dia",
  semanal: "Toda semana",
  mensal: "Todo mês",
  anual: "Todo ano",
};

export function isRepeat(value: string | null | undefined): value is Repeat {
  return (REPEATS as readonly string[]).includes(value ?? "");
}

function toUTC(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: string, days: number): string {
  return new Date(toUTC(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUTC(to) - toUTC(from)) / 86_400_000);
}

/** 0 = domingo ... 6 = sábado. */
export function weekday(date: string): number {
  return new Date(toUTC(date)).getUTCDay();
}

export function daysInMonth(month: string): number {
  return daysBetween(`${month}-01`, `${shiftMonth(month, 1)}-01`);
}

/** Dia dentro do mês; 31 em fevereiro vira o último dia. */
export function dateInMonth(month: string, day: number): string {
  return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
}

/** Mesma data, n meses depois (31/01 + 1 mês = 28/02). */
export function addMonths(date: string, months: number): string {
  return dateInMonth(shiftMonth(date.slice(0, 7), months), Number(date.slice(8)));
}

/** A n-ésima repetição, sempre contada da data original (não "escorrega" em meses curtos). */
export function occurrence(base: string, repeat: Repeat, n: number): string {
  if (repeat === "diaria") return addDays(base, n);
  if (repeat === "semanal") return addDays(base, n * 7);
  return addMonths(base, repeat === "mensal" ? n : n * 12);
}

/** Próxima data de uma tarefa repetida, sempre depois de hoje. */
export function nextOccurrence(base: string, repeat: Repeat, today: string): string {
  let n = 1;
  if (base < today && (repeat === "diaria" || repeat === "semanal")) {
    n = Math.max(1, Math.floor(daysBetween(base, today) / (repeat === "diaria" ? 1 : 7)));
  }
  while (occurrence(base, repeat, n) <= today) n++;
  return occurrence(base, repeat, n);
}

/** Datas em que o evento acontece entre start (inclusive) e end (exclusive). */
export function occurrencesInRange(base: string, repeat: string | null, start: string, end: string): string[] {
  if (!isRepeat(repeat)) return base >= start && base < end ? [base] : [];
  const out: string[] = [];
  let n = 0;
  if (base < start) {
    if (repeat === "diaria") n = daysBetween(base, start);
    else if (repeat === "semanal") n = Math.floor(daysBetween(base, start) / 7);
  }
  for (; ; n++) {
    const date = occurrence(base, repeat, n);
    if (date >= end) return out;
    if (date >= start) out.push(date);
  }
}

/** Divide o total em parcelas; os centavos que sobram vão nas primeiras. */
export function splitInstallments(totalCents: number, count: number): number[] {
  const base = Math.floor(totalCents / count);
  const extra = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Semanas (domingo a sábado) do calendário do mês; null = fora do mês. */
export function monthGrid(month: string): (string | null)[][] {
  const cells: (string | null)[] = Array(weekday(`${month}-01`)).fill(null);
  for (let d = 1; d <= daysInMonth(month); d++) cells.push(dateInMonth(month, d));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/**
 * Dias seguidos cumprindo o hábito. Só contam os dias da semana escolhidos,
 * e hoje ainda não feito não zera a sequência.
 */
export function habitStreak(done: ReadonlySet<string>, weekdays: string, today: string): number {
  if (!weekdays) return 0;
  let streak = 0;
  for (let date = today; ; date = addDays(date, -1)) {
    if (!weekdays.includes(String(weekday(date)))) {
      if (done.has(date)) streak++;
      if (daysBetween(date, today) > 3700) return streak;
      continue;
    }
    if (done.has(date)) streak++;
    else if (date !== today) return streak;
  }
}

/** Quanto dá para gastar por dia até o fim do mês, já descontando as contas fixas que faltam. */
export function dailyAllowance(input: {
  incomeCents: number;
  expenseCents: number;
  pendingIncomeCents: number;
  pendingExpenseCents: number;
  today: string;
}): { availableCents: number; perDayCents: number; daysLeft: number } {
  const month = input.today.slice(0, 7);
  const daysLeft = daysInMonth(month) - Number(input.today.slice(8)) + 1;
  const availableCents =
    input.incomeCents + input.pendingIncomeCents - input.expenseCents - input.pendingExpenseCents;
  return { availableCents, daysLeft, perDayCents: Math.max(0, Math.floor(availableCents / daysLeft)) };
}
