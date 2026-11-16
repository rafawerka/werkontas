"use client";

import { useMemo, useState, useTransition } from "react";
import { importTransactions } from "@/app/actions";
import { mapImportedRow } from "@/lib/import/map";
import {
  detectColumns,
  isOfx,
  parseCsv,
  parseOfx,
  rowsFromCsv,
  type ColumnMapping,
  type RawRow,
} from "@/lib/import/parse";
import { shortDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import type { AccountOption } from "@/lib/queries";
import { UploadIcon } from "./Icons";

type Loaded =
  | { type: "ofx"; name: string; rows: RawRow[] }
  | { type: "csv"; name: string; table: string[][] };

export function ImportPanel({ accounts }: { accounts: AccountOption[] }) {
  const [file, setFile] = useState<Loaded | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 0);
  const [positiveIsExpense, setPositiveIsExpense] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const account = accounts.find((a) => a.id === accountId);

  async function onFile(f: File | undefined) {
    setMessage(null);
    if (!f) return;
    const buf = await f.arrayBuffer();
    // Muitos bancos exportam em Latin-1; se UTF-8 falhar, tenta windows-1252.
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder("windows-1252").decode(buf);
    }
    if (isOfx(f.name, text)) {
      setFile({ type: "ofx", name: f.name, rows: parseOfx(text) });
      setMapping(null);
      setPositiveIsExpense(false);
    } else {
      const table = parseCsv(text);
      setFile({ type: "csv", name: f.name, table });
      setMapping(detectColumns(table));
      setPositiveIsExpense(account?.kind === "credito");
    }
  }

  function onAccountChange(id: number) {
    setAccountId(id);
    if (file?.type === "csv") setPositiveIsExpense(accounts.find((a) => a.id === id)?.kind === "credito");
  }

  const parsed = useMemo(() => {
    if (!file) return null;
    if (file.type === "ofx") return { rows: file.rows, skipped: 0 };
    if (!mapping || mapping.date < 0 || mapping.amount < 0) return { rows: [], skipped: 0 };
    return rowsFromCsv(file.table, mapping);
  }, [file, mapping]);

  const preview = useMemo(
    () => parsed?.rows.map((r) => ({ raw: r, mapped: mapImportedRow(r, { positiveIsExpense }) })) ?? [],
    [parsed, positiveIsExpense],
  );
  const valid = preview.filter((p) => p.mapped).length;

  function confirmImport() {
    if (!parsed) return;
    startTransition(async () => {
      const res = await importTransactions({ accountId, positiveIsExpense, rows: parsed.rows });
      setMessage({ ok: !!res?.ok, text: res?.message ?? "" });
      if (res?.ok) {
        setFile(null);
        setMapping(null);
      }
    });
  }

  const header = file?.type === "csv" && mapping ? (file.table[mapping.headerRow] ?? file.table[0] ?? []) : [];
  const columnOptions = header.map((h, i) => ({ i, label: mapping && mapping.headerRow >= 0 ? h || `Coluna ${i + 1}` : `Coluna ${i + 1}` }));

  return (
    <div className="card space-y-4 p-4">
      <label className="block">
        <span className="mb-1 block text-sm text-muted">Conta de destino</span>
        <select className="field" value={accountId} onChange={(e) => onAccountChange(Number(e.target.value))}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>

      <label className="btn btn-secondary w-full cursor-pointer">
        <UploadIcon className="size-[18px]" />
        {file ? file.name : "Escolher arquivo CSV ou OFX"}
        <input
          type="file"
          accept=".csv,.ofx,.txt,text/csv"
          className="sr-only"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>

      {file?.type === "csv" && mapping && (
        <div className="grid grid-cols-3 gap-2">
          {(["date", "description", "amount"] as const).map((key) => (
            <label key={key} className="block">
              <span className="mb-1 block text-xs text-muted">
                {key === "date" ? "Data" : key === "description" ? "Descrição" : "Valor"}
              </span>
              <select
                className="field px-2 py-2 text-sm"
                value={mapping[key]}
                onChange={(e) => setMapping({ ...mapping, [key]: Number(e.target.value) })}
              >
                <option value={-1}>-</option>
                {columnOptions.map((c) => (
                  <option key={c.i} value={c.i}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}

      {file && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={positiveIsExpense}
            onChange={(e) => setPositiveIsExpense(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Valores positivos são despesas (comum em fatura de cartão)
        </label>
      )}

      {file && parsed && (
        <div className="space-y-2">
          <p className="text-sm text-muted">
            {valid} lançamentos para importar
            {parsed.rows.length - valid > 0 && `, ${parsed.rows.length - valid} pagamentos de fatura ignorados`}
            {parsed.skipped > 0 && `, ${parsed.skipped} linhas não reconhecidas`}.
          </p>
          {preview.length > 0 && (
            <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border">
              {preview.slice(0, 50).map(({ raw, mapped }, i) => (
                <li key={i} className={`flex items-center justify-between gap-3 px-3 py-2 text-sm ${mapped ? "" : "opacity-40"}`}>
                  <span className="min-w-0">
                    <span className="block truncate">{raw.description}</span>
                    <span className="block text-xs text-muted">
                      {shortDate(raw.date)} · {mapped ? mapped.category : "ignorado"}
                    </span>
                  </span>
                  {mapped && (
                    <span className={`tabular shrink-0 font-medium ${mapped.kind === "receita" ? "text-income" : "text-expense"}`}>
                      {mapped.kind === "receita" ? "+" : "-"} {formatBRL(mapped.amountCents)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {preview.length > 50 && <p className="text-xs text-muted">Mostrando 50 de {preview.length} linhas.</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setFile(null)} disabled={pending}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={confirmImport} disabled={pending || valid === 0}>
              {pending ? "Importando..." : `Importar ${valid}`}
            </button>
          </div>
        </div>
      )}

      {message && <p className={`text-sm ${message.ok ? "text-income" : "text-danger"}`}>{message.text}</p>}
    </div>
  );
}
