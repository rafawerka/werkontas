import { GoalsView } from "@/components/Goals";
import { todayISO } from "@/lib/dates";
import { getGoals } from "@/lib/life-queries";

export default async function GoalsPage() {
  return (
    <div className="space-y-4">
      <h1 className="page-title px-1">Metas</h1>
      <GoalsView goals={await getGoals()} today={todayISO()} />
    </div>
  );
}
