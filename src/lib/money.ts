/**
 * Valores são sempre tratados em centavos (inteiros).
 */

/** "1.234,56" (sem símbolo). */
export function formatAmountInput(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  const int = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = (abs % 100).toString().padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${int},${dec}`;
}

/** "R$ 1.234,56" ou "-R$ 1.234,56". */
export function formatBRL(cents: number): string {
  return `${cents < 0 ? "-" : ""}R$ ${formatAmountInput(Math.abs(cents))}`;
}

/**
 * Converte texto em centavos (com sinal). Aceita formato brasileiro
 * ("1.234,56", "12,5", "323") e também o americano usado em alguns
 * arquivos de banco ("1234.56", "1,234.56"). Retorna null se inválido.
 */
export function parseAmount(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/R\$/gi, "").replace(/[\s ]/g, "");
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (s.endsWith("-")) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let intPart: string;
  let decPart = "";

  if (lastComma >= 0 && lastDot >= 0) {
    const decSep = lastComma > lastDot ? "," : ".";
    const thouSep = decSep === "," ? "." : ",";
    const pieces = s.split(decSep);
    if (pieces.length !== 2) return null;
    const groups = pieces[0].split(thouSep);
    if (groups.slice(1).some((g) => g.length !== 3)) return null;
    intPart = groups.join("");
    decPart = pieces[1];
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    if (parts.length > 2) {
      if (parts.slice(1).some((p) => p.length !== 3)) return null;
      intPart = parts.join("");
    } else {
      intPart = parts[0];
      decPart = parts[1];
    }
  } else if (lastDot >= 0) {
    const parts = s.split(".");
    const looksLikeThousands =
      parts.length > 2 || (parts[1].length === 3 && parts[0] !== "" && parts[0] !== "0");
    if (looksLikeThousands) {
      if (parts.slice(1).some((p) => p.length !== 3)) return null;
      intPart = parts.join("");
    } else {
      intPart = parts[0];
      decPart = parts[1];
    }
  } else {
    intPart = s;
  }

  if (intPart === "") intPart = "0";
  if (!/^\d+$/.test(intPart) || !/^\d*$/.test(decPart)) return null;

  const d = (decPart + "000").slice(0, 3);
  const cents = Number(intPart) * 100 + Number(d.slice(0, 2)) + (Number(d[2]) >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/** Usado ao sair do campo: "323" -> "323,00", "12,5" -> "12,50". */
export function normalizeAmountInput(input: string): string {
  const cents = parseAmount(input);
  if (cents === null) return input;
  return formatAmountInput(Math.abs(cents));
}
