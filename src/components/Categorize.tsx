"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { quickAdd, removeCategoryRule, setCounterpartyCategory } from "@/app/actions";
import { formatBRL } from "@/lib/money";
import { parseQuickEntry } from "@/lib/quick-entry";
import type { CounterpartyGroup } from "@/lib/queries";
import type { CategoryRule } from "@/lib/db/schema";
import { useCategories } from "./CategoriesProvider";
import { Sheet } from "./Dialogs";
import { PlusIcon, TrashIcon } from "./Icons";

type Message = { ok: boolean; text: string } | null;

export function QuickEntry() {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();
  const preview = text.trim() ? parseQuickEntry(text) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await quickAdd(text);
      setMessage({ ok: !!res?.ok, text: res?.message ?? "" });
      if (res?.ok) setText("");
    });
  }

  return (
    <form onSubmit={submit} className="card space-y-2 p-4">
      <label htmlFor="quick" className="block font-display text-base font-semibold">
        Lançamento rápido
      </label>
      <div className="flex gap-2">
        <input
          id="quick"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setMessage(null);
          }}
          placeholder="Ex.: gastei 50 com comida"
          autoComplete="off"
          maxLength={300}
          className="field"
        />
        <button type="submit" className="btn btn-primary shrink-0 px-3" disabled={pending || !preview} aria-label="Adicionar">
          <PlusIcon />
        </button>
      </div>
      {preview ? (
        <p className="text-xs text-muted">
          {preview.kind === "receita" ? "Receita" : "Despesa"} de{" "}
          <span className="font-semibold text-text">{formatBRL(preview.amountCents)}</span> em{" "}
          <span className="font-semibold text-text">{preview.category}</span> · {preview.description} · hoje
        </p>
      ) : (
        !message && (
          <p className="text-xs text-muted">
            Escreva o valor e onde gastou. Use &quot;recebi&quot; para receitas e &quot;cartão&quot; para o crédito.
          </p>
        )
      )}
      {message && <p className={`text-xs ${message.ok ? "text-income" : "text-danger"}`}>{message.text}</p>}
    </form>
  );
}

export function CounterpartyList({ groups, kind }: { groups: CounterpartyGroup[]; kind: "despesa" | "receita" }) {
  const categories = useCategories()[kind];
  const [selected, setSelected] = useState<CounterpartyGroup | null>(null);
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();

  function choose(category: string) {
    if (!selected) return;
    const group = selected;
    startTransition(async () => {
      const res = await setCounterpartyCategory({
        counterparty: group.counterparty,
        label: group.label,
        kind,
        category,
        remember,
      });
      setMessage({ ok: !!res?.ok, text: res?.message ?? "" });
      setSelected(null);
    });
  }

  const uncategorized = groups.filter((g) => g.categories.includes("Outros")).length;

  return (
    <div className="space-y-2">
      <p className="px-1 text-xs text-muted">
        {uncategorized > 0
          ? `${uncategorized} ${uncategorized === 1 ? "recebedor está" : "recebedores estão"} em "Outros". Toque para escolher a categoria.`
          : "Toque em um item para mudar a categoria."}
      </p>
      {message && <p className={`px-1 text-sm ${message.ok ? "text-income" : "text-danger"}`}>{message.text}</p>}

      {groups.length === 0 ? (
        <p className="card p-4 text-sm text-muted">Nada neste mês.</p>
      ) : (
        <ul className="card divide-y divide-border">
          {groups.map((g) => (
            <li key={g.counterparty}>
              <button
                type="button"
                onClick={() => {
                  setSelected(g);
                  setRemember(true);
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{g.label}</span>
                  <span className="block text-xs text-muted">
                    {g.count} {g.count === 1 ? "lançamento" : "lançamentos"} · {formatBRL(g.totalCents)}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    g.categories.includes("Outros") ? "bg-warn/15 text-warn" : "bg-primary/15 text-primary"
                  }`}
                >
                  {g.categories.length > 1 ? "Várias" : g.categories[0]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <Sheet title={selected.label} onClose={() => setSelected(null)}>
          <p className="mb-3 text-sm text-muted">
            {selected.count} {selected.count === 1 ? "lançamento" : "lançamentos"} neste mês, total de{" "}
            {formatBRL(selected.totalCents)}. Ex.: {selected.lastDescription}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {categories.map((c) => {
              const current = selected.categories.length === 1 && selected.categories[0] === c;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={pending}
                  onClick={() => choose(c)}
                  className={`rounded-xl border px-3 py-3 text-sm font-medium ${
                    current ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface-2"
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
          <label className="mt-4 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--primary)]"
            />
            <span>
              Lembrar: os próximos lançamentos de <strong>{selected.label}</strong> entram direto nesta categoria.
            </span>
          </label>
          <p className="mt-2 text-xs text-muted">
            A mudança vale para todos os lançamentos já registrados com {selected.label}, em qualquer mês.
          </p>
        </Sheet>
      )}
    </div>
  );
}

export function RulesList({ rules }: { rules: CategoryRule[] }) {
  const [pending, startTransition] = useTransition();
  if (rules.length === 0) {
    return <p className="card p-4 text-sm text-muted">Nenhuma regra ainda. Elas aparecem aqui quando você categoriza um recebedor.</p>;
  }
  return (
    <ul className="card divide-y divide-border">
      {rules.map((r) => (
        <li key={r.id} className="flex items-center gap-2 py-2 pr-1 pl-4">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{r.label}</span>
            <span className="block text-xs text-muted">
              {r.kind === "receita" ? "Receita" : "Despesa"} → {r.category}
            </span>
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => startTransition(async () => void (await removeCategoryRule(r.id)))}
            aria-label={`Remover regra de ${r.label}`}
            className="grid size-10 place-items-center text-muted hover:text-danger"
          >
            <TrashIcon className="size-[18px]" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function KindTabs({ kind, month }: { kind: "despesa" | "receita"; month: string | null }) {
  const href = (k: string) => `/categorizar?${new URLSearchParams({ ...(month ? { mes: month } : {}), tipo: k })}`;
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
      {(["despesa", "receita"] as const).map((k) => (
        <Link
          key={k}
          href={href(k)}
          className={`rounded-lg py-2 text-center text-sm font-semibold ${kind === k ? "bg-surface shadow-sm" : "text-muted"}`}
        >
          {k === "despesa" ? "Gastos" : "Receitas"}
        </Link>
      ))}
    </div>
  );
}
