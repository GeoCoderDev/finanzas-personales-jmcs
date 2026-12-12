import { z } from "zod";
import { body, handler, HttpError, zDate, zId, zText } from "@/lib/api";
import { MAX_CHANGES } from "@/lib/command";
import { tx } from "@/lib/db";
import { TAGS } from "@/lib/types";

const row = z.object({
  id: zId, date: zDate, type: z.enum(["ingreso", "egreso"]), categoryId: zId, concept: zText, amount: z.number().int().positive(),
  note: z.string().max(500), tag: z.enum(TAGS), source: z.string().max(30), batchId: z.string().uuid().nullable(),
});

/** Deshacer: vuelve a dejar los movimientos como estaban (los recrea si fueron eliminados). */
export const POST = handler(async (req) => {
  const { rows } = await body(req, z.object({ rows: z.array(row).min(1).max(MAX_CHANGES) }));
  await tx(async (c) => {
    for (const t of rows) {
      const r = await c.query(
        `INSERT INTO transactions (id, date, type, category_id, concept, amount_cents, note, tag, source, batch_id)
         SELECT $1,$2,$3,k.id,$5,$6,$7,$8,$9,$10 FROM categories k WHERE k.id=$4 AND k.type=$3
         ON CONFLICT (id) DO UPDATE SET date=EXCLUDED.date, type=EXCLUDED.type, category_id=EXCLUDED.category_id, concept=EXCLUDED.concept,
           amount_cents=EXCLUDED.amount_cents, note=EXCLUDED.note, tag=EXCLUDED.tag`,
        [t.id, t.date, t.type, t.categoryId, t.concept, t.amount, t.note, t.tag, t.source, t.batchId]);
      if (!r.rowCount) throw new HttpError(400, "No se pudo deshacer: la categoría original ya no existe");
    }
  });
  return { restored: rows.length };
});
