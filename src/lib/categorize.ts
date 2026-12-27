import type { TxKind } from "./categories";

export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// A ordem importa: a primeira regra que casar vence.
const EXPENSE_RULES: [string, RegExp][] = [
  ["Assinaturas", /netflix|spotify|disney|hbo ?max|\bmax\.com|prime ?video|amazon ?prime|youtube ?premium|google ?(one|storage)|icloud|apple\.com|deezer|globoplay|paramount|crunchyroll|chatgpt|openai|anthropic|claude\.ai|microsoft ?365|adobe|canva|wellhub|gympass|smart ?fit|tinder|duolingo/],
  ["Cigarro", /tabacaria|cigarr|tabaco|souza cruz|marlboro|lucky strike|\bvape\b|\bpods?\b|charuto/],
  ["Compras", /mercado ?livre|mercadolivre|\bmeli\b|amazon|shopee|aliexpress|shein|magalu|magazine luiza|americanas|casas bahia|renner|riachuelo|\bc ?& ?a\b|\bzara\b|centauro|netshoes|kabum|leroy|decathlon|havaianas|nike|adidas|temu/],
  ["Alimentação", /ifood|\bifd\b|rappi|restaurante|lanchonete|padaria|panificadora|pizzaria|pizza|burger|mc ?donald|\bbk\b|subway|starbucks|\bcafe\b|cafeteria|acai|habib|outback|spoleto|giraffas|churrascaria|sushi|esfiha|pastel|\blanches?\b|food/],
  ["Mercado", /supermercado|\bmercado\b(?! ?(pago|livre))|mercearia|carrefour|assai|atacadao|atacadista|pao de acucar|hortifruti|sams club|\bdia\b|zaffari|savegnago|muffato|angeloni|sonda|\boba\b|sacolao|minimercado|emporio|\bbig\b|\bextra\b|condor|bistek|komprao|giassi|tenda atacado/],
  ["Transporte", /\buber\b|\b99 ?(app|pop|taxi|food)?\b|cabify|posto|shell|ipiranga|petrobras|br mania|combustivel|gasolina|estacionamento|sem parar|veloe|conectcar|\bmetro\b|cptm|bilhete unico|onibus|passagem|latam|\bgol\b|azul linhas|buser|blablacar|pedagio|\btop\b|recarga.*transporte|riocard/],
  ["Moradia", /aluguel|condominio|\benel\b|\blight\b|cemig|copel|sabesp|celpe|coelba|cosern|equatorial|energisa|neoenergia|energia|\bagua\b|saneamento|comgas|\bgas\b|internet|vivo fibra|claro ?net|oi fibra|iptu|imobiliaria|quinto ?andar/],
  ["Saúde", /farmacia|drogaria|droga ?raia|drogasil|pague menos|panvel|pacheco|hospital|clinica|laboratorio|consulta|unimed|amil|hapvida|sulamerica|bradesco saude|dentista|odonto|psicolog|medic|exame/],
  ["Lazer", /cinema|cinemark|ingresso|sympla|eventim|teatro|\bshow\b|steam|playstation|\bpsn\b|xbox|nintendo|\bbar\b|balada|boteco|parque|museu|clube/],
];

const INCOME_RULES: [string, RegExp][] = [
  ["Bolsa", /bolsa|cnpq|capes|fapesp|faperj|fapemig|prouni|auxilio estudantil|permanencia|pibic|monitoria/],
  ["Salário", /salario|folha de pagamento|\bfolha\b|proventos|vencimentos|pro labore|pagamento de salario/],
];

// Categorias enviadas pela Pluggy, usadas quando nenhuma palavra-chave casa.
const PLUGGY_CATEGORY_MAP: Record<string, string> = {
  "eating out": "Alimentação",
  "food delivery": "Alimentação",
  restaurants: "Alimentação",
  groceries: "Mercado",
  supermarkets: "Mercado",
  transportation: "Transporte",
  "taxi and ride-hailing": "Transporte",
  "gas stations": "Transporte",
  "public transportation": "Transporte",
  parking: "Transporte",
  housing: "Moradia",
  rent: "Moradia",
  utilities: "Moradia",
  electricity: "Moradia",
  water: "Moradia",
  internet: "Moradia",
  health: "Saúde",
  pharmacy: "Saúde",
  "healthcare": "Saúde",
  leisure: "Lazer",
  entertainment: "Lazer",
  shopping: "Compras",
  "online shopping": "Compras",
  clothing: "Compras",
  electronics: "Compras",
  "digital services": "Assinaturas",
  "video streaming": "Assinaturas",
  "music streaming": "Assinaturas",
  tobacco: "Cigarro",
};

export function categorize(description: string, kind: TxKind, providerCategory?: string | null): string {
  const text = normalizeText(description);
  const rules = kind === "receita" ? INCOME_RULES : EXPENSE_RULES;
  for (const [category, re] of rules) {
    if (re.test(text)) return category;
  }
  if (kind === "despesa" && providerCategory) {
    const mapped = PLUGGY_CATEGORY_MAP[providerCategory.toLowerCase()];
    if (mapped) return mapped;
  }
  if (kind === "receita" && providerCategory?.toLowerCase() === "salary") return "Salário";
  return "Outros";
}

/** Linhas de pagamento de fatura: ignoradas para não contar o gasto duas vezes. */
export function isBillPayment(description: string, providerCategory?: string | null): boolean {
  if (providerCategory && /credit card payment/i.test(providerCategory)) return true;
  const text = normalizeText(description);
  return /pagamento (de |da )?fatura|pagto\.? ?(de )?fatura|pgto\.? ?(de )?fatura|pag\.? fatura|pagamento recebido|pagamento (do |de )?cartao|fatura (do )?cartao|pagamento nubank|nubank fatura/.test(text);
}

/** Dinheiro que só mudou de lugar: da conta para o cofrinho/caixinha ou de volta. */
export function isSavingsMove(description: string): boolean {
  return /^(dinheiro (reservado|retirado|guardado)|(aplicacao|resgate|deposito|retirada|transferencia|valor|reserva)\b.*\b(cofrinhos?|caixinhas?|reservas?)\b)/.test(
    normalizeText(description),
  );
}
