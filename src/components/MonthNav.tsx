import Link from "next/link";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/dates";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

export function MonthNav({ month, basePath }: { month: string; basePath: string }) {
  const sep = basePath.includes("?") ? "&" : "?";
  const href = (m: string) => (m === currentMonth() ? basePath : `${basePath}${sep}mes=${m}`);
  return (
    <div className="flex items-center justify-between">
      <Link
        href={href(shiftMonth(month, -1))}
        className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2"
        aria-label="Mês anterior"
      >
        <ChevronLeftIcon />
      </Link>
      <span className="text-base font-semibold">{monthLabel(month)}</span>
      <Link
        href={href(shiftMonth(month, 1))}
        className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2"
        aria-label="Próximo mês"
      >
        <ChevronRightIcon />
      </Link>
    </div>
  );
}
