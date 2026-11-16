import { describe, expect, it } from "vitest";
import { counterpartyFromDescription, counterpartyFromDocument } from "@/lib/counterparty";
import { parseQuickEntry } from "@/lib/quick-entry";

describe("counterpartyFromDescription", () => {
  it.each([
    ["PIX ENVIADO - JOAO DA SILVA", "desc:joao da silva", "Joao Da Silva"],
    ["Pix enviado para Maria Souza", "desc:maria souza", "Maria Souza"],
    ["Transferência enviada pelo Pix - Lanchonete Bom Gosto", "desc:lanchonete bom gosto", "Lanchonete Bom Gosto"],
    ["Pagamento com QR Pix Padaria Central", "desc:padaria central", "Padaria Central"],
    ["UBER *TRIP 8H2K", "desc:uber trip", "Uber Trip"],
    ["Compra no débito - Mercadinho 123", "desc:mercadinho", "Mercadinho"],
  ])("%s", (description, key, label) => {
    expect(counterpartyFromDescription(description)).toEqual({ key, label });
  });

  it("mesmo recebedor gera a mesma chave em lançamentos diferentes", () => {
    const a = counterpartyFromDescription("PIX ENVIADO - JOAO DA SILVA");
    const b = counterpartyFromDescription("Pix enviado João da Silva");
    expect(a.key).toBe(b.key);
  });

  it("não fica vazio quando só há números", () => {
    expect(counterpartyFromDescription("123456").key).toBe("desc:123456");
  });
});

describe("counterpartyFromDocument", () => {
  it("usa o CNPJ ou CPF como chave", () => {
    expect(counterpartyFromDocument("12.345.678/0001-90", "PADARIA X LTDA")).toEqual({
      key: "doc:12345678000190",
      label: "Padaria X Ltda",
    });
    expect(counterpartyFromDocument("123.456.789-01", null)?.key).toBe("doc:12345678901");
  });

  it("ignora documento inválido", () => {
    expect(counterpartyFromDocument("123", "X")).toBeNull();
  });
});

describe("parseQuickEntry", () => {
  it("gastei 50 reais com comida", () => {
    expect(parseQuickEntry("gastei 50 reais com comida")).toEqual({
      kind: "despesa",
      amountCents: 5000,
      category: "Alimentação",
      description: "Comida",
      account: null,
    });
  });

  it("entende centavos e cartão", () => {
    expect(parseQuickEntry("paguei 23,90 de uber no cartão")).toMatchObject({
      kind: "despesa",
      amountCents: 2390,
      category: "Transporte",
      account: "credito",
    });
  });

  it("recebi 700 da bolsa", () => {
    expect(parseQuickEntry("recebi 700 da bolsa")).toMatchObject({ kind: "receita", amountCents: 70000, category: "Bolsa" });
  });

  it("usa as regras de estabelecimento quando não há palavra conhecida", () => {
    expect(parseQuickEntry("35 na drogasil")).toMatchObject({ category: "Saúde", description: "Drogasil" });
  });

  it("mantém acentos na descrição", () => {
    expect(parseQuickEntry("gastei 18 no almoço")?.description).toBe("Almoço");
  });

  it("sem valor não interpreta", () => {
    expect(parseQuickEntry("comida")).toBeNull();
  });

  it("valor com milhar", () => {
    expect(parseQuickEntry("paguei 1.200 de aluguel")).toMatchObject({ amountCents: 120000, category: "Moradia" });
  });
});
