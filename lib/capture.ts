// Convierte la respuesta de la IA en movimientos listos para guardar.
import { z } from "zod";
import { conceptKey, matchConcept, type KnownConcept } from "./concepts";
import { isDate } from "./format";
import { TAGS, type Category, type Draft, type Tx } from "./types";

export const aiSchema = z.object({
  transcript: z.string().default(""),
  receiptTotal: z.number().nullish(),
  items: z.array(z.object({
    date: z.string().default(""),
    type: z.string(),
    category: z.string(),
    concept: z.string(),
    amount: z.number().default(0),
    note: z.string().default(""),
    tag: z.string().default("planificado"),
    confidence: z.number().default(0),
    doubt: z.string().default(""),
  })).max(100),
});

export function toDrafts(items: z.infer<typeof aiSchema>["items"], ctx: { today: string; categories: Category[]; known: KnownConcept[]; transactions: Tx[] }): Draft[] {
  const lower = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  return items.map((item) => {
    const type = item.type === "ingreso" ? "ingreso" as const : "egreso" as const;
    const doubts: string[] = [];
    const usable = ctx.categories.filter((c) => c.type === type && !c.archived);
    let category = usable.find((c) => lower(c.name) === lower(item.category));

    const raw = item.concept.trim().replace(/\s+/g, " ").slice(0, 120) || "Sin concepto";
    const match = matchConcept(raw, type, category?.id ?? null, ctx.known);
    const concept = match ? match.concept : raw.charAt(0).toUpperCase() + raw.slice(1);
    // Un concepto ya conocido conserva la categoría con la que siempre lo registras
    if (match && match.score >= 0.85) category = usable.find((c) => c.id === match.categoryId) ?? category;
    // Coincidencia parcial ("Pan Bimbo" ~ "Pan"): se propone el conocido, pero decides tú
    if (match && match.score < 1) doubts.push(`Lo uní con "${concept}"; si es otra cosa, escribe "${raw}"`);
    if (!category) {
      category = usable.find((c) => c.name === "Gastos" || c.name === "Otros") ?? usable[0];
      doubts.push("Revisa la categoría");
    }

    const amount = Math.round(Math.max(item.amount, 0) * 100);
    if (!amount) doubts.push("Falta el monto");
    const date = isDate(item.date) && item.date <= ctx.today ? item.date : ctx.today;
    if (item.date && date !== item.date) doubts.push("Revisa la fecha");
    if (item.confidence < 0.7) doubts.push(item.doubt || "La IA no está segura");

    const note = item.note.trim().slice(0, 500) || (match && raw.split(" ").length > concept.split(" ").length ? raw : "");
    return {
      date, type, categoryId: category!.id, concept, amount, note,
      tag: TAGS.find((t) => t === item.tag) ?? "planificado",
      matched: !!match,
      doubt: doubts.join(" · "),
      duplicate: ctx.transactions.some((t) => t.date === date && t.amount === amount && conceptKey(t.concept) === conceptKey(concept)),
    };
  });
}
