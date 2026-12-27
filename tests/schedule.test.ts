import { describe, expect, it } from "vitest";
import {
  addMonths,
  dailyAllowance,
  dateInMonth,
  habitStreak,
  monthGrid,
  nextOccurrence,
  occurrencesInRange,
  splitInstallments,
} from "@/lib/schedule";
import { csvCell, toCsv } from "@/lib/csv";

describe("datas", () => {
  it("ajusta o dia em meses curtos", () => {
    expect(dateInMonth("2027-02", 31)).toBe("2027-02-28");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("monta o calendário começando no domingo", () => {
    const grid = monthGrid("2026-12"); // 1º de dezembro de 2026 é terça
    expect(grid[0]).toEqual([null, null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });
});

describe("repetições", () => {
  it("a próxima tarefa cai sempre depois de hoje", () => {
    expect(nextOccurrence("2026-12-25", "diaria", "2026-12-25")).toBe("2026-12-26");
    expect(nextOccurrence("2026-12-01", "semanal", "2026-12-25")).toBe("2026-12-29");
    expect(nextOccurrence("2026-12-30", "semanal", "2026-12-25")).toBe("2027-01-06");
    expect(nextOccurrence("2026-01-31", "mensal", "2026-02-10")).toBe("2026-02-28");
    expect(nextOccurrence("2024-02-29", "anual", "2026-12-25")).toBe("2027-02-28");
  });

  it("evento mensal no dia 31 não escorrega depois de fevereiro", () => {
    expect(occurrencesInRange("2027-01-31", "mensal", "2027-02-01", "2027-04-01")).toEqual(["2027-02-28", "2027-03-31"]);
  });

  it("evento sem repetição só aparece no próprio mês", () => {
    expect(occurrencesInRange("2026-12-25", null, "2026-12-01", "2027-01-01")).toEqual(["2026-12-25"]);
    expect(occurrencesInRange("2026-12-25", null, "2027-01-01", "2027-02-01")).toEqual([]);
  });

  it("evento semanal antigo aparece nas semanas certas", () => {
    expect(occurrencesInRange("2020-01-01", "semanal", "2026-12-01", "2026-12-15")).toEqual(["2026-12-02", "2026-12-09"]);
  });
});

describe("parcelas", () => {
  it("a soma sempre dá o total", () => {
    expect(splitInstallments(30000, 6)).toEqual([5000, 5000, 5000, 5000, 5000, 5000]);
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
  });
});

describe("sequência de hábitos", () => {
  const today = "2026-12-25"; // sexta
  it("hoje pendente não zera", () => {
    expect(habitStreak(new Set(["2026-12-24", "2026-12-23"]), "0123456", today)).toBe(2);
    expect(habitStreak(new Set(["2026-12-25", "2026-12-24"]), "0123456", today)).toBe(2);
  });
  it("dia pulado zera", () => {
    expect(habitStreak(new Set(["2026-12-23"]), "0123456", today)).toBe(0);
  });
  it("fim de semana não conta para hábito de segunda a sexta", () => {
    const done = new Set(["2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]);
    expect(habitStreak(done, "12345", today)).toBe(5);
  });
  it("sem registros termina", () => {
    expect(habitStreak(new Set(), "1", today)).toBe(0);
  });
});

describe("quanto dá para gastar por dia", () => {
  it("desconta as contas fixas que faltam", () => {
    const r = dailyAllowance({
      incomeCents: 200000,
      expenseCents: 100000,
      pendingIncomeCents: 0,
      pendingExpenseCents: 30000,
      today: "2026-12-25",
    });
    expect(r).toEqual({ availableCents: 70000, daysLeft: 7, perDayCents: 10000 });
  });
  it("nunca sugere valor negativo", () => {
    const r = dailyAllowance({ incomeCents: 0, expenseCents: 5000, pendingIncomeCents: 0, pendingExpenseCents: 0, today: "2026-12-31" });
    expect(r).toEqual({ availableCents: -5000, daysLeft: 1, perDayCents: 0 });
  });
});

describe("csv", () => {
  it("protege separadores e fórmulas", () => {
    expect(csvCell('a;"b"')).toBe('"a;""b"""');
    expect(csvCell("=SOMA(A1)")).toBe("'=SOMA(A1)");
    expect(toCsv(["a", "b"], [["1", "2"]])).toBe("\uFEFFa;b\r\n1;2\r\n");
  });
});
