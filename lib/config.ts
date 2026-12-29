// Cambios de configuración (topes, reglas, etiquetas) pedidos a mano o por orden de voz/texto.
// La IA solo propone; aquí se resuelven los nombres y se calcula el resultado. Nada se guarda hasta confirmar.
import { z } from "zod";
import { conceptKey } from "./concepts";
import { limitKey, limitLabel, SCOPE_LABEL } from "./limits";
import { money } from "./format";
import { allTags, normalizeTag, tagLabel, validTag } from "./tags";
import { LIMIT_SCOPES, TAGS, type AppState, type Rule } from "./types";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const cents = z.number().int().min(0).max(100_000_000_000);

export const configItem = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("limit"), scope: z.enum(LIMIT_SCOPES), target: z.string().min(1).max(120), month, amount: cents }),
  z.object({ kind: z.literal("cap"), month, amount: cents }),
  z.object({ kind: z.literal("rule"), match: z.string().trim().min(1).max(60), categoryId: z.number().int().positive().optional(), tag: z.string().optional(), concept: z.string().trim().max(120).optional() }),
  z.object({ kind: z.literal("tag"), name: z.string() }),
]);
export type ConfigItem = z.infer<typeof configItem>;

export interface ConfigState {
  limits: Record<string, Record<string, number>>;
  rules: Rule[];
  tags: string[];
  caps: Record<string, number>;
}
export const configOf = (s: AppState["settings"]): ConfigState => ({ limits: s.limits ?? {}, rules: s.rules ?? [], tags: s.tags ?? [], caps: s.caps ?? {} });

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Aplica los cambios sobre una copia de la configuración. Las reglas con el mismo texto se actualizan en vez de duplicarse. */
export function applyConfig(cur: ConfigState, items: ConfigItem[], newId: () => string): ConfigState {
  const next: ConfigState = structuredClone(cur);
  for (const it of items) {
    if (it.kind === "limit") {
      const key = limitKey(it.scope, it.scope === "etiqueta" ? normalizeTag(it.target) : it.scope === "concepto" ? conceptKey(it.target) : it.target);
      next.limits[key] = { ...next.limits[key], [it.month]: it.amount };
    } else if (it.kind === "cap") {
      next.caps[it.month] = it.amount;
    } else if (it.kind === "tag") {
      const n = normalizeTag(it.name);
      if (validTag(n) && !(TAGS as readonly string[]).includes(n) && !next.tags.includes(n)) next.tags.push(n);
    } else {
      const tag = it.tag ? normalizeTag(it.tag) : undefined;
      if (tag && validTag(tag) && !(TAGS as readonly string[]).includes(tag) && !next.tags.includes(tag)) next.tags.push(tag);
      const existing = next.rules.find((r) => plain(r.match) === plain(it.match));
      const fields = { ...(it.categoryId ? { categoryId: it.categoryId } : {}), ...(tag ? { tag } : {}), ...(it.concept ? { concept: it.concept } : {}) };
      if (existing) Object.assign(existing, fields, { enabled: true });
      else next.rules.push({ id: newId(), match: it.match.trim(), enabled: true, ...fields });
    }
  }
  return next;
}

// ---- Interpretación de la orden (salida de la IA)

export const configPlanItem = z.object({
  kind: z.enum(["limit", "cap", "rule", "tag"]),
  scope: z.string().default(""),   // limit: etiqueta | categoria | concepto
  target: z.string().default(""),  // limit: nombre de la etiqueta/categoría/concepto
  month: z.string().default(""),   // AAAA-MM, vacío = este mes
  amount: z.number().default(0),   // soles; 0 = quitar el tope
  match: z.string().default(""),   // rule: texto que contiene el concepto
  category: z.string().default(""),
  tag: z.string().default(""),
  concept: z.string().default(""),
  name: z.string().default(""),    // tag: nombre
});
export type ConfigPlanItem = z.infer<typeof configPlanItem>;

export interface ConfigPreview { items: ConfigItem[]; describe: string[]; notes: string[] }

