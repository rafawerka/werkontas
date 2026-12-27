import type { TxKind } from "../categories";
import { categorize, isBillPayment, isSavingsMove } from "../categorize";
import { counterpartyFromDescription, counterpartyFromDocument, type Counterparty } from "../counterparty";
import { toLocalDate } from "../dates";

interface PluggyParty {
  name?: string | null;
  documentNumber?: { type?: string | null; value?: string | null } | null;
}

/** Campos usados de uma transação da API da Pluggy. */
export interface PluggyTransaction {
  id: string;
  description: string;
  amount: number;
  date: string;
  type?: "DEBIT" | "CREDIT" | null;
  category?: string | null;
  status?: string | null;
  merchant?: { name?: string | null; businessName?: string | null; cnpj?: string | null } | null;
  paymentData?: { payer?: PluggyParty | null; receiver?: PluggyParty | null; paymentMethod?: string | null } | null;
}

/** BANK = conta corrente/pagamento, CREDIT = cartão de crédito. */
export type PluggyAccountType = "BANK" | "CREDIT" | (string & {});

export interface MappedTransaction {
  externalId: string;
  kind: TxKind;
  amountCents: number;
  description: string;
  category: string;
  date: string;
  counterparty: string;
  counterpartyLabel: string;
}

/** Recebedor (despesa) ou pagador (receita): documento quando houver, senão a descrição. */
export function pluggyCounterparty(tx: PluggyTransaction, kind: TxKind): Counterparty {
  const party = kind === "despesa" ? tx.paymentData?.receiver : tx.paymentData?.payer;
  const fromParty = party?.documentNumber?.value
    ? counterpartyFromDocument(party.documentNumber.value, party.name)
    : null;
  if (fromParty) return fromParty;
  const merchantName = tx.merchant?.name || tx.merchant?.businessName;
  const fromMerchant = tx.merchant?.cnpj ? counterpartyFromDocument(tx.merchant.cnpj, merchantName) : null;
  if (fromMerchant) return fromMerchant;
  return counterpartyFromDescription(party?.name || merchantName || tx.description);
}

/**
 * Regras:
 * - Conta corrente: valor negativo = despesa, positivo = receita.
 * - Cartão de crédito (doc. da Pluggy): valor positivo = compra (despesa),
 *   negativo = pagamento/estorno. O campo `type` não é confiável em cartões.
 *   Estornos (negativos que não são pagamento de fatura) = receita no cartão.
 * - Dinheiro indo e voltando de cofrinhos/caixinhas é ignorado.
 * - Pagamentos de fatura são ignorados nos dois lados para não contar duas vezes.
 */
export function mapPluggyTransaction(
  tx: PluggyTransaction,
  accountType: PluggyAccountType,
): MappedTransaction | null {
  const amountCents = Math.round(Math.abs(tx.amount) * 100);
  if (!amountCents) return null;
  if (isBillPayment(tx.description, tx.category)) return null;
  // Guardar no cofrinho não é gasto, e tirar de lá não é receita.
  if (accountType !== "CREDIT" && isSavingsMove(tx.description)) return null;

  let kind: TxKind;
  if (accountType === "CREDIT") {
    kind = tx.amount > 0 ? "despesa" : "receita";
  } else {
    kind = tx.amount < 0 ? "despesa" : "receita";
  }

  const description = tx.description.trim() || "Sem descrição";
  const party = pluggyCounterparty({ ...tx, description }, kind);
  return {
    externalId: `pluggy:${tx.id}`,
    kind,
    amountCents,
    description,
    category: categorize(description, kind, tx.category),
    date: toLocalDate(tx.date),
    counterparty: party.key,
    counterpartyLabel: party.label,
  };
}
