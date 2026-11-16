import type { TxKind } from "../categories";
import { categorize, isBillPayment, normalizeText } from "../categorize";
import type { RawRow } from "./parse";

export interface ImportOptions {
  /** Faturas de cartão em CSV (ex.: Nubank) trazem compras como valores positivos. */
  positiveIsExpense: boolean;
}

export interface MappedImportRow {
  kind: TxKind;
  amountCents: number;
  description: string;
  category: string;
  date: string;
}

export function mapImportedRow(row: RawRow, opts: ImportOptions): MappedImportRow | null {
  if (!row.amountCents) return null;
  if (isBillPayment(row.description)) return null;
  const isExpense = opts.positiveIsExpense ? row.amountCents > 0 : row.amountCents < 0;
  const kind: TxKind = isExpense ? "despesa" : "receita";
  return {
    kind,
    amountCents: Math.abs(row.amountCents),
    description: row.description,
    category: categorize(row.description, kind),
    date: row.date,
  };
}

/**
 * Chave para evitar importar a mesma linha duas vezes. Usa o FITID do OFX
 * quando existe; senão data + valor + descrição + ordem de ocorrência
 * (para manter compras idênticas no mesmo dia).
 */
export function importKeys(accountId: number, rows: RawRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    if (r.fitId) return `ofx:${accountId}:${r.fitId}`;
    const base = `imp:${accountId}:${r.date}:${r.amountCents}:${normalizeText(r.description).slice(0, 80)}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}:${n}`;
  });
}
