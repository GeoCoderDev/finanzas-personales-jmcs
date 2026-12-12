import { describe, expect, it } from "vitest";
import { planSchema, resolveCommand } from "@/lib/command";
import type { Category, Tx } from "@/lib/types";

const cats: Category[] = [
  { id: 1, name: "Sueldo", type: "ingreso", budget: null, isSavings: false, archived: false },
  { id: 2, name: "Comida", type: "egreso", budget: null, isSavings: false, archived: false },
  { id: 3, name: "Ocio", type: "egreso", budget: null, isSavings: false, archived: false },
  { id: 4, name: "Deportes", type: "egreso", budget: null, isSavings: false, archived: false },
];
let n = 0;
const t = (date: string, concept: string, amount: number, categoryId = 3, type: Tx["type"] = "egreso", note = ""): Tx =>
  ({ id: ++n, date, type, categoryId, concept, amount, note, tag: "planificado", source: "manual" });
const txs = [t("2026-12-01", "Pichanga", 1000), t("2026-12-05", "Pichangas con amigos", 1500), t("2026-11-20", "Pichanga", 1000, 4), t("2026-12-02", "Cine", 2000), t("2026-12-03", "Almuerzo", 1200, 2)];
const state = { categories: cats, transactions: txs };
const plan = (p: object) => planSchema.parse({ action: "update", ...p });

describe("órdenes del chat", () => {
  it("cambia de categoría lo que contiene la palabra, omitiendo los que ya están ahí", () => {
    const r = resolveCommand(plan({ filter: { conceptContains: ["pichanga"] }, set: { category: "deportes" } }), state);
    if (!r.ok) throw new Error(r.message);
    expect(r.preview.count).toBe(2);
    expect(r.preview.updates).toEqual([{ id: 1, categoryId: 4 }, { id: 2, categoryId: 4 }]);
    expect(r.preview.notes.join()).toContain("1 ya estaban así");
    expect(r.preview.newCategory).toBeUndefined();
  });
  it("crea la categoría si no existe, del tipo que predomina", () => {
    const r = resolveCommand(plan({ filter: { conceptContains: ["cine"] }, set: { category: "Entretenimiento" } }), state);
    if (!r.ok) throw new Error(r.message);
    expect(r.preview.newCategory).toEqual({ name: "Entretenimiento", type: "egreso" });
    expect(r.preview.updates).toEqual([{ id: 4, categoryId: 0 }]);
    expect(r.preview.describe[0]).toContain("se creará");
  });
  it("exige criterio: sin filtro no toca nada", () => {
    const r = resolveCommand(plan({ set: { category: "Deportes" } }), state);
    expect(r.ok).toBe(false);
  });
  it("avisa si no hay coincidencias o si la categoría del filtro no existe", () => {
    expect(resolveCommand(plan({ filter: { conceptContains: ["yoga"] }, set: { category: "Deportes" } }), state).ok).toBe(false);
    const r = resolveCommand(plan({ filter: { categories: ["Viajes"] }, set: { tag: "impulsivo" } }), state);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain("Viajes");
  });
  it("filtra por mes, monto y tipo, y cambia la etiqueta", () => {
    const r = resolveCommand(plan({ filter: { type: "egreso", month: "2026-12", minAmount: 12 }, set: { tag: "imprevisto" } }), state);
    if (!r.ok) throw new Error(r.message);
    expect(r.preview.updates.map((u) => u.id).sort()).toEqual([2, 4, 5]);
    expect(r.preview.updates[0]).toMatchObject({ tag: "imprevisto" });
  });
  it("las categorías de otro tipo se omiten con aviso", () => {
    const mixed = { ...state, transactions: [...txs, t("2026-12-09", "Pichanga premio", 5000, 1, "ingreso")] };
    const r = resolveCommand(plan({ filter: { conceptContains: ["pichanga"] }, set: { category: "Deportes" } }), mixed);
    if (!r.ok) throw new Error(r.message);
    expect(r.preview.notes.join()).toContain("de otro tipo");
    expect(r.preview.updates.map((u) => u.id)).not.toContain(6);
  });
  it("eliminar devuelve los ids y no cambia nada más", () => {
    const r = resolveCommand(plan({ action: "delete", filter: { conceptContains: ["cine"] } }), state);
    if (!r.ok) throw new Error(r.message);
    expect(r.preview).toMatchObject({ action: "delete", count: 1, remove: [4] });
  });
  it("una acción 'none' devuelve el mensaje de la IA", () => {
    expect(resolveCommand(plan({ action: "none", message: "Eso es una pregunta" }), state)).toEqual({ ok: false, message: "Eso es una pregunta" });
  });
});
