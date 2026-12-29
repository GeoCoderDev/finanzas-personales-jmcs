// Convierte la respuesta de la IA en movimientos listos para guardar.
import { z } from "zod";
import { conceptKey, matchConcept, similarity, tokens, type KnownConcept } from "./concepts";
import { isDate } from "./format";
import { TAGS, type Category, type Draft, type Tx } from "./types";
import { normalizeTag } from "./tags";
import { applyRules } from "./rules";
import type { Rule } from "./types";

export const aiSchema = z.object({
  transcript: z.string().default(""),
  receiptTotal: z.number().nullish(),
  items: z.array(z.object({
    date: z.string().default(""),
    type: z.string(),
    category: z.string(),
    concept: z.string(),
    original: z.string().default(""),
    amount: z.number().default(0),
    note: z.string().default(""),
    tag: z.string().default("planificado"),
    confidence: z.number().default(0),
    doubt: z.string().default(""),
  })).max(100),
});

type AiItem = Omit<z.infer<typeof aiSchema>["items"][number], "original"> & { original?: string };

export function toDrafts(items: AiItem[], ctx: { today: string; categories: Category[]; known: KnownConcept[]; transactions: Tx[]; tags?: string[]; rules?: Rule[] }): Draft[] {
  const lower = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  return items.map((item) => {
    const type = item.type === "ingreso" ? "ingreso" as const : "egreso" as const;
    const doubts: string[] = [];
    const usable = ctx.categories.filter((c) => c.type === type && !c.archived);
    let category = usable.find((c) => lower(c.name) === lower(item.category));

    const raw = item.concept.trim().replace(/\s+/g, " ").slice(0, 120) || "Sin concepto";
    const original = (item.original ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
    const found = matchConcept(raw, type, category?.id ?? null, ctx.known);
    // Principio de mínima repetición: un concepto más específico se une a uno general ("Pan integral" -> "Pan"),
    // pero uno general NO se une a uno más específico ("Bolsas" no se vuelve "Bolsas de papel").
    const a = tokens(raw), b = found ? tokens(found.concept) : [];
    const tooGeneral = !!found && found.score < 1 && a.length < b.length && a.every((t) => b.includes(t));
    const match = tooGeneral ? null : found;
    const concept = match ? match.concept : raw.charAt(0).toUpperCase() + raw.slice(1);
    // Un concepto ya conocido conserva la categoría con la que siempre lo registras
    if (match && match.score >= 0.85) category = usable.find((c) => c.id === match.categoryId) ?? category;
    // Coincidencia parcial ("Pan Bimbo" ~ "Pan"): se propone el conocido, pero decides tú
    if (match && match.score < 1) doubts.push(`Lo uní con "${concept}"; si es otra cosa, escribe "${raw}"`);
    if (tooGeneral && found) doubts.push(`Parecido a "${found.concept}"; si es lo mismo, elígelo en la lista`);
    // La IA eligió un concepto existente por significado, no por nombre ("salchichas" -> "Hot dog"): conviene confirmarlo
    const reused = ctx.known.some((k) => k.type === type && k.concept === concept);
    if (reused && original && similarity(original, concept) < 0.5) doubts.push(`Dijiste "${original}" y lo puse como "${concept}"; confírmalo o elige otro`);
    // Un concepto nuevo y largo suele ser demasiado específico
    if (!match && !reused && tokens(concept).length > 2) doubts.push("Concepto nuevo muy específico: usa uno más general si puedes");
    if (!category) {
      category = usable.find((c) => c.name === "Gastos" || c.name === "Otros") ?? usable[0];
      doubts.push("Revisa la categoría");
    }

    const amount = Math.round(Math.max(item.amount, 0) * 100);
    if (!amount) doubts.push("Falta el monto");
    const date = isDate(item.date) && item.date <= ctx.today ? item.date : ctx.today;
    if (item.date && date !== item.date) doubts.push("Revisa la fecha");
    if (item.confidence < 0.7) doubts.push(item.doubt || "La IA no está segura");

    const note = item.note.trim().slice(0, 500) || (original && conceptKey(original) !== conceptKey(concept) ? original : match && raw.split(" ").length > concept.split(" ").length ? raw : "");
    let tag: string = (ctx.tags ?? [...TAGS]).find((t) => t === normalizeTag(item.tag)) ?? "planificado";
    // Reglas automáticas: pueden fijar categoría, etiqueta y nombre del concepto (se buscan en lo que dijiste y en el concepto)
    const probe = `${concept} ${original} ${raw}`.trim();
    const ruled = applyRules(ctx.rules, { type, categoryId: category!.id, concept: probe, tag }, ctx.categories);
    let finalConcept = concept;
    if (ruled.applied.length) {
      category = ctx.categories.find((c) => c.id === ruled.item.categoryId) ?? category;
      tag = ruled.item.tag;
      if (ruled.item.concept !== probe) finalConcept = ruled.item.concept;
    }
    return {
      date, type, categoryId: category!.id, concept: finalConcept, amount, note,
      tag,
      matched: !!match,
      doubt: doubts.join(" · "),
      duplicate: ctx.transactions.some((t) => t.date === date && t.amount === amount && conceptKey(t.concept) === conceptKey(finalConcept)),
    };
  });
}
