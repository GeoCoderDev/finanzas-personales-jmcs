import { randomUUID } from "node:crypto";
import { z } from "zod";
import { body, handler, HttpError, zTx } from "@/lib/api";
import { tx } from "@/lib/db";
import { applyRules } from "@/lib/rules";
import type { Rule } from "@/lib/types";

const schema = z.object({ source: z.enum(["manual", "voz", "texto", "boleta"]), items: z.array(zTx).min(1).max(100) });

export const POST = handler(async (req) => {
  const { source, items } = await body(req, schema);
  const batchId = randomUUID();
  await tx(async (c) => {
    // Reglas automáticas: se aplican siempre al guardar, venga el movimiento de donde venga
    const rules = ((await c.query("SELECT value FROM settings WHERE key='rules'")).rows[0]?.value ?? []) as Rule[];
    const cats = rules.length ? (await c.query("SELECT id, type FROM categories")).rows : [];
    for (const original of items) {
      const t = rules.length ? applyRules(rules, original, cats).item : original;
      // El tipo del movimiento debe coincidir con el de su categoría
      const r = await c.query(
        `INSERT INTO transactions (date, type, category_id, concept, amount_cents, note, tag, source, batch_id)
         SELECT $1,$2,id,$4,$5,$6,$7,$8,$9 FROM categories WHERE id = $3 AND type = $2`,
        [t.date, t.type, t.categoryId, t.concept, t.amount, t.note, t.tag, source, batchId]);
      if (!r.rowCount) throw new HttpError(400, "La categoría no corresponde al tipo");
    }
  });
  return { batchId };
});