export function resolveConfigPlan(plan: ConfigPlanItem[], s: AppState): { ok: true; config: ConfigPreview } | { ok: false; message: string } {
  const items: ConfigItem[] = [], describe: string[] = [], notes: string[] = [];
  const known = new Set(allTags(s.settings, s.transactions));
  const thisMonth = s.today.slice(0, 7);
  const catByName = (name: string) => s.categories.filter((c) => plain(c.name) === plain(name) && !c.archived);
  const ensureTag = (raw: string) => {
    const t = normalizeTag(raw);
    if (!validTag(t)) { notes.push(`«${raw}» no es un nombre de etiqueta válido`); return undefined; }
    if (!known.has(t)) { known.add(t); items.push({ kind: "tag", name: t }); describe.push(`Crear etiqueta «${tagLabel(t)}»`); }
    return t;
  };

  for (const p of plan) {
    const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(p.month) ? p.month : thisMonth;
    const cents = Math.max(0, Math.round(p.amount * 100));
    const when = m === thisMonth ? "desde este mes" : `desde ${m}`;
    if (p.kind === "tag") {
      if (p.name.trim()) ensureTag(p.name);
    } else if (p.kind === "cap") {
      items.push({ kind: "cap", month: m, amount: cents });
      describe.push(cents ? `Tope general de gasto: ${money(cents)} (${when})` : `Quitar el tope general (${when})`);
    } else if (p.kind === "limit") {
      const scope = (LIMIT_SCOPES as readonly string[]).includes(p.scope) ? (p.scope as (typeof LIMIT_SCOPES)[number]) : null;
      if (!scope || !p.target.trim()) { notes.push("Un tope no tenía claro a qué aplicarse (etiqueta, categoría o concepto)"); continue; }
      let target = p.target.trim();
      if (scope === "categoria") {
        const c = catByName(target)[0];
        if (!c) { notes.push(`No existe la categoría «${target}»`); continue; }
        target = String(c.id);
      } else if (scope === "etiqueta") {
        const t = cents ? ensureTag(target) : normalizeTag(target);
        if (!t) continue;
        target = t;
      } else {
        target = conceptKey(target);
        if (!target) { notes.push("Concepto no válido para un tope"); continue; }
      }
      items.push({ kind: "limit", scope, target, month: m, amount: cents });
      const label = limitLabel(s, scope, target);
      describe.push(cents ? `Tope de ${money(cents)} al mes para ${SCOPE_LABEL[scope].toLowerCase()} «${label}» (${when})` : `Quitar el tope de ${SCOPE_LABEL[scope].toLowerCase()} «${label}» (${when})`);
    } else {
      if (!p.match.trim()) { notes.push("Una regla no decía qué texto buscar en el concepto"); continue; }
      let categoryId: number | undefined;
      if (p.category.trim()) {
        const c = catByName(p.category)[0];
        if (!c) { notes.push(`No existe la categoría «${p.category}»`); continue; }
        categoryId = c.id;
      }
      const tag = p.tag.trim() ? ensureTag(p.tag) : undefined;
      const concept = p.concept.trim() ? p.concept.trim().replace(/^./, (ch) => ch.toUpperCase()) : undefined;
      if (!categoryId && !tag && !concept) { notes.push(`La regla de «${p.match}» no cambiaba nada`); continue; }
      items.push({ kind: "rule", match: p.match.trim(), categoryId, tag, concept });
      const cat = categoryId ? s.categories.find((c) => c.id === categoryId)?.name : undefined;
      describe.push(`Regla: si el concepto contiene «${p.match.trim()}» → ${[cat && `categoría ${cat}`, tag && `etiqueta ${tagLabel(tag)}`, concept && `concepto «${concept}»`].filter(Boolean).join(", ")}`);
    }
  }
  if (!items.length) return { ok: false, message: notes[0] ?? "No entendí qué quieres configurar." };
  return { ok: true, config: { items, describe, notes } };
}
