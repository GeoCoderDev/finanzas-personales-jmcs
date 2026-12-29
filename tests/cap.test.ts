import { describe, expect, it } from "vitest";
import { capStatus, monthlyCap } from "@/lib/analytics";
import type { AppState } from "@/lib/types";

const base = (caps: Record<string, number> | undefined, txs: AppState["transactions"] = []): AppState => ({
  today: "2026-12-20", aiEnabled: false, goals: [], contributions: [], recurring: [], transactions: txs,
  categories: [{ id: 1, name: "Comida", type: "egreso", budget: null, isSavings: false, archived: false }],
  settings: { initialBalance: 0, smallExpense: 1000, dashboard: [], caps },
});
const tx = (date: string, amount: number) => ({ id: Math.random(), date, type: "egreso" as const, categoryId: 1, concept: "x", amount, note: "", tag: "planificado" as const, source: "manual" as const });

describe("tope mensual", () => {
  it("rige desde el mes definido hasta que otro lo cambie; 0 lo quita", () => {
    const s = base({ "2026-09": 240000, "2026-11": 300000, "2026-12": 0 });
    expect(monthlyCap(s, "2026-08")).toBeNull();
    expect(monthlyCap(s, "2026-10")?.cap).toBe(240000);
    expect(monthlyCap(s, "2026-11")?.cap).toBe(300000);
    expect(monthlyCap(s, "2026-12")).toBeNull();
  });
  it("sin caps definidos no hay estado", () => {
    expect(capStatus(base(undefined), "2026-12")).toBeNull();
  });
  it("calcula lo que queda y cuánto al día (incluyendo hoy)", () => {
    const s = base({ "2026-12": 240000 }, [tx("2026-12-05", 100000), tx("2026-11-30", 999999)]);
    const c = capStatus(s, "2026-12")!;
    expect(c.spent).toBe(100000);
    expect(c.left).toBe(140000);
    expect(c.daysLeft).toBe(12); // 20..31
    expect(c.perDay).toBe(Math.floor(140000 / 12));
  });
  it("si te pasas no hay monto por día", () => {
    const c = capStatus(base({ "2026-12": 50000 }, [tx("2026-12-05", 60000)]), "2026-12")!;
    expect(c.left).toBe(-10000);
    expect(c.perDay).toBeNull();
  });
  it("en meses pasados no calcula por día", () => {
    expect(capStatus(base({ "2026-10": 100000 }), "2026-10")!.perDay).toBeNull();
  });
});

import { canSpend, dailyAllowance } from "@/lib/analytics";
describe("presupuesto del día", () => {
  const s = base({ "2026-12": 240000 }, [tx("2026-12-05", 100000), tx("2026-12-20", 3000)]); // hoy = 20
  it("reparte lo que queda sin contar hoy entre los días restantes", () => {
    const d = dailyAllowance(s)!;
    expect(d.todaySpent).toBe(3000);
    expect(d.allowance).toBe(Math.floor((140000 - 3000 + 3000) / 12));
    expect(d.todayLeft).toBe(d.allowance - 3000);
  });
  it("avisa si un gasto pasa el día o el mes", () => {
    expect(canSpend(s, 1000)).toMatchObject({ overToday: false, overMonth: false });
    expect(canSpend(s, 20000)).toMatchObject({ overToday: true, overMonth: false });
    expect(canSpend(s, 200000)).toMatchObject({ overMonth: true });
  });
  it("sin tope no hay respuesta", () => {
    expect(canSpend(base({}), 1000)).toBeNull();
    expect(dailyAllowance(base(undefined))).toBeNull();
  });
});
