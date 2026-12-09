import { randomUUID } from "node:crypto";
import { z } from "zod";
import { body, handler, zCents, zDate, zText } from "@/lib/api";
import { conceptKey } from "@/lib/concepts";
import { tx } from "@/lib/db";

const schema = z.object({
  replace: z.boolean().default(false),
  rows: z.array(z.object({
    date: zDate, type: z.enum(["ingreso", "egreso"]), category: zText, concept: zText, amount: zCents,
    note: z.string().max(500),
  })).min(1).max(20000),
});

export const maxDuration = 60;

export const POST = handler(async (req) => {
  const { rows, replace } = await body(req, schema);
  return tx(async (c) => {
    await c.query("LOCK TABLE transactions IN EXCLUSIVE MODE");
    // Solo borra lo que vino de un Excel; lo registrado a mano, por voz o boleta no se toca
    const removed = replace ? (await c.query("DELETE FROM transactions WHERE source = 'excel'")).rowCount : 0;
    const lower = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const cats = new Map<string, number>(
      (await c.query("SELECT id, name, type FROM categories")).rows.map((r) => [`${r.type}|${lower(r.name)}`, r.id]));
    const existing = (await c.query("SELECT date, type, concept, amount_cents AS amount FROM transactions")).rows;

    // Unifica variantes ("emoliente", "Emolientes") con el nombre más usado
    const names = new Map<string, Map<string, number>>();
    for (const r of [...existing, ...rows]) {
      const k = `${r.type}|${conceptKey(r.concept)}`;
      const m = names.get(k) ?? new Map<string, number>();
      m.set(r.concept, (m.get(r.concept) ?? 0) + 1);
      names.set(k, m);
    }
    const canonical = (type: string, concept: string) => {
      const best = [...names.get(`${type}|${conceptKey(concept)}`)!].sort((a, b) => b[1] - a[1])[0][0];
      return best.charAt(0).toUpperCase() + best.slice(1);
    };

    // No duplica filas ya importadas (permite volver a subir el mismo Excel)
    const signature = (r: { date: string; type: string; concept: string; amount: number }) =>
      `${r.date}|${r.type}|${conceptKey(r.concept)}|${r.amount}`;
    const seen = new Map<string, number>();
    for (const r of existing) seen.set(signature(r), (seen.get(signature(r)) ?? 0) + 1);

    const batchId = randomUUID();
    const insert: unknown[][] = [];
    let skipped = 0;
    for (const r of rows) {
      const sig = signature(r), n = seen.get(sig) ?? 0;
      if (n > 0) { seen.set(sig, n - 1); skipped++; continue; }
      const key = `${r.type}|${lower(r.category)}`;
      if (!cats.has(key)) {
        const created = await c.query("INSERT INTO categories (name, type, is_savings) VALUES ($1,$2,$3) RETURNING id", [r.category, r.type, r.category === "Retiro de Ahorro"]);
        cats.set(key, created.rows[0].id);
      }
      insert.push([r.date, r.type, cats.get(key), canonical(r.type, r.concept), r.amount, r.note]);
    }
    for (let i = 0; i < insert.length; i += 500) {
      const chunk = insert.slice(i, i + 500);
      const values = chunk.map((_, j) => `($${j * 6 + 1},$${j * 6 + 2},$${j * 6 + 3},$${j * 6 + 4},$${j * 6 + 5},$${j * 6 + 6},'excel','${batchId}')`).join(",");
      await c.query(`INSERT INTO transactions (date,type,category_id,concept,amount_cents,note,source,batch_id) VALUES ${values}`, chunk.flat());
    }
    return { inserted: insert.length, skipped, removed, batchId };
  });
});
