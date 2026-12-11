import { describe, expect, it } from "vitest";
import { balances, insights, projection, suggestedFixed } from "@/lib/analytics";
import { toDrafts } from "@/lib/capture";
import { knownConcepts, matchConcept } from "@/lib/concepts";
import { todayIn, toCents } from "@/lib/format";
import { parseRows } from "@/lib/import";
import type { AppState, Category, Tx } from "@/lib/types";

const cats: Category[] = [
  { id: 1, name: "Sueldo", type: "ingreso", budget: null, isSavings: false, archived: false },
  { id: 2, name: "Comida", type: "egreso", budget: 10000, isSavings: false, archived: false },
  { id: 3, name: "Pasajes", type: "egreso", budget: null, isSavings: false, archived: false },
  { id: 4, name: "Ahorro", type: "egreso", budget: null, isSavings: true, archived: false },
  { id: 5, name: "Gastos", type: "egreso", budget: null, isSavings: false, archived: false },
];
let n = 0;
const t = (date: string, concept: string, amount: number, categoryId = 2, type: Tx["type"] = "egreso"): Tx =>
  ({ id: ++n, date, type, categoryId, concept, amount, note: "", tag: "planificado", source: "manual" });
const history = [
  t("2026-11-05", "Emoliente", 400), t("2026-11-06", "Emoliente", 300), t("2026-11-07", "Pan", 330),
  t("2026-11-08", "Pan Bimbo", 1250), t("2026-11-09", "Almuerzo BCP", 1430), t("2026-11-10", "Almuerzo Calle", 1500),
  t("2026-11-11", "Mototaxi", 300, 3), t("2026-11-12", "Caldo de Gallina", 1200),
];
const known = knownConcepts(history);
const match = (s: string) => matchConcept(s, "egreso", null, known);

describe("conceptos", () => {
  it("reutiliza el concepto existente", () => {
    for (const s of ["emoliente", "Emolientes", "2 vasos de emoliente", "vaso de emoliente", "emolinte"]) expect(match(s)?.concept, s).toBe("Emoliente");
    expect(match("mototaxi al trabajo")?.concept).toBe("Mototaxi");
    expect(match("pan bimbo")?.concept).toBe("Pan Bimbo");
    expect(match("caldo gallina")?.concept).toBe("Caldo de Gallina");
  });
  it("no mezcla cosas distintas", () => {
    for (const s of ["micro", "café", "pan con chicharrón", "gaseosa"]) expect(match(s), s).toBeNull();
  });
  it("avisa cuando hay varias opciones", () => expect(match("almuerzo")?.ambiguous).toBe(true));
});

describe("borradores de la IA", () => {
  const item = { date: "2026-12-08", type: "egreso", category: "Comida", concept: "2 vasos de emoliente", amount: 8, note: "", tag: "planificado", confidence: 0.95, doubt: "" };
  const ctx = { today: "2026-12-08", categories: cats, known, transactions: history };
  it("usa el concepto conocido y guarda el detalle en la nota", () => {
    const [d] = toDrafts([item], ctx);
    expect(d).toMatchObject({ concept: "Emoliente", amount: 800, categoryId: 2, note: "2 vasos de emoliente", doubt: "", matched: true });
  });
  it("marca dudas: sin monto, categoría inventada, fecha futura", () => {
    const [d] = toDrafts([{ ...item, concept: "cosa", category: "Nada", amount: 0, date: "2027-01-01" }], ctx);
    expect(d.doubt).toContain("Falta el monto");
    expect(d.doubt).toContain("categoría");
    expect(d.doubt).toContain("fecha");
    expect(d.categoryId).toBe(5);
    expect(d.date).toBe("2026-12-08");
  });
  it("pide confirmar una coincidencia parcial", () => {
    const [d] = toDrafts([{ ...item, concept: "Pan integral" }], ctx);
    expect(d.concept).toBe("Pan");
    expect(d.doubt).toContain('escribe "Pan integral"');
  });
  it("no une un concepto general con uno más específico (mínima repetición)", () => {
    const [d] = toDrafts([{ ...item, concept: "Almuerzo" }], ctx);
    expect(d.concept).toBe("Almuerzo");
    expect(d.matched).toBe(false);
    expect(d.doubt).toContain("Parecido a");
  });
  it("una bolsa no se confunde con lo que lleva dentro", () => {
    const withPaper = knownConcepts([...history, t("2026-11-13", "Papel", 500, 5), t("2026-11-14", "Bolsas de papel", 300, 5)]);
    const c = { ...ctx, known: withPaper, transactions: history };
    expect(matchConcept("bolsas de basura", "egreso", 5, withPaper)).toBeNull();
    const [d] = toDrafts([{ ...item, concept: "Bolsas", original: "bolsas de basura", category: "Gastos" }], c);
    expect(d.concept).toBe("Bolsas");
    expect(d.note).toBe("bolsas de basura");
  });
  it("avisa cuando la IA reutiliza un concepto sin parecido de nombre", () => {
    const withPaper = knownConcepts([...history, t("2026-11-13", "Papel", 500, 5)]);
    const [d] = toDrafts([{ ...item, concept: "Papel", original: "bolsas de basura", category: "Gastos" }], { ...ctx, known: withPaper });
    expect(d.concept).toBe("Papel");
    expect(d.doubt).toContain('Dijiste "bolsas de basura"');
  });
  it("pide generalizar un concepto nuevo demasiado específico", () => {
    const [d] = toDrafts([{ ...item, concept: "Bolsas grandes negras resistentes", original: "bolsas", category: "Gastos" }], ctx);
    expect(d.doubt).toContain("más general");
  });
  it("detecta duplicados", () => expect(toDrafts([{ ...item, concept: "Pan", amount: 3.3, date: "2026-11-07" }], ctx)[0].duplicate).toBe(true));
});

