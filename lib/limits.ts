import { conceptKey } from "./concepts";
import type { AppState, LimitScope, Settings } from "./types";

export const SCOPE_LABEL: Record<LimitScope, string> = { etiqueta: "Etiqueta", categoria: "Categoría", concepto: "Concepto" };
export const limitKey = (scope: LimitScope, target: string) => `${scope}:${target}`;
export const parseKey = (key: string): { scope: LimitScope; target: string } => {
  const i = key.indexOf(":");
  return { scope: key.slice(0, i) as LimitScope, target: key.slice(i + 1) };
};

/** Tope vigente en un mes: el último definido en ese mes o antes (0 lo quita). */
export function limitAmount(settings: Pick<Settings, "limits">, scope: LimitScope, target: string, ym: string) {
  const byMonth = settings.limits?.[limitKey(scope, target)];
  if (!byMonth) return null;
  const since = Object.keys(byMonth).filter((m) => m <= ym).sort().pop();
  return since && byMonth[since] > 0 ? { amount: byMonth[since], since } : null;
}

/** Gasto del mes que cuenta para un tope (no incluye lo enviado a categorías de ahorro, salvo que el tope sea de esa categoría). */
export function limitSpent(s: AppState, scope: LimitScope, target: string, ym: string) {
  const savings = new Set(s.categories.filter((c) => c.isSavings).map((c) => c.id));
  const rows = s.transactions.filter((t) => t.type === "egreso" && t.date.startsWith(ym));
  const match = scope === "categoria" ? rows.filter((t) => t.categoryId === Number(target))
    : scope === "etiqueta" ? rows.filter((t) => t.tag === target && !savings.has(t.categoryId))
    : rows.filter((t) => conceptKey(t.concept) === target && !savings.has(t.categoryId));
  return { spent: match.reduce((a, t) => a + t.amount, 0), count: match.length };
}

export interface LimitRow { key: string; scope: LimitScope; target: string; label: string; amount: number; since: string; spent: number; count: number; ratio: number }

/** Nombre para mostrar de un destino de tope. */
export function limitLabel(s: AppState, scope: LimitScope, target: string) {
  if (scope === "categoria") return s.categories.find((c) => c.id === Number(target))?.name ?? "Categoría eliminada";
  if (scope === "etiqueta") return target.charAt(0).toUpperCase() + target.slice(1);
  const last = [...s.transactions].find((t) => conceptKey(t.concept) === target); // la lista llega de más nuevo a más viejo
  return last?.concept ?? target;
}

/** Topes explícitos con valor vigente en el mes, del más gastado al menos. */
export function limitRows(s: AppState, ym: string): LimitRow[] {
  return Object.keys(s.settings.limits ?? {}).flatMap((key) => {
    const { scope, target } = parseKey(key);
    const eff = limitAmount(s.settings, scope, target, ym);
    if (!eff) return [];
    const { spent, count } = limitSpent(s, scope, target, ym);
    return [{ key, scope, target, label: limitLabel(s, scope, target), amount: eff.amount, since: eff.since, spent, count, ratio: spent / eff.amount }];
  }).sort((a, b) => b.ratio - a.ratio);
}

/** Tope efectivo de una categoría: el definido por mes si existe; si no, el límite fijo de la categoría. */
export function categoryBudget(s: Pick<AppState, "settings">, category: { id: number; budget: number | null }, ym: string) {
  return limitAmount(s.settings, "categoria", String(category.id), ym)?.amount ?? category.budget;
}
