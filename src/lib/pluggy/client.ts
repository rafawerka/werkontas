import "server-only";
import { normalizeText } from "../categorize";
import { nextCursor } from "./cursor";
import type { PluggyAccountType, PluggyTransaction } from "./map";

const BASE_URL = "https://api.pluggy.ai";

export function isPluggyConfigured(): boolean {
  return Boolean(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET);
}

let cachedKey: { value: string; expiresAt: number } | null = null;

async function getApiKey(): Promise<string> {
  if (cachedKey && cachedKey.expiresAt > Date.now()) return cachedKey.value;
  if (!isPluggyConfigured()) throw new Error("PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET não configurados.");
  const res = await fetch(`${BASE_URL}/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: process.env.PLUGGY_CLIENT_ID,
      clientSecret: process.env.PLUGGY_CLIENT_SECRET,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Falha ao autenticar na Pluggy (${res.status}).`);
  const { apiKey } = (await res.json()) as { apiKey: string };
  // A API key vale 2 horas; renovamos antes.
  cachedKey = { value: apiKey, expiresAt: Date.now() + 100 * 60 * 1000 };
  return apiKey;
}

async function pluggyFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": await getApiKey(),
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Pluggy ${init.method ?? "GET"} ${path.split("?")[0]} falhou (${res.status}): ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export async function createConnectToken(itemId?: string): Promise<string> {
  const { accessToken } = await pluggyFetch<{ accessToken: string }>("/connect_token", {
    method: "POST",
    body: JSON.stringify(itemId ? { itemId } : {}),
  });
  return accessToken;
}

/** Id do conector MeuPluggy (ou o definido em PLUGGY_CONNECTOR_ID). */
export async function getMeuPluggyConnectorId(): Promise<number | null> {
  const fromEnv = Number(process.env.PLUGGY_CONNECTOR_ID);
  if (fromEnv) return fromEnv;
  const { results } = await pluggyFetch<{ results: { id: number; name: string }[] }>(
    "/connectors?name=MeuPluggy",
  );
  const match = results.find((c) => normalizeText(c.name).replace(/\s/g, "").includes("meupluggy"));
  return match?.id ?? null;
}

export interface PluggyItemInfo {
  id: string;
  status: string;
  connector: { id: number; name: string };
}

export function getItem(itemId: string): Promise<PluggyItemInfo> {
  return pluggyFetch<PluggyItemInfo>(`/items/${encodeURIComponent(itemId)}`);
}

export interface PluggyAccount {
  id: string;
  type: PluggyAccountType;
  name: string;
  marketingName?: string | null;
  balance?: number | null;
  bankData?: {
    /** "260/0001/12345-6": o começo é o código do banco. */
    transferNumber?: string | null;
    /** Cofrinhos e reservas. Não está na documentação da Pluggy; vem à parte do saldo. */
    reservedBalances?:
      | {
          identification?: string | null;
          name?: string | null;
          availableAmounts?: { amount: number; currencyCode?: string | null }[] | null;
        }[]
      | null;
  } | null;
  creditData?: {
    balanceCloseDate?: string | null;
    balanceDueDate?: string | null;
    creditLimit?: number | null;
    availableCreditLimit?: number | null;
  } | null;
}

export async function listAccounts(itemId: string): Promise<PluggyAccount[]> {
  const { results } = await pluggyFetch<{ results: PluggyAccount[] }>(
    `/accounts?itemId=${encodeURIComponent(itemId)}`,
  );
  return results;
}

export interface PluggyBill {
  id: string;
  dueDate: string;
  billClosingDate?: string | null;
  totalAmount: number;
  minimumPaymentAmount?: number | null;
  payments?: { amount: number }[] | null;
}

export async function listCardBills(accountId: string): Promise<PluggyBill[]> {
  const { results } = await pluggyFetch<{ results: PluggyBill[] }>(`/bills?accountId=${encodeURIComponent(accountId)}`);
  return results;
}

export interface PluggyInvestment {
  id: string;
  name: string;
  balance: number;
  currencyCode?: string | null;
  status?: string | null;
}

export async function listInvestments(itemId: string): Promise<PluggyInvestment[]> {
  const { results } = await pluggyFetch<{ results: PluggyInvestment[] }>(
    `/investments?itemId=${encodeURIComponent(itemId)}`,
  );
  return results;
}

/** Usa /v2/transactions (paginação por cursor); o /transactions antigo sai do ar em 2027. */
export async function listTransactions(accountId: string, from: string, to: string): Promise<PluggyTransaction[]> {
  const all: PluggyTransaction[] = [];
  let after: string | null = null;
  for (let i = 0; i < 200; i++) {
    const params = new URLSearchParams({ accountId, dateFrom: from, dateTo: to });
    if (after) params.set("after", after);
    const data = await pluggyFetch<{ results: PluggyTransaction[]; next: string | null }>(`/v2/transactions?${params}`);
    all.push(...data.results);
    after = nextCursor(data.next);
    if (!after || data.results.length === 0) break;
  }
  return all;
}