describe("importación", () => {
  it("lee el formato del Excel", () => {
    const r = parseRows([
      ["Fecha", "Mes", "Tipo", "Categoria", "Concepto", "Presupuesto", "Monto"],
      [new Date("2026-12-02T00:00:00Z"), "Diciembre", "Egreso", "Pasajes", "Mototaxi", 3, 3],
      ["7/12/2026", "Diciembre", "Ingreso", "Sueldo", "Gratificacion", "S/ 600.00", "S/ 1,600.00"],
      ["31/02/2026", "", "Egreso", "Comida", "Pan", 1, 1],
      [null, null, null, null, null, null, null],
    ])!;
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ date: "2026-12-02", type: "egreso", amount: 300 });
    expect(r.rows[1]).toMatchObject({ date: "2026-12-07", type: "ingreso", amount: 160000 });
    expect(r.errors).toEqual(["Fila 4: fecha no válida"]);
  });
  it("ignora arrastres y detecta retiros de ahorro", () => {
    const r = parseRows([
      ["Fecha", "Mes", "Tipo", "Categoria", "Concepto", "Presupuesto", "Monto"],
      ["1/12/2026", "", "Ingreso", "Sueldo", "Sobrante mes de Noviembre", 1, 17036.81],
      ["1/08/2026", "", "Ingreso", "Sueldo", "Sobrante Mes de Julio", 1, 5],
      ["1/06/2026", "", "Ingreso", "Sueldo", "Ingresos Sobrantes 2025", 9000, 9000],
      ["1/06/2026", "", "Ingreso", "Sueldo", "Sueldo Restante Acumulado 2026", 8260, 8260],
      ["27/11/2026", "", "Ingreso", "Otros", "Recuperacion Ahorro", 2000, 2000],
      ["26/06/2026", "", "Ingreso", "Sueldo", "Sueldo BCP", 4800, 4800],
    ])!;
    expect(r.ignored).toHaveLength(4);
    expect(r.rows.map((x) => [x.concept, x.category])).toEqual([["Recuperacion Ahorro", "Retiro de Ahorro"], ["Sueldo BCP", "Sueldo"]]);
  });
});

describe("retiro de ahorro", () => {
  it("pasa dinero del ahorro al libre sin ser ingreso ni cambiar el total", () => {
    const withdrawal: Category = { id: 6, name: "Retiro de Ahorro", type: "ingreso", budget: null, isSavings: true, archived: false };
    const base = { today: "2026-12-08", aiEnabled: false, categories: [...cats, withdrawal], goals: [], contributions: [], recurring: [], settings: { initialBalance: 0, smallExpense: 1000, dashboard: [] } };
    const a: AppState = { ...base, transactions: [t("2026-08-21", "Ahorro", 1600000, 4)] };
    const b: AppState = { ...base, transactions: [...a.transactions, t("2026-11-27", "Recuperacion Ahorro", 200000, 6, "ingreso")] };
    expect(balances(a, "2026-12")).toMatchObject({ total: 0, saved: 1600000, available: -1600000 });
    expect(balances(b, "2026-12")).toMatchObject({ total: 0, saved: 1400000, available: -1400000 });
    expect(insights(b, "2026-11").length).toBe(0);
  });
});

describe("cálculos", () => {
  const state: AppState = {
    today: "2026-12-08", aiEnabled: false, categories: cats,
    transactions: [t("2026-11-01", "Sueldo", 100000, 1, "ingreso"), t("2026-11-02", "Alquiler", 30000, 5), t("2026-12-02", "Alquiler", 30000, 5),
      t("2026-10-02", "Alquiler", 30000, 5), t("2026-09-02", "Alquiler", 30000, 5), t("2026-12-03", "Ahorro mensual", 10000, 4), t("2026-12-04", "Cena", 11000)],
    goals: [], contributions: [{ id: 1, goalId: 1, date: "2026-12-01", amount: 5000 }], recurring: [],
    settings: { initialBalance: 100000, smallExpense: 1000, dashboard: [] },
  };
  it("saldo acumulado: el ahorro no es gasto, pero no está disponible", () => {
    expect(balances(state, "2026-12")).toMatchObject({ total: 200000 - 131000, saved: 15000, assigned: 15000, available: 54000 });
  });
  it("alerta presupuesto excedido", () => expect(insights(state, "2026-12")[0].title).toBe("Te pasaste en Comida"));
  it("sugiere pagos fijos", () => expect(suggestedFixed(state)[0]).toMatchObject({ concept: "Alquiler", day: 2 }));
  it("proyecta solo el mes en curso", () => {
    expect(projection(state, "2026-11")).toBeNull();
    expect(projection(state, "2026-12")!).toBeGreaterThanOrEqual(41000);
  });
  it("fecha según Lima y montos", () => {
    expect(todayIn("America/Lima", new Date("2026-12-09T03:00:00Z"))).toBe("2026-12-08");
    expect(toCents("S/ 14.30")).toBe(1430);
  });
});
