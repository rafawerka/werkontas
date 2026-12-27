import { toCsv, csvCell } from "@/lib/csv";
import { todayISO } from "@/lib/dates";
import { formatAmountInput } from "@/lib/money";
import { searchTransactions } from "@/lib/queries";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Todos os lançamentos em CSV. O proxy já barra quem não entrou; aqui confere de novo. */
export async function GET() {
  await requireSession();
  const rows = await searchTransactions({ text: "", category: "", accountId: null });
  const csv = toCsv(
    ["Data", "Descrição", "Categoria", "Conta", "Tipo", "Valor", "Parcela"],
    rows.map((t) => [
      t.date.split("-").reverse().join("/"),
      csvCell(t.description),
      csvCell(t.category),
      csvCell(t.accountName),
      t.kind === "receita" ? "Receita" : "Despesa",
      // Número puro, com sinal, para a planilha conseguir somar.
      formatAmountInput(t.kind === "receita" ? t.amountCents : -t.amountCents).replace(/\./g, ""),
      t.installmentTotal ? `${t.installmentNumber} de ${t.installmentTotal}` : "",
    ]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="werkontas-${todayISO()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
