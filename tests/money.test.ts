import { describe, expect, it } from "vitest";
import { formatAmountInput, formatBRL, normalizeAmountInput, parseAmount } from "@/lib/money";

describe("formatBRL", () => {
  it("formata no padrão brasileiro", () => {
    expect(formatBRL(123456)).toBe("R$ 1.234,56");
    expect(formatBRL(0)).toBe("R$ 0,00");
    expect(formatBRL(5)).toBe("R$ 0,05");
    expect(formatBRL(100000000)).toBe("R$ 1.000.000,00");
    expect(formatBRL(-2550)).toBe("-R$ 25,50");
  });

  it("formatAmountInput não leva símbolo", () => {
    expect(formatAmountInput(32300)).toBe("323,00");
  });
});

describe("normalizeAmountInput (ao sair do campo)", () => {
  it.each([
    ["323", "323,00"],
    ["12,5", "12,50"],
    ["12,50", "12,50"],
    ["0,5", "0,50"],
    [",5", "0,50"],
    ["1234", "1.234,00"],
    ["1.234", "1.234,00"],
    ["1.234,5", "1.234,50"],
    ["1234,567", "1.234,57"],
    ["12.5", "12,50"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeAmountInput(input)).toBe(expected);
  });

  it("mantém texto inválido como está", () => {
    expect(normalizeAmountInput("abc")).toBe("abc");
    expect(normalizeAmountInput("")).toBe("");
  });
});

describe("parseAmount", () => {
  it("lê valores brasileiros", () => {
    expect(parseAmount("R$ 1.234,56")).toBe(123456);
    expect(parseAmount("-45,90")).toBe(-4590);
    expect(parseAmount("(10,00)")).toBe(-1000);
    expect(parseAmount("10,00-")).toBe(-1000);
  });

  it("lê valores com ponto decimal (arquivos de banco)", () => {
    expect(parseAmount("1234.56")).toBe(123456);
    expect(parseAmount("-89.9")).toBe(-8990);
    expect(parseAmount("1,234.56")).toBe(123456);
    expect(parseAmount("0.500")).toBe(50);
  });

  it("rejeita entradas inválidas", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("1.23.4")).toBeNull();
    expect(parseAmount("1,2,3")).toBeNull();
  });
});
