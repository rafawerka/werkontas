import { describe, expect, it } from "vitest";
import { mapPluggyTransaction, type PluggyTransaction } from "@/lib/pluggy/map";

const tx = (over: Partial<PluggyTransaction>): PluggyTransaction => ({
  id: "abc",
  description: "Compra",
  amount: -10,
  date: "2026-11-10T15:00:00.000Z",
  ...over,
});

describe("mapPluggyTransaction - conta corrente", () => {
  it("valor negativo é despesa", () => {
    const r = mapPluggyTransaction(tx({ amount: -52.3, description: "IFOOD *RESTAURANTE" }), "BANK");
    expect(r).toMatchObject({ kind: "despesa", amountCents: 5230, category: "Alimentação", externalId: "pluggy:abc" });
  });

  it("valor positivo é receita", () => {
    const r = mapPluggyTransaction(tx({ amount: 700, description: "PIX RECEBIDO BOLSA CNPQ" }), "BANK");
    expect(r).toMatchObject({ kind: "receita", amountCents: 70000, category: "Bolsa" });
  });

  it("ignora pagamento de fatura do cartão", () => {
    expect(mapPluggyTransaction(tx({ amount: -800, description: "Pagamento de fatura" }), "BANK")).toBeNull();
    expect(mapPluggyTransaction(tx({ amount: -800, category: "Credit card payment" }), "BANK")).toBeNull();
  });

  it("ignora valor zero", () => {
    expect(mapPluggyTransaction(tx({ amount: 0 }), "BANK")).toBeNull();
  });
});

describe("mapPluggyTransaction - cartão de crédito", () => {
  it("valor positivo é compra (despesa)", () => {
    const r = mapPluggyTransaction(tx({ amount: 25.9, type: "DEBIT", description: "UBER *TRIP" }), "CREDIT");
    expect(r).toMatchObject({ kind: "despesa", amountCents: 2590, category: "Transporte" });
  });

  it("compra com type CREDIT continua despesa (type não é confiável no cartão)", () => {
    // Exemplo da própria documentação: compra no cartão com amount 159.2 e type CREDIT.
    const r = mapPluggyTransaction(tx({ amount: 159.2, type: "CREDIT", description: "MERCADOLIVRE*2PRODUTOS" }), "CREDIT");
    expect(r).toMatchObject({ kind: "despesa", amountCents: 15920, category: "Compras" });
  });

  it("ignora pagamento recebido na fatura", () => {
    expect(
      mapPluggyTransaction(tx({ amount: -1200, type: "CREDIT", description: "Pagamento recebido" }), "CREDIT"),
    ).toBeNull();
  });

  it("estorno vira receita na conta do cartão", () => {
    const r = mapPluggyTransaction(tx({ amount: -40, type: "CREDIT", description: "Estorno Loja X" }), "CREDIT");
    expect(r).toMatchObject({ kind: "receita", amountCents: 4000 });
  });
});

describe("recebedor", () => {
  it("Pix enviado usa o CPF de quem recebeu", () => {
    const r = mapPluggyTransaction(
      tx({
        amount: -30,
        description: "PIX ENVIADO",
        paymentData: { receiver: { name: "MARIA SOUZA", documentNumber: { type: "CPF", value: "123.456.789-01" } } },
      }),
      "BANK",
    );
    expect(r).toMatchObject({ counterparty: "doc:12345678901", counterpartyLabel: "Maria Souza" });
  });

  it("Pix recebido usa quem pagou", () => {
    const r = mapPluggyTransaction(
      tx({
        amount: 100,
        paymentData: {
          payer: { name: "Fulano", documentNumber: { value: "98765432100" } },
          receiver: { name: "Eu", documentNumber: { value: "11122233344" } },
        },
      }),
      "BANK",
    );
    expect(r?.counterparty).toBe("doc:98765432100");
  });

  it("compra no cartão usa o CNPJ do estabelecimento", () => {
    const r = mapPluggyTransaction(
      tx({ amount: 40, type: "DEBIT", description: "PADARIA X", merchant: { name: "Padaria X", cnpj: "12345678000190" } }),
      "CREDIT",
    );
    expect(r?.counterparty).toBe("doc:12345678000190");
  });

  it("sem documento, usa o nome limpo da descrição", () => {
    expect(mapPluggyTransaction(tx({ description: "PIX ENVIADO - JOAO DA SILVA" }), "BANK")?.counterparty).toBe(
      "desc:joao da silva",
    );
  });
});

describe("nextCursor", () => {
  it("aceita cursor puro ou URL", async () => {
    // client.ts importa "server-only"; testamos só a função pura.
    const { nextCursor } = await import("@/lib/pluggy/cursor");
    expect(nextCursor(null)).toBeNull();
    expect(nextCursor("abc123")).toBe("abc123");
    expect(nextCursor("/v2/transactions?accountId=x&after=xyz")).toBe("xyz");
    expect(nextCursor("https://api.pluggy.ai/v2/transactions?after=k9")).toBe("k9");
  });
});

describe("datas", () => {
  it("converte para o fuso de São Paulo", () => {
    // 02:00 UTC do dia 11 ainda é dia 10 em São Paulo.
    expect(mapPluggyTransaction(tx({ date: "2026-11-11T02:00:00.000Z" }), "BANK")?.date).toBe("2026-11-10");
  });

  it("mantém datas sem horário", () => {
    expect(mapPluggyTransaction(tx({ date: "2026-11-11" }), "BANK")?.date).toBe("2026-11-11");
  });
});
