"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import { saveCardDays, setCardBillPaid } from "@/app/card-actions";
import { relativeDay } from "@/lib/card";
import type { CardView } from "@/lib/card-queries";
import { shortDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { Field, FormSheet } from "./Form";

/** Linha única para a tela Hoje: o que importa sobre a fatura agora. */
export function CardSummary({ card, today }: { card: CardView; today: string }) {
  if (!card.status) return null;
  const { open, closed } = card.status;
  const due = !closed.paid;
  const late = due && closed.dueDate < today;
  return (
    <Link href="/fatura" className="card flex items-center justify-between gap-3 p-4 hover:border-primary/40">
      <span className="min-w-0">
        <span className="block truncate font-medium">{card.name}</span>
        <span className={`block text-sm ${late ? "font-medium text-danger" : "text-muted"}`}>
          {due
            ? `Pagar: ${late ? "venceu" : "vence"} ${relativeDay(closed.dueDate, today)}, ${shortDate(closed.dueDate)}`
            : `Nada a pagar. Fecha ${relativeDay(open.closeDate, today)}, ${shortDate(open.closeDate)}`}
        </span>
      </span>
      <span className="figure shrink-0 text-lg font-semibold">
        {formatBRL(due ? closed.remainingCents : open.totalCents)}
      </span>
    </Link>
  );
}

function DaysForm({ card, onClose }: { card: CardView; onClose: () => void }) {
  return (
    <FormSheet title="Dias da fatura" id={card.id} action={saveCardDays} onClose={onClose}>
      <p className="text-sm text-muted">
        No app do Nubank, abra o cartão e veja a fatura: lá aparecem o dia em que ela fecha e o dia em que vence.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha todo dia">
          <input type="number" name="closingDay" min={1} max={31} required defaultValue={card.closingDay ?? ""} className="field" />
        </Field>
        <Field label="Vence todo dia">
          <input type="number" name="dueDay" min={1} max={31} required defaultValue={card.dueDay ?? ""} className="field" />
        </Field>
      </div>
    </FormSheet>
  );
}

export function CardPanel({ card, today }: { card: CardView; today: string }) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => setEditing(false), []);
  const { status } = card;

  if (!status) {
    return (
      <section className="space-y-2.5">
        <h2 className="section-title">{card.name}</h2>
        <div className="card space-y-3 p-4">
          <p className="text-sm text-muted">Informe o dia em que a fatura fecha e o dia em que vence para acompanhar o valor aqui.</p>
          <button type="button" className="btn btn-primary w-full" onClick={() => setEditing(true)}>
            Informar os dias
          </button>
        </div>
        {editing && <DaysForm card={card} onClose={close} />}
      </section>
    );
  }

  const { open, closed } = status;
  const late = !closed.paid && closed.dueDate < today;
  const used = card.limitCents && card.availableCents !== null ? card.limitCents - card.availableCents : null;
  const usedPct = used !== null && card.limitCents ? Math.min(100, Math.max(0, (used / card.limitCents) * 100)) : 0;
  const setPaid = (paid: boolean) =>
    startTransition(async () => {
      await setCardBillPaid(card.id, closed.dueMonth, paid);
    });

  return (
    <section className="space-y-3">
      <h2 className="section-title">{card.name}</h2>

      {closed.totalCents > 0 && (
        <div className="card space-y-3 p-4">
          <div>
            <p className={`text-sm font-medium ${late ? "text-danger" : closed.paid ? "text-income" : "text-text"}`}>
              {closed.paid
                ? "Fatura fechada, já paga"
                : `Fatura para pagar: ${late ? "venceu" : "vence"} ${relativeDay(closed.dueDate, today)}`}
            </p>
            <p className={`figure mt-1 font-semibold ${closed.paid ? "text-lg text-muted" : "text-3xl"}`}>
              {formatBRL(closed.paid ? closed.totalCents : closed.remainingCents)}
            </p>
            <p className="mt-1 text-sm text-muted">
              Vencimento {shortDate(closed.dueDate)}.
              {!closed.paid && closed.remainingCents < closed.totalCents && ` O total era ${formatBRL(closed.totalCents)}.`}
              {!closed.fromBank && " Valor somado pelos seus lançamentos, confira no app do banco."}
            </p>
          </div>
          <button type="button" className="btn btn-secondary w-full" disabled={pending} onClick={() => setPaid(!closed.paid)}>
            {closed.paid ? "Desfazer: ainda não paguei" : "Já paguei"}
          </button>
        </div>
      )}

      <div className="card divide-y divide-border">
        <div className="p-4">
          <p className="text-sm font-medium">Fatura aberta: fecha {relativeDay(open.closeDate, today)}</p>
          <p className={`figure mt-1 font-semibold ${closed.paid ? "text-3xl" : "text-xl"}`}>{formatBRL(open.totalCents)}</p>
          <dl className="mt-3 flex gap-8 text-sm">
            <div>
              <dt className="text-muted">Fecha</dt>
              <dd className="tabular font-semibold">{shortDate(open.closeDate)}</dd>
            </div>
            <div>
              <dt className="text-muted">Vence</dt>
              <dd className="tabular font-semibold">{shortDate(open.dueDate)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="mt-1 min-h-11 text-sm font-medium text-primary hover:underline"
            onClick={() => setEditing(true)}
          >
            Corrigir os dias
          </button>
        </div>
        {used !== null && card.limitCents !== null && (
          <div className="space-y-2 p-4">
            <div className="tabular flex justify-between gap-3 text-sm">
              <span className="text-muted">Limite usado {formatBRL(used)}</span>
              <span>Livre {formatBRL(card.availableCents ?? 0)}</span>
            </div>
            <div className="meter">
              <div className="h-full rounded-full bg-primary" style={{ width: `${usedPct}%` }} />
            </div>
          </div>
        )}
        {card.items.length === 0 ? (
          <p className="p-4 text-sm text-muted">Nenhuma compra nesta fatura ainda.</p>
        ) : (
          <ul className="divide-y divide-border">
            {card.items.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{t.description}</span>
                  <span className="block truncate text-xs text-muted">
                    {shortDate(t.date)}, {t.category}
                    {t.installmentTotal && `, parcela ${t.installmentNumber} de ${t.installmentTotal}`}
                  </span>
                </span>
                <span className={`figure shrink-0 font-semibold ${t.kind === "receita" ? "text-income" : ""}`}>
                  {t.kind === "receita" && "- "}
                  {formatBRL(t.amountCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && <DaysForm card={card} onClose={close} />}
    </section>
  );
}
