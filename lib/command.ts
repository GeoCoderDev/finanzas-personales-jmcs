// Órdenes del chat ("pasa todo lo de pichanga a Deportes"): la IA interpreta, este módulo busca y calcula
// los cambios. La IA nunca toca la base de datos: el usuario ve la vista previa y confirma.
import { z } from "zod";
import { conceptKey } from "./concepts";
import { isDate } from "./format";
import { configPlanItem } from "./config";
import { allTags, normalizeTag } from "./tags";
import type { Category, Tag, Tx } from "./types";

export const MAX_CHANGES = 500;

export const planSchema = z.object({
  action: z.enum(["update", "delete", "none", "config"]),
  config: z.array(configPlanItem).max(12).default([]),
  message: z.string().default(""),
  filter: z.object({
    conceptContains: z.array(z.string()).default([]),
    noteContains: z.array(z.string()).default([]),
    categories: z.array(z.string()).default([]),
    type: z.string().default(""),
    month: z.string().default(""),
    dateFrom: z.string().default(""),
    dateTo: z.string().default(""),
    tag: z.string().default(""),
    minAmount: z.number().default(0),
    maxAmount: z.number().default(0),
    all: z.boolean().default(false),
  }).default({ conceptContains: [], noteContains: [], categories: [], type: "", month: "", dateFrom: "", dateTo: "", tag: "", minAmount: 0, maxAmount: 0, all: false }),
  set: z.object({
    category: z.string().default(""),
    concept: z.string().default(""),
    tag: z.string().default(""),
    note: z.string().default(""),
  }).default({ category: "", concept: "", tag: "", note: "" }),
});
export type Plan = z.infer<typeof planSchema>;

/** Un cambio ya resuelto. categoryId 0 = la categoría nueva (newCategory). */
export interface Update { id: number; categoryId?: number; concept?: string; tag?: Tag; note?: string }
export interface Preview {
  action: "update" | "delete";
  /** Frases cortas de lo que se va a hacer, para mostrar al usuario. */
  describe: string[];
  /** Avisos: omitidos, ya estaban así, etc. */
  notes: string[];
  count: number;
  sample: { id: number; date: string; concept: string; amount: number; category: string; type: string }[];
  updates: Update[];
  remove: number[];
  newCategory?: { name: string; type: "ingreso" | "egreso" };
}
export type Resolved = { ok: true; preview: Preview } | { ok: false; message: string };

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function matchesTerm(tx: Tx, term: string) {
  const t = plain(term);
  if (!t) return false;
  if (plain(tx.concept).includes(t)) return true;
  const k = conceptKey(term); // "pichangas" ~ "pichanga"
  return !!k && conceptKey(tx.concept).includes(k);
}

