// Reconocimiento de conceptos: evita crear "Emolientes", "emoliente " o
// "2 vasos de emoliente" cuando ya existe "Emoliente".
import type { TxType } from "./types";

export interface KnownConcept { concept: string; type: TxType; categoryId: number; count: number; lastAmount: number }

const STOP = new Set(["de","del","la","el","los","las","un","una","uno","en","para","por","y","al","a","mi","mis","su"]);
const MEASURES = new Set(["vaso","frasco","botella","paquete","bolsa","kilo","kg","unidad","und","caja","lata","taza","porcion","litro","gramo","gr","ml"]);

const singular = (w: string) => {
  if (w.length <= 3 || !w.endsWith("s")) return w;
  if (/[lrnd]es$/.test(w)) return w.slice(0, -2);
  return w.slice(0, -1);
};

export function tokens(text: string): string[] {
  const words = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map(singular);
  const useful = words.filter((w) => !/^\d+(ml|gr|g|kg|l)?$/.test(w) && !MEASURES.has(w));
  return useful.length ? useful : words;
}
export const conceptKey = (text: string) => tokens(text).join(" ");

function dice(a: string, b: string) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const grams = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) grams.set(a.slice(i, i + 2), (grams.get(a.slice(i, i + 2)) ?? 0) + 1);
  let hits = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2), n = grams.get(g) ?? 0;
    if (n > 0) { hits++; grams.set(g, n - 1); }
  }
  return (2 * hits) / (a.length + b.length - 2);
}

export function similarity(input: string, existing: string): number {
  const a = tokens(input), b = tokens(existing);
  if (!a.length || !b.length) return 0;
  if (a.join(" ") === b.join(" ")) return 1;
  // "pan con chicharron" no es lo mismo que "pan"
  const differentDish = (x: string[], y: string[]) => x.includes("con") !== y.includes("con");
  if (a[0] === b[0] && !differentDish(a, b)) {
    if (b.every((t) => a.includes(t))) return 0.9 - 0.04 * (a.length - b.length); // el dictado añade detalles
    if (a.every((t) => b.includes(t))) return 0.8; // el dictado es más genérico
  }
  const d = dice(a.join(" "), b.join(" "));
  return d >= 0.75 ? d * 0.95 : 0; // errores de tipeo
}

export function matchConcept(input: string, type: TxType, categoryId: number | null, known: KnownConcept[]) {
  const ranked = known
    .filter((k) => k.type === type)
    .map((k) => {
      const base = similarity(input, k.concept);
      return { k, base, score: base + (base > 0 && k.categoryId === categoryId ? 0.01 : 0) };
    })
    .filter((r) => r.base >= 0.72)
    .sort((x, y) => y.score - x.score || y.k.count - x.k.count);
  if (!ranked.length) return null;
  const [best, second] = ranked;
  const ambiguous = best.base < 1 && !!second && best.score - second.score < 0.005 && conceptKey(best.k.concept) !== conceptKey(second.k.concept);
  return { ...best.k, score: best.base, ambiguous };
}

/** Agrupa el historial por concepto; el nombre y la categoría son los más usados. */
export function knownConcepts(rows: { concept: string; type: TxType; categoryId: number; amount: number; date: string }[]): KnownConcept[] {
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = `${r.type}|${conceptKey(r.concept)}`;
    const g = groups.get(key);
    if (g) g.push(r); else groups.set(key, [r]);
  }
  const top = <T,>(values: T[]) => {
    const counts = new Map<T, number>();
    values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  return [...groups.values()].map((g) => {
    const last = g.reduce((a, b) => (b.date >= a.date ? b : a));
    return { concept: top(g.map((r) => r.concept)), type: g[0].type, categoryId: top(g.map((r) => r.categoryId)), count: g.length, lastAmount: last.amount };
  }).sort((a, b) => b.count - a.count);
}
