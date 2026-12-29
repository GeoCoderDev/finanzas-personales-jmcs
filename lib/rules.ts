import { conceptKey } from "./concepts";
import type { Category, Rule, Tx } from "./types";

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

/** ¿La regla aplica a este concepto? Coincide por texto (sin tildes) o por palabras ("pichangas" ~ "pichanga"). */
export function ruleMatches(rule: Pick<Rule, "match">, concept: string) {
  const m = plain(rule.match);
  if (!m) return false;
  if (plain(concept).includes(m)) return true;
  const k = conceptKey(rule.match);
  return !!k && conceptKey(concept).split(" ").join(" ").includes(k);
}

interface Item { type: Tx["type"]; categoryId: number; concept: string; tag: string }

/** Aplica las reglas activas (en orden; la última que coincida gana en cada campo). Solo pone categorías del mismo tipo que el movimiento. */
export function applyRules<T extends Item>(rules: Rule[] | undefined, item: T, categories: Pick<Category, "id" | "type">[]): { item: T; applied: Rule[] } {
  const applied = (rules ?? []).filter((r) => r.enabled && ruleMatches(r, item.concept));
  const out = { ...item };
  for (const r of applied) {
    if (r.concept) out.concept = r.concept;
    if (r.categoryId && categories.find((c) => c.id === r.categoryId)?.type === item.type) out.categoryId = r.categoryId;
    if (r.tag) out.tag = r.tag;
  }
  return { item: out, applied };
}

export function describeRule(r: Rule, categoryName?: string) {
  return [r.categoryId && `categoría ${categoryName ?? "?"}`, r.tag && `etiqueta ${r.tag}`, r.concept && `concepto «${r.concept}»`].filter(Boolean).join(", ");
}
