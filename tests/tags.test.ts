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
