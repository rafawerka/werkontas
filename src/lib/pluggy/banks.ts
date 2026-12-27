import { normalizeText } from "../categorize";

export type Bank = "Nubank" | "Mercado Pago";

const CODES: Record<string, Bank> = { "260": "Nubank", "323": "Mercado Pago" };

/** Reconhece o banco pelo código (início do número da conta) ou pelo nome. */
export function bankOf(text: string, transferNumber?: string | null): Bank | null {
  const code = transferNumber?.trim().split(/\D/)[0];
  if (code && CODES[code]) return CODES[code];
  const name = normalizeText(text);
  if (/\bnubank\b|\bnu pagamentos\b|^nu\b/.test(name)) return "Nubank";
  if (/\bmercado ?pago\b/.test(name)) return "Mercado Pago";
  return null;
}
