import { normalizeText } from "./categorize";

/**
 * "Para quem foi" (ou "de quem veio") um lançamento. A chave agrupa
 * lançamentos do mesmo recebedor e é usada pelas regras de categoria.
 */
export interface Counterparty {
  key: string;
  label: string;
}

// Prefixos que os bancos colocam antes do nome do recebedor.
const PREFIXES = [
  /^transfer[eê]ncia (enviada|recebida)( pelo pix)?/i,
  /^pix (enviado|recebido|transf\.?|transferencia)?/i,
  /^pagamento (com|via) (qr )?(code )?pix/i,
  /^pagamento (de )?boleto/i,
  /^pagamento (efetuado|recebido)?/i,
  /^compra (no|com cart[aã]o de)? ?(d[eé]bito|cr[eé]dito)?/i,
  /^(transf|ted|doc)\b/i,
  /^(para|de)\b/i,
];

function stripPrefixes(text: string): string {
  let s = text.replace(/[-–—:|]/g, " ").replace(/\s+/g, " ").trim();
  for (let changed = true; changed; ) {
    changed = false;
    for (const re of PREFIXES) {
      const next = s.replace(re, "").trim();
      if (next !== s && next.length > 0) {
        s = next;
        changed = true;
      }
    }
  }
  return s;
}

/** Remove códigos, números e símbolos: "UBER *TRIP 8H2K" -> "uber trip". */
function cleanTokens(text: string): string[] {
  return text
    .split(/[\s*/\\.,;()#]+/)
    .filter((t) => t && !/\d/.test(t));
}

export function counterpartyFromDescription(description: string): Counterparty {
  const stripped = stripPrefixes(description);
  const tokens = cleanTokens(stripped);
  const key = normalizeText(tokens.join(" ")).slice(0, 60);
  const label = tokens.join(" ").slice(0, 60);
  if (!key) {
    const fallback = normalizeText(description).slice(0, 60) || "sem descricao";
    return { key: `desc:${fallback}`, label: description.slice(0, 60) || "Sem descrição" };
  }
  return { key: `desc:${key}`, label: titleCase(label) };
}

/** Chave por documento (CPF/CNPJ), quando o banco informa. */
export function counterpartyFromDocument(document: string, name?: string | null): Counterparty | null {
  const digits = document.replace(/\D/g, "");
  if (digits.length !== 11 && digits.length !== 14) return null;
  return { key: `doc:${digits}`, label: name ? titleCase(name.slice(0, 60)) : formatDocument(digits) };
}

function formatDocument(digits: string): string {
  return digits.length === 14
    ? digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")
    : `CPF ***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
}

function titleCase(text: string): string {
  const lower = text.toLowerCase();
  // Só ajusta textos todos em maiúsculas ou minúsculas; mantém nomes já formatados.
  if (text !== text.toUpperCase() && text !== lower) return text;
  return lower.replace(/(^|\s)(\p{L})/gu, (_, sp: string, ch: string) => sp + ch.toUpperCase());
}
