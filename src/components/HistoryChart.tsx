"use client";

import { useState } from "react";
import { monthLabel } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import type { MonthHistory } from "@/lib/queries";

const W = 360;
const H = 200;
const LEFT = 44;
const TOP = 10;
const BOTTOM = 26;
const PLOT_H = H - TOP - BOTTOM;

/** Teto redondo (1, 2 ou 5 vezes uma potência de dez), em centavos. */
function niceMax(cents: number): number {
  const reais = Math.max(cents / 100, 10);
  const pow = 10 ** Math.floor(Math.log10(reais));
  const step = [1, 2, 4, 5, 10].find((s) => s * pow >= reais) ?? 10;
  return step * pow * 100;
}

function tick(cents: number): string {
  const reais = cents / 100;
  return reais >= 10_000 ? `${(reais / 1000).toLocaleString("pt-BR")} mil` : reais.toLocaleString("pt-BR");
}

const shortMonth = (month: string) => monthLabel(month).slice(0, 3).toLowerCase();

/** Barra com a ponta arredondada e a base reta. */
function bar(x: number, width: number, height: number): string {
  const r = Math.min(4, height, width / 2);
  const y = TOP + PLOT_H - height;
  return `M${x} ${TOP + PLOT_H}V${y + r}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}V${TOP + PLOT_H}Z`;
}

export function HistoryChart({ history }: { history: MonthHistory[] }) {
  const [active, setActive] = useState(history.length - 1);
  const max = niceMax(Math.max(...history.flatMap((h) => [h.income, h.expense])));
  const band = (W - LEFT) / history.length;
  const barW = Math.min(18, band / 3);
  const current = history[active];
  const height = (cents: number) => (cents / max) * PLOT_H;

  return (
    <figure className="card p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-semibold">{monthLabel(current.month)}</span>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-live="polite">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden className="size-2.5 rounded-sm bg-[var(--chart-income)]" />
            Receitas <strong className="tabular font-semibold">{formatBRL(current.income)}</strong>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden className="size-2.5 rounded-sm bg-[var(--chart-expense)]" />
            Despesas <strong className="tabular font-semibold">{formatBRL(current.expense)}</strong>
          </span>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="group" aria-label="Receitas e despesas por mês">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={LEFT} x2={W} y1={TOP + PLOT_H * (1 - f)} y2={TOP + PLOT_H * (1 - f)} stroke="var(--border)" />
            <text x={LEFT - 6} y={TOP + PLOT_H * (1 - f) + 3.5} textAnchor="end" fontSize="10" fill="var(--muted)">
              {tick(max * f)}
            </text>
          </g>
        ))}
        {history.map((h, i) => {
          const x = LEFT + band * i;
          const center = x + band / 2;
          return (
            <g
              key={h.month}
              role="button"
              tabIndex={0}
              aria-pressed={i === active}
              aria-label={`${monthLabel(h.month)}: receitas ${formatBRL(h.income)}, despesas ${formatBRL(h.expense)}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => setActive(i)}
              onFocus={() => setActive(i)}
              className="cursor-pointer outline-none"
            >
              <rect x={x} y={0} width={band} height={H} rx={8} fill={i === active ? "var(--surface-2)" : "transparent"} opacity={0.6} />
              {h.income > 0 && <path d={bar(center - barW - 1, barW, Math.max(1, height(h.income)))} fill="var(--chart-income)" />}
              {h.expense > 0 && <path d={bar(center + 1, barW, Math.max(1, height(h.expense)))} fill="var(--chart-expense)" />}
              <text
                x={center}
                y={H - 9}
                textAnchor="middle"
                fontSize="11"
                fontWeight={i === active ? 600 : 400}
                fill={i === active ? "var(--text)" : "var(--muted)"}
              >
                {shortMonth(h.month)}
              </text>
            </g>
          );
        })}
      </svg>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer py-1 text-muted">Ver em tabela</summary>
        <table className="tabular mt-2 w-full text-right">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 text-left font-medium">Mês</th>
              <th className="font-medium">Receitas</th>
              <th className="font-medium">Despesas</th>
              <th className="font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.month} className="border-t border-border">
                <td className="py-1.5 text-left">{shortMonth(h.month)}</td>
                <td>{formatBRL(h.income)}</td>
                <td>{formatBRL(h.expense)}</td>
                <td>{formatBRL(h.income - h.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
