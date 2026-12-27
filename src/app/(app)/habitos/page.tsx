import { HabitsView } from "@/components/Habits";
import { getHabits } from "@/lib/life-queries";

export default async function HabitsPage() {
  return (
    <div className="space-y-4">
      <h1 className="page-title px-1">Hábitos</h1>
      <HabitsView habits={await getHabits()} />
    </div>
  );
}
