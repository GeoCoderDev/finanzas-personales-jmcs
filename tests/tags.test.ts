import { describe, expect, it } from "vitest";
import { allTags, normalizeTag, validTag } from "@/lib/tags";
import { planSchema, resolveCommand } from "@/lib/command";

describe("etiquetas", () => {
  it("normaliza y valida", () => {
    expect(normalizeTag("  Regalo  Navidad ")).toBe("regalo navidad");
    expect(validTag("regalo navidad")).toBe(true);
    expect(validTag("")).toBe(false);
    expect(validTag("-x")).toBe(false);
    expect(validTag("a".repeat(25))).toBe(false);
    expect(validTag("<b>")).toBe(false);
  });
  it("une las base con las del usuario y las de los movimientos, sin repetir", () => {
    expect(allTags({ tags: ["regalo", "impulsivo"] }, [{ tag: "salida" }, { tag: "regalo" }])).toEqual(["planificado", "impulsivo", "imprevisto", "emergencia", "regalo", "salida"]);
    expect(allTags({})).toHaveLength(4);
  });
  it("el chat de órdenes acepta etiquetas propias", () => {
    const cats = [{ id: 1, name: "Ocio", type: "egreso" as const, budget: null, isSavings: false, archived: false }];
    const txs = [{ id: 1, date: "2026-12-01", type: "egreso" as const, categoryId: 1, concept: "Cine", amount: 1000, note: "", tag: "planificado", source: "manual" as const }];
    const plan = planSchema.parse({ action: "update", filter: { conceptContains: ["cine"] }, set: { tag: "Salida" } });
    const ok = resolveCommand(plan, { categories: cats, transactions: txs, tags: ["planificado", "salida"] });
    expect(ok).toMatchObject({ ok: true });
    const no = resolveCommand(plan, { categories: cats, transactions: txs, tags: ["planificado"] });
    expect(no.ok).toBe(false); // sin nada que cambiar: no inventa la etiqueta
  });
});

import { capPace, fixedVsVariable, monthlyByTag, savingsRate, versusPrevious } from "@/lib/analytics";
import { tagColor, TAG_PALETTE } from "@/lib/tags";
import type { AppState } from "@/lib/types";

describe("colores y gráficos nuevos", () => {
  it("color: el elegido, uno base o uno estable por nombre", () => {
    expect(tagColor({ tagColors: { regalo: 3 } }, "regalo")).toBe(TAG_PALETTE[3]);
    expect(tagColor({}, "impulsivo")).toBe(TAG_PALETTE[1]);
    expect(tagColor({}, "salida")).toBe(tagColor({}, "salida"));
  });
  const cat = (id: number, name: string, type: "egreso" | "ingreso" = "egreso") => ({ id, name, type, budget: null, isSavings: false, archived: false });
  const tx = (date: string, amount: number, tag = "planificado", categoryId = 1, type: "egreso" | "ingreso" = "egreso", concept = "x") =>
    ({ id: Math.random(), date, type, categoryId, concept, amount, note: "", tag, source: "manual" as const });
  const s: AppState = {
    today: "2026-12-10", aiEnabled: false, goals: [], contributions: [], categories: [cat(1, "Comida"), cat(2, "Ocio"), cat(3, "Sueldo", "ingreso")],
    recurring: [{ id: 1, concept: "Internet", categoryId: 2, amount: 8000, day: 5 }],
    transactions: [tx("2026-12-02", 5000, "impulsivo"), tx("2026-12-03", 3000, "regalo", 2), tx("2026-12-05", 8000, "planificado", 2, "egreso", "Internet"), tx("2026-11-04", 2000, "impulsivo", 1), tx("2026-12-01", 100000, "planificado", 3, "ingreso")],
    settings: { initialBalance: 0, smallExpense: 1000, dashboard: [], caps: { "2026-12": 31000 } },
  };
  it("etiquetas mes a mes", () => {
    const r = monthlyByTag(s, "2026-12");
    expect(r.tags[0]).toBe("planificado");
    expect(r.data.at(-1)).toMatchObject({ month: "2026-12", impulsivo: 5000, regalo: 3000 });
  });
  it("ritmo frente al tope: línea ideal proporcional y gasto acumulado hasta hoy", () => {
    const p = capPace(s, "2026-12")!;
    expect(p).toHaveLength(31);
    expect(p[30].tope).toBe(31000);
    expect(p[9].gastado).toBe(16000);
    expect(p[10].gastado).toBeNull();
    expect(capPace({ ...s, settings: { ...s.settings, caps: {} } }, "2026-12")).toBeNull();
  });
  it("fijo vs variable, tasa de ahorro y comparación con el mes anterior", () => {
    expect(fixedVsVariable(s, "2026-12")).toEqual([{ name: "Pagos fijos", amount: 8000 }, { name: "Variable", amount: 8000 }]);
    expect(savingsRate(s, "2026-12").at(-1)).toEqual({ month: "2026-12", tasa: 84 });
    expect(versusPrevious(s, "2026-12").find((r) => r.name === "Comida")).toMatchObject({ actual: 5000, anterior: 2000 });
  });
});
