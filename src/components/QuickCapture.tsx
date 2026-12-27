"use client";

import { useState } from "react";
import { QuickEntry } from "./Categorize";
import { NewTask } from "./Tasks";

/** Uma entrada só na tela Hoje: anotar uma tarefa ou um gasto. */
export function QuickCapture({ today }: { today: string }) {
  const [mode, setMode] = useState<"tarefa" | "dinheiro">("tarefa");
  return (
    <section className="space-y-2" aria-label="Anotar rápido">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {(["tarefa", "dinheiro"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-lg py-2.5 text-sm font-semibold ${mode === m ? "bg-surface shadow-sm" : "text-muted"}`}
          >
            {m === "tarefa" ? "Anotar tarefa" : "Anotar gasto"}
          </button>
        ))}
      </div>
      {mode === "tarefa" ? <NewTask today={today} defaultToday /> : <QuickEntry />}
    </section>
  );
}