export function resolveCommand(plan: Plan, state: { categories: Category[]; transactions: Tx[]; tags?: string[] }): Resolved {
  if (plan.action === "none" || plan.action === "config") return { ok: false, message: plan.message || "No entendí qué cambio quieres hacer." };
  const f = plan.filter;
  const byName = (name: string) => state.categories.filter((c) => plain(c.name) === plain(name));
  const catName = new Map(state.categories.map((c) => [c.id, c.name]));

  const hasFilter = f.conceptContains.length || f.noteContains.length || f.categories.length || f.type || f.month || f.dateFrom || f.dateTo || f.tag || f.minAmount || f.maxAmount;
  if (!hasFilter && !f.all) return { ok: false, message: "Dime qué movimientos: por concepto, categoría, mes, monto… (o di “todos” si de verdad son todos)." };

  const filterCats = f.categories.map((n) => ({ n, ids: byName(n).map((c) => c.id) }));
  const missing = filterCats.find((c) => !c.ids.length);
  if (missing) return { ok: false, message: `No existe la categoría «${missing.n}» para filtrar. Revisa el nombre.` };
  const wantedCatIds = new Set(filterCats.flatMap((c) => c.ids));
  const type = f.type === "ingreso" || f.type === "egreso" ? f.type : "";
  const tagList = state.tags ?? allTags({}, state.transactions);
  const tag = tagList.find((t) => t === normalizeTag(f.tag));

  const matches = state.transactions.filter((t) =>
    (!f.conceptContains.length || f.conceptContains.some((term) => matchesTerm(t, term))) &&
    (!f.noteContains.length || f.noteContains.some((term) => plain(t.note).includes(plain(term)))) &&
    (!wantedCatIds.size || wantedCatIds.has(t.categoryId)) &&
    (!type || t.type === type) &&
    (!tag || t.tag === tag) &&
    (!/^\d{4}-\d{2}$/.test(f.month) || t.date.startsWith(f.month)) &&
    (!isDate(f.dateFrom) || t.date >= f.dateFrom) && (!isDate(f.dateTo) || t.date <= f.dateTo) &&
    (!f.minAmount || t.amount >= Math.round(f.minAmount * 100)) && (!f.maxAmount || t.amount <= Math.round(f.maxAmount * 100)));

  if (!matches.length) return { ok: false, message: "No encontré movimientos que cumplan eso. Prueba con otras palabras." };
  if (matches.length > MAX_CHANGES) return { ok: false, message: `Son ${matches.length} movimientos, demasiados para una sola orden (máx. ${MAX_CHANGES}). Acota por mes o categoría.` };

  const sampleOf = (rows: Tx[]) => rows.slice(0, 8).map((t) => ({ id: t.id, date: t.date, concept: t.concept, amount: t.amount, category: catName.get(t.categoryId) ?? "?", type: t.type }));
  const notes: string[] = [];

  if (plan.action === "delete") {
    return { ok: true, preview: { action: "delete", describe: [`Eliminar ${matches.length} ${matches.length === 1 ? "movimiento" : "movimientos"}`], notes, count: matches.length, sample: sampleOf(matches), updates: [], remove: matches.map((t) => t.id) } };
  }

  // ---- actualizar
  const describe: string[] = [];
  let rows = matches;
  let newCategory: Preview["newCategory"];
  const byTxCategory = new Map<number, number>(); // id del movimiento -> categoría destino (0 = nueva)

  const want = plan.set.category.trim();
  if (want) {
    const candidates = byName(want).filter((c) => !c.archived);
    if (candidates.length) {
      const typeToCat = new Map(candidates.map((c) => [c.type, c.id]));
      const compatible = rows.filter((t) => typeToCat.has(t.type));
      if (compatible.length < rows.length) notes.push(`${rows.length - compatible.length} de otro tipo (ingreso/egreso) no encajan en «${candidates[0].name}» y se omiten`);
      rows = compatible;
      for (const t of rows) byTxCategory.set(t.id, typeToCat.get(t.type)!);
      describe.push(`Categoría → ${candidates[0].name}`);
    } else {
      // La categoría no existe: se crea, del tipo que predomine en lo encontrado
      const egresos = rows.filter((t) => t.type === "egreso").length;
      const nType = egresos >= rows.length - egresos ? "egreso" as const : "ingreso" as const;
      const other = rows.filter((t) => t.type !== nType).length;
      if (other) { notes.push(`${other} de tipo ${nType === "egreso" ? "ingreso" : "egreso"} se omiten (la categoría nueva es de ${nType})`); rows = rows.filter((t) => t.type === nType); }
      newCategory = { name: cap(want.slice(0, 120)), type: nType };
      for (const t of rows) byTxCategory.set(t.id, 0);
      describe.push(`Categoría → ${newCategory.name} (se creará, no existe todavía)`);
    }
  }
  const concept = cap(plan.set.concept.trim().replace(/\s+/g, " ").slice(0, 120));
  if (concept) describe.push(`Concepto → ${concept}`);
  const newTag = tagList.find((t) => t === normalizeTag(plan.set.tag));
  if (plan.set.tag && !newTag) notes.push(`La etiqueta «${plan.set.tag}» no existe (usa: ${tagList.join(", ")}); no se cambia`);
  if (newTag) describe.push(`Etiqueta → ${newTag}`);
  const note = plan.set.note.trim().slice(0, 500);
  if (note) describe.push(`Nota → ${note}`);
  if (!describe.length) return { ok: false, message: plan.message || "Entendí qué movimientos, pero no qué quieres cambiarles. Dime categoría, concepto, etiqueta o nota." };

  // Solo se tocan los que de verdad cambian
  let already = 0;
  const updates: Update[] = [];
  for (const t of rows) {
    const u: Update = { id: t.id };
    const cat = byTxCategory.get(t.id);
    if (cat !== undefined && cat !== t.categoryId) u.categoryId = cat;
    if (concept && concept !== t.concept) u.concept = concept;
    if (newTag && newTag !== t.tag) u.tag = newTag;
    if (note && note !== t.note) u.note = note;
    if (Object.keys(u).length > 1) updates.push(u); else already++;
  }
  if (already) notes.push(`${already} ya estaban así`);
  if (!updates.length) return { ok: false, message: "Esos movimientos ya tienen justo lo que pides; no hay nada que cambiar." };
  const touched = new Set(updates.map((u) => u.id));
  return { ok: true, preview: { action: "update", describe, notes, count: updates.length, sample: sampleOf(rows.filter((t) => touched.has(t.id))), updates, remove: [], newCategory: newCategory && updates.some((u) => u.categoryId === 0) ? newCategory : undefined } };
}
