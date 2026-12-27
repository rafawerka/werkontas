import { describe, expect, it } from "vitest";
import { billDates, cardStatus, dailyNotice, relativeDay, type CardInput } from "@/lib/card";
import { isSavingsMove } from "@/lib/categorize";
import { bankOf } from "@/lib/pluggy/banks";
import { matchExisting } from "@/lib/pluggy/match";

const base: CardInput = { closingDay: 28, dueDay: 5, today: "2026-12-25", charges: [], payments: [], known: [] };

describe("fatura do cartão", () => {
  it("fecha no mês anterior quando o vencimento vem antes no mês", () => {
    expect(billDates(28, 5, "2027-01")).toEqual({ start: "2026-11-28", closeDate: "2026-12-28", dueDate: "2027-01-05" });
    expect(billDates(3, 10, "2027-01")).toEqual({ start: "2026-12-03", closeDate: "2027-01-03", dueDate: "2027-01-10" });
    expect(billDates(31, 7, "2027-03")).toEqual({ start: "2027-01-31", closeDate: "2027-02-28", dueDate: "2027-03-07" });
  });

  it("separa a fatura aberta da fechada; o dia do fechamento já é da próxima", () => {
    const charges = [
      { date: "2026-11-27", cents: 10000 },
      { date: "2026-11-28", cents: 2000 },
      { date: "2026-12-20", cents: 3000 },
      { date: "2026-12-21", cents: -500 },
      { date: "2026-12-28", cents: 9999 },
    ];
    const s = cardStatus({ ...base, charges });
    expect(s.open).toMatchObject({ dueMonth: "2027-01", totalCents: 4500, closeDate: "2026-12-28" });
    expect(s.closed).toMatchObject({ dueMonth: "2026-12", totalCents: 10000, paid: false, remainingCents: 10000 });
    expect(cardStatus({ ...base, charges, today: "2026-12-28" }).closed).toMatchObject({ dueMonth: "2027-01", totalCents: 4500 });
  });

  it("desconta pagamentos e joga a sobra para a fatura aberta", () => {
    const charges = [{ date: "2026-11-20", cents: 10000 }, { date: "2026-12-10", cents: 8000 }];
    const pay = (cents: number) => cardStatus({ ...base, charges, payments: [{ date: "2026-12-04", cents }] });
    expect(pay(4000).closed).toMatchObject({ paid: false, remainingCents: 6000 });
    expect(pay(10000).closed).toMatchObject({ paid: true, remainingCents: 0 });
    expect(pay(13000).open.totalCents).toBe(5000);
  });

  it("usa o valor do banco e a marcação manual", () => {
    const info = { dueMonth: "2026-12", dueDate: "2026-12-07", totalCents: 12345, bankPaidCents: 0, paid: false };
    expect(cardStatus({ ...base, known: [info] }).closed).toMatchObject({
      dueDate: "2026-12-07", totalCents: 12345, paid: false, fromBank: true,
    });
    expect(cardStatus({ ...base, known: [{ ...info, paid: true }] }).closed.paid).toBe(true);
  });

  it("fatura zerada não precisa pagar", () => {
    expect(cardStatus(base).closed.paid).toBe(true);
  });
});

describe("aviso diário", () => {
  it("diz valor, fechamento e vencimento", () => {
    const status = cardStatus({ ...base, charges: [{ date: "2026-12-10", cents: 52340 }] });
    const notice = dailyNotice([{ name: "Nubank (crédito)", status }], [], base.today);
    expect(notice?.title.replace(/\u00a0/g, " ")).toBe("Fatura Nubank: R$ 523,40, nada a pagar hoje");
    expect(notice?.body).toBe("Nubank: fecha em 3 dias (28/12) e vence 05/01.");
  });

  it("avisa quando há fatura para pagar", () => {
    const status = cardStatus({ ...base, today: "2027-01-04", charges: [{ date: "2026-12-10", cents: 1000 }] });
    const notice = dailyNotice([{ name: "Nubank (crédito)", status }], [], "2027-01-04");
    expect(notice?.title).toContain("vence amanhã");
  });

  it("sem cartão nem contas não manda nada", () => {
    expect(dailyNotice([], [], base.today)).toBeNull();
    expect(relativeDay("2026-12-23", base.today)).toBe("há 2 dias");
  });
});

describe("ligação com o banco", () => {
  it("não duplica o que já foi anotado à mão", () => {
    const e = { kind: "despesa" as const, amountCents: 1000 };
    const m = matchExisting(
      [
        { ...e, externalId: "a", date: "2026-12-10" },
        { ...e, externalId: "b", date: "2026-12-11" },
        { ...e, externalId: "c", date: "2026-12-20" },
      ],
      [{ ...e, id: 1, date: "2026-12-11" }, { ...e, id: 2, date: "2026-12-15" }],
    );
    expect([...m]).toEqual([["b", 1]]);
  });

  it("reconhece o banco pelo código ou nome", () => {
    expect(bankOf("Conta corrente", "260/0001/123-4")).toBe("Nubank");
    expect(bankOf("Mercado Pago (débito)")).toBe("Mercado Pago");
    expect(bankOf("Conta corrente", "001/1/1")).toBeNull();
  });

  it("guardar no cofrinho não é gasto", () => {
    expect(isSavingsMove("Dinheiro reservado Viagem")).toBe(true);
    expect(isSavingsMove("Resgate de caixinha")).toBe(true);
    expect(isSavingsMove("Pix enviado Maria")).toBe(false);
    expect(isSavingsMove("Loja Cofrinho Feliz")).toBe(false);
  });
});
