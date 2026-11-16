import type { TxKind } from "./categories";
import { categorize, normalizeText } from "./categorize";
import { parseAmount } from "./money";

export interface QuickEntry {
  kind: TxKind;
  amountCents: number;
  category: string;
  description: string;
  account: "debito" | "credito" | null;
}

// Palavras do dia a dia -> categoria. Verificadas antes das regras de estabelecimento.
const EXPENSE_WORDS: [string, RegExp][] = [
  ["Alimentação", /\b(comida|almoco|janta|jantar|lanche|cafe da manha|cafe|restaurante|ifood|delivery|pizza|hamburguer|marmita|salgado|acai|sorvete|doce)\b/],
  ["Mercado", /\b(mercado|supermercado|feira|compras do mes|hortifruti|acougue|padaria)\b/],
  ["Transporte", /\b(uber|99|taxi|onibus|metro|gasolina|combustivel|estacionamento|passagem|bus|transporte|corrida)\b/],
  ["Moradia", /\b(aluguel|condominio|luz|energia|agua|internet|gas|casa)\b/],
  ["Saúde", /\b(farmacia|remedio|medico|consulta|exame|dentista|academia|saude)\b/],
  ["Lazer", /\b(cinema|show|festa|bar|cerveja|role|jogo|viagem|lazer|balada)\b/],
  ["Compras", /\b(roupa|tenis|sapato|presente|eletronico|celular|compras|shopee|amazon|shein)\b/],
  ["Assinaturas", /\b(assinatura|netflix|spotify|streaming|mensalidade)\b/],
  ["Cigarro", /\b(cigarro|cigarros|tabaco|maco|pod|vape|seda)\b/],
];

const INCOME_WORDS: [string, RegExp][] = [
  ["Bolsa", /\b(bolsa|auxilio|faculdade|cnpq|capes)\b/],
  ["Salário", /\b(salario|pagamento do trabalho|holerite)\b/],
  ["Renda extra", /\b(freela|freelance|bico|extra|venda|vendi)\b/],
];

const INCOME_VERBS = /\b(recebi|ganhei|entrou|caiu|vendi)\b/;
// Palavras de ligação removidas da descrição.
const FILLER = /\b(gastei|paguei|comprei|recebi|ganhei|entrou|caiu|reais|real|rs|r\$|com|no|na|nos|nas|de|do|da|em|pra|para|pro|um|uma|o|a|os|as|hoje|ontem|cartao|credito|debito|nubank|mercado pago|pix)\b/g;

/** Interpreta frases como "gastei 50 com comida" ou "recebi 700 da bolsa". */
export function parseQuickEntry(text: string): QuickEntry | null {
  const amountMatch = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i);
  if (!amountMatch) return null;
  const amountCents = parseAmount(amountMatch[1]);
  if (!amountCents || amountCents <= 0) return null;

  const norm = normalizeText(text);
  const kind: TxKind = INCOME_VERBS.test(norm) ? "receita" : "despesa";

  let category: string | undefined;
  for (const [cat, re] of kind === "receita" ? INCOME_WORDS : EXPENSE_WORDS) {
    if (re.test(norm)) {
      category = cat;
      break;
    }
  }

  const rest = normalizeText(text.replace(amountMatch[0], " "))
    .replace(FILLER, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  category ??= rest ? categorize(rest, kind) : "Outros";

  const original = text.replace(amountMatch[0], " ").replace(/\s+/g, " ").trim();
  const description = rest ? capitalize(pickWords(original, rest)) : category;

  let account: QuickEntry["account"] = null;
  if (/\b(credito|cartao|nubank)\b/.test(norm)) account = "credito";
  else if (/\b(debito|pix|mercado pago)\b/.test(norm)) account = "debito";

  return { kind, amountCents, category, description: description.slice(0, 200), account };
}

/** Recupera as palavras de `rest` com acentos, a partir do texto original. */
function pickWords(original: string, rest: string): string {
  const wanted = new Set(rest.split(" "));
  const words = original
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}]/gu, ""))
    .filter((w) => w && wanted.has(normalizeText(w)));
  return words.length ? words.join(" ") : rest;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
