import { CounterpartyList, KindTabs, QuickEntry, RulesList } from "@/components/Categorize";
import { MonthNav } from "@/components/MonthNav";
import { parseMonth } from "@/lib/dates";
import { getCounterpartyGroups, listRules } from "@/lib/queries";

export default async function CategorizePage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; tipo?: string }>;
}) {
  const params = await searchParams;
  const month = parseMonth(params.mes);
  const kind = params.tipo === "receita" ? "receita" : "despesa";
  const [groups, rules] = await Promise.all([getCounterpartyGroups(month, kind), listRules()]);

  return (
    <div className="space-y-5">
      <QuickEntry />

      <section className="space-y-3">
        <MonthNav month={month} basePath={kind === "receita" ? "/categorizar?tipo=receita" : "/categorizar"} />
        <KindTabs kind={kind} month={params.mes ? month : null} />
        <CounterpartyList key={`${month}-${kind}`} groups={groups} kind={kind} />
      </section>

      <section className="space-y-2">
        <h2 className="px-1 text-sm font-semibold text-muted">Regras automáticas</h2>
        <RulesList rules={rules} />
      </section>
    </div>
  );
}
