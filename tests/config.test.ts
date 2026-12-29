import { describe, expect, it } from "vitest";
import { applyConfig, configOf, resolveConfigPlan, configPlanItem } from "@/lib/config";
import { categoryBudget, limitAmount, limitRows } from "@/lib/limits";
import { applyRules, ruleMatches } from "@/lib/rules";
import { budgetStatus, insights } from "@/lib/analytics";
import type { AppState, Rule } from "@/lib/types";

const cat = (id: number, name: string, type: "egreso" | "ingreso" = "egreso", budget: number | null = null) => ({ id, name, type, budget, isSavings: false, archived: false });
const tx = (date: string, amount: number, concept: string, categoryId = 1, tag = "planificado") => ({ id: Math.random(), date, type: "egreso" as const, categoryId, concept, amount, note: "", tag, source: "manual" as const });
const base = (settings: AppState["settings"] = { initialBalance: 0, smallExpense: 1000, dashboard: [] }, transactions = [tx("2026-12-03", 6000, "Café"), tx("2026-12-04", 5000, "Pichanga", 2, "impulsivo")]): AppState => ({
  today: "2026-12-10", aiEnabled: false, goals: [], contributions: [], recurring: [], categories: [cat(1, "Comida", "egreso", 20000), cat(2, "Deportes"), cat(3, "Sueldo", "ingreso")], transactions, settings,
});
let n = 0; const id = () => `r${++n}`;

describe("topes por mes", () => {
  it("rigen desde el mes definido y se pueden quitar con 0", () => {
    const cfg = applyConfig(configOf(base().settings), [
      { kind: "limit", scope: "etiqueta", target: "Impulsivo", month: "2026-10", amount: 10000 },
      { kind: "limit", scope: "etiqueta", target: "impulsivo", month: "2026-12", amount: 3000 },
      { kind: "limit", scope: "concepto", target: "Cafés", month: "2026-12", amount: 5000 },
    ], id);
    const s = base({ ...base().settings, limits: cfg.limits });
    expect(limitAmount(s.settings, "etiqueta", "impulsivo", "2026-11")?.amount).toBe(10000);
    expect(limitAmount(s.settings, "etiqueta", "impulsivo", "2026-12")?.amount).toBe(3000);
    const rows = limitRows(s, "2026-12");
    expect(rows.find((r) => r.scope === "etiqueta")).toMatchObject({ spent: 5000, amount: 3000 });
    expect(rows.find((r) => r.scope === "concepto")).toMatchObject({ spent: 6000, amount: 5000 });
    const removed = applyConfig(cfg, [{ kind: "limit", scope: "etiqueta", target: "impulsivo", month: "2026-12", amount: 0 }], id);
    expect(limitAmount({ limits: removed.limits }, "etiqueta", "impulsivo", "2026-12")).toBeNull();
  });
  it("un tope mensual de categoría manda sobre el límite fijo, y salta en las alertas", () => {
    const cfg = applyConfig(configOf(base().settings), [{ kind: "limit", scope: "categoria", target: "1", month: "2026-12", amount: 5000 }, { kind: "limit", scope: "etiqueta", target: "impulsivo", month: "2026-12", amount: 3000 }], id);
    const s = base({ ...base().settings, limits: cfg.limits });
    expect(categoryBudget(s, s.categories[0], "2026-12")).toBe(5000);
    expect(categoryBudget(base(), base().categories[0], "2026-12")).toBe(20000);
    expect(budgetStatus(s, "2026-12")[0]).toMatchObject({ name: "Comida", budget: 5000 });
    expect(insights(s, "2026-12").some((i) => i.title.includes("etiqueta «Impulsivo»"))).toBe(true);
  });
});

describe("reglas automáticas", () => {
  const rule: Rule = { id: "1", match: "pichanga", categoryId: 2, tag: "salida", enabled: true };
  it("coinciden sin tildes ni plurales y respetan el tipo de la categoría", () => {
    expect(ruleMatches(rule, "Pichangas con amigos")).toBe(true);
    expect(ruleMatches(rule, "Cine")).toBe(false);
    const cats = base().categories;
    expect(applyRules([rule], { type: "egreso", categoryId: 1, concept: "Pichanga", tag: "planificado" }, cats).item).toMatchObject({ categoryId: 2, tag: "salida" });
    expect(applyRules([rule], { type: "ingreso", categoryId: 3, concept: "Pichanga", tag: "planificado" }, cats).item.categoryId).toBe(3);
    expect(applyRules([{ ...rule, enabled: false }], { type: "egreso", categoryId: 1, concept: "Pichanga", tag: "x" }, cats).applied).toHaveLength(0);
  });
  it("una regla nueva con el mismo texto actualiza la anterior y crea sus etiquetas", () => {
    const a = applyConfig(configOf(base().settings), [{ kind: "rule", match: "Pichanga", categoryId: 2, tag: "Salida" }], id);
    expect(a.rules).toHaveLength(1);
    expect(a.tags).toContain("salida");
    const b = applyConfig(a, [{ kind: "rule", match: "pichanga", concept: "Fútbol" }], id);
    expect(b.rules).toHaveLength(1);
    expect(b.rules[0]).toMatchObject({ categoryId: 2, concept: "Fútbol", tag: "salida" });
  });
});

describe("órdenes de configuración", () => {
  const p = (x: object) => configPlanItem.parse(x);
  it("resuelve nombres, crea etiquetas nuevas y avisa lo que no existe", () => {
    const r = resolveConfigPlan([
      p({ kind: "rule", match: "pichanga", category: "deportes", tag: "salida" }),
      p({ kind: "limit", scope: "categoria", target: "comida", amount: 150 }),
      p({ kind: "limit", scope: "categoria", target: "Viajes", amount: 100 }),
      p({ kind: "cap", amount: 2400, month: "2027-01" }),
    ], base());
    if (!r.ok) throw new Error(r.message);
    expect(r.config.items.map((i) => i.kind)).toEqual(["tag", "rule", "limit", "cap"]);
    expect(r.config.items[2]).toMatchObject({ scope: "categoria", target: "1", amount: 15000 });
    expect(r.config.items[3]).toMatchObject({ kind: "cap", month: "2027-01", amount: 240000 });
    expect(r.config.notes.join()).toContain("Viajes");
  });
  it("sin nada válido devuelve el motivo", () => {
    expect(resolveConfigPlan([p({ kind: "limit", scope: "categoria", target: "Nada", amount: 1 })], base())).toMatchObject({ ok: false });
  });
});
