import { describe, expect, it } from "vitest";
import { categorize } from "@/lib/categorize";
import { importKeys, mapImportedRow } from "@/lib/import/map";
import { detectColumns, parseCsv, parseOfx, rowsFromCsv } from "@/lib/import/parse";

describe("categorize", () => {
  it.each([
    ["IFOOD *PIZZARIA", "Alimentação"],
    ["Uber *Trip", "Transporte"],
    ["Supermercado Bom Preço", "Mercado"],
    ["NETFLIX.COM", "Assinaturas"],
    ["Amazon Prime", "Assinaturas"],
    ["AMAZON MARKETPLACE", "Compras"],
    ["Mercado Livre", "Compras"],
    ["Drogaria São Paulo", "Saúde"],
    ["Tabacaria Central", "Cigarro"],
    ["Transferência qualquer", "Outros"],
  ])("%s -> %s", (desc, cat) => {
    expect(categorize(desc, "despesa")).toBe(cat);
  });

  it("não confunde Mercado Pago com mercado", () => {
    expect(categorize("Pagamento Mercado Pago", "despesa")).toBe("Outros");
  });
});

describe("CSV", () => {
  it("lê fatura do Nubank (positivo = compra)", () => {
    const csv = "date,title,amount\n2026-11-03,Ifood,45.90\n2026-11-05,Pagamento recebido,-500.00\n";
    const table = parseCsv(csv);
    const mapping = detectColumns(table);
    expect(mapping).toEqual({ headerRow: 0, date: 0, description: 1, amount: 2 });
    const { rows } = rowsFromCsv(table, mapping);
    expect(rows).toHaveLength(2);
    const mapped = rows.map((r) => mapImportedRow(r, { positiveIsExpense: true }));
    expect(mapped[0]).toMatchObject({ kind: "despesa", amountCents: 4590, category: "Alimentação" });
    expect(mapped[1]).toBeNull();
  });

  it("lê extrato com ponto e vírgula e formato brasileiro", () => {
    const csv = 'Data;Descrição;Valor\n03/11/2026;"Pix recebido; Fulano";1.250,00\n04/11/2026;Uber;-23,40\n';
    const table = parseCsv(csv);
    const { rows } = rowsFromCsv(table, detectColumns(table));
    expect(rows).toEqual([
      { date: "2026-11-03", description: "Pix recebido; Fulano", amountCents: 125000 },
      { date: "2026-11-04", description: "Uber", amountCents: -2340 },
    ]);
    expect(mapImportedRow(rows[1], { positiveIsExpense: false })?.kind).toBe("despesa");
  });

  it("acha o cabeçalho depois de linhas de resumo (Mercado Pago)", () => {
    const csv = [
      "INITIAL_BALANCE;CREDITS;DEBITS;FINAL_BALANCE",
      "100,00;50,00;-30,00;120,00",
      "",
      "RELEASE_DATE;TRANSACTION_TYPE;REFERENCE_ID;TRANSACTION_NET_AMOUNT;PARTIAL_BALANCE",
      "01-11-2026;Pagamento com QR Pix Padaria;123;-12,50;87,50",
    ].join("\n");
    const table = parseCsv(csv);
    const mapping = detectColumns(table);
    expect(mapping).toEqual({ headerRow: 2, date: 0, description: 1, amount: 3 });
    expect(rowsFromCsv(table, mapping).rows[0]).toEqual({
      date: "2026-11-01",
      description: "Pagamento com QR Pix Padaria",
      amountCents: -1250,
    });
  });

  it("detecta colunas sem cabeçalho", () => {
    const table = parseCsv("05/11/2026,Farmácia Popular,-30.00\n06/11/2026,Salário,3000.00\n");
    expect(detectColumns(table)).toEqual({ headerRow: -1, date: 0, description: 1, amount: 2 });
  });
});

describe("OFX", () => {
  const ofx = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261102120000[-3:BRT]<TRNAMT>-19.90<FITID>A1<MEMO>Spotify</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261105<TRNAMT>800.00<FITID>A2<MEMO>Bolsa permanencia</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

  it("lê transações", () => {
    expect(parseOfx(ofx)).toEqual([
      { date: "2026-11-02", amountCents: -1990, description: "Spotify", fitId: "A1" },
      { date: "2026-11-05", amountCents: 80000, description: "Bolsa permanencia", fitId: "A2" },
    ]);
  });

  it("mapeia categorias e chaves", () => {
    const rows = parseOfx(ofx);
    expect(mapImportedRow(rows[0], { positiveIsExpense: false })).toMatchObject({ kind: "despesa", category: "Assinaturas" });
    expect(mapImportedRow(rows[1], { positiveIsExpense: false })).toMatchObject({ kind: "receita", category: "Bolsa" });
    expect(importKeys(1, rows)).toEqual(["ofx:1:A1", "ofx:1:A2"]);
  });
});

describe("importKeys", () => {
  it("diferencia compras idênticas no mesmo dia", () => {
    const row = { date: "2026-11-01", description: "Café", amountCents: -500 };
    const [a, b] = importKeys(2, [row, row]);
    expect(a).not.toBe(b);
    expect(importKeys(2, [row, row])).toEqual([a, b]);
  });
});
