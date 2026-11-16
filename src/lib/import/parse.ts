import { normalizeText } from "../categorize";
import { isValidISODate } from "../dates";
import { parseAmount } from "../money";

/** Linha bruta lida de um arquivo; valor com sinal, como veio do banco. */
export interface RawRow {
  date: string;
  description: string;
  amountCents: number;
  fitId?: string;
}

function cleanDescription(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || "Sem descrição";
}

// ---------- Datas ----------

export function parseDateCell(value: string): string | null {
  const s = value.trim().replace(/^"|"$/g, "");
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return check(`${m[1]}-${m[2]}-${m[3]}`);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(\b|$)/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    return check(`${year}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
  }
  return null;
}

function check(iso: string): string | null {
  return isValidISODate(iso) ? iso : null;
}

// ---------- CSV ----------

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 15).join("\n");
  const counts = [";", ",", "\t"].map((d) => [d, sample.split(d).length] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

export function parseCsv(text: string): string[][] {
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

export interface ColumnMapping {
  headerRow: number; // -1 = sem cabeçalho
  date: number;
  description: number;
  amount: number;
}

const HEADER_PATTERNS = {
  date: /^(data|date|dt)\b|data|date/,
  description: /descri|titulo|title|historico|estabelecimento|lancamento|detalhe|memo|nome|transaction_type|tipo/,
  amount: /valor|amount|value|quantia|montante/,
};

function findHeader(cells: string[]) {
  const norm = cells.map((c) => normalizeText(c));
  const find = (re: RegExp, exclude: number[] = []) =>
    norm.findIndex((c, i) => !exclude.includes(i) && re.test(c));
  const date = find(HEADER_PATTERNS.date);
  const amount = find(HEADER_PATTERNS.amount, [date]);
  const description = find(HEADER_PATTERNS.description, [date, amount]);
  return { date, amount, description };
}

/** Detecta cabeçalho e colunas de data, descrição e valor. */
export function detectColumns(rows: string[][]): ColumnMapping {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const h = findHeader(rows[i]);
    if (h.date >= 0 && h.amount >= 0) {
      const description = h.description >= 0 ? h.description : guessDescription(rows.slice(i + 1), [h.date, h.amount]);
      return { headerRow: i, date: h.date, amount: h.amount, description };
    }
  }
  // Sem cabeçalho reconhecível: decide pelo conteúdo.
  const sample = rows.slice(0, 30);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const score = (col: number, fn: (v: string) => boolean) =>
    sample.filter((r) => r[col] !== undefined && fn(r[col])).length;
  let date = -1;
  let best = 0;
  for (let c = 0; c < width; c++) {
    const s = score(c, (v) => parseDateCell(v) !== null);
    if (s > best) [date, best] = [c, s];
  }
  let amount = -1;
  best = 0;
  for (let c = 0; c < width; c++) {
    if (c === date) continue;
    const s = score(c, (v) => parseAmount(v) !== null);
    if (s > best) [amount, best] = [c, s];
  }
  return { headerRow: -1, date, amount, description: guessDescription(sample, [date, amount]) };
}

function guessDescription(rows: string[][], exclude: number[]): number {
  const width = Math.max(0, ...rows.map((r) => r.length));
  let col = -1;
  let bestLen = -1;
  for (let c = 0; c < width; c++) {
    if (exclude.includes(c)) continue;
    const texts = rows.map((r) => r[c] ?? "").filter((v) => parseAmount(v) === null);
    const avg = texts.reduce((n, v) => n + v.length, 0) / Math.max(1, rows.length);
    if (avg > bestLen) [col, bestLen] = [c, avg];
  }
  return col;
}

export function rowsFromCsv(rows: string[][], mapping: ColumnMapping): { rows: RawRow[]; skipped: number } {
  const out: RawRow[] = [];
  let skipped = 0;
  for (const r of rows.slice(mapping.headerRow + 1)) {
    const date = parseDateCell(r[mapping.date] ?? "");
    const amountCents = parseAmount(r[mapping.amount] ?? "");
    if (!date || amountCents === null) {
      skipped++;
      continue;
    }
    out.push({ date, amountCents, description: cleanDescription(r[mapping.description]) });
  }
  return { rows: out, skipped };
}

// ---------- OFX ----------

function ofxTag(block: string, tag: string): string | null {
  const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, "i"));
  return m ? m[1].trim() : null;
}

export function parseOfx(text: string): RawRow[] {
  const out: RawRow[] = [];
  for (const [, block] of text.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi)) {
    const dt = ofxTag(block, "DTPOSTED");
    const amt = ofxTag(block, "TRNAMT");
    if (!dt || !amt) continue;
    const date = check(`${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`);
    // OFX usa ponto como separador decimal; alguns bancos usam vírgula.
    const value = Number(amt.replace(",", "."));
    if (!date || !Number.isFinite(value)) continue;
    const description = cleanDescription(ofxTag(block, "MEMO") || ofxTag(block, "NAME"));
    out.push({ date, amountCents: Math.round(value * 100), description, fitId: ofxTag(block, "FITID") ?? undefined });
  }
  return out;
}

export function isOfx(fileName: string, text: string): boolean {
  return /\.ofx$/i.test(fileName) || /<OFX>/i.test(text);
}
