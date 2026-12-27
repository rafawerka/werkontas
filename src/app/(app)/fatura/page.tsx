import { CardPanel } from "@/components/CardBills";
import { Notifications } from "@/components/Notifications";
import { getCards } from "@/lib/card-queries";
import { todayISO } from "@/lib/dates";

export default async function CardPage() {
  const cards = await getCards();
  const today = todayISO();
  return (
    <div className="space-y-6">
      <h1 className="page-title px-1">Fatura</h1>
      {cards.length === 0 && <p className="card p-4 text-sm text-muted">Nenhum cartão de crédito nas suas contas.</p>}
      {cards.map((c) => (
        <CardPanel key={c.id} card={c} today={today} />
      ))}
      <section className="space-y-2.5">
        <h2 className="section-title">Aviso diário no celular</h2>
        <Notifications />
      </section>
    </div>
  );
}
