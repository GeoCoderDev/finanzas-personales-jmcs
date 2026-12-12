import { z } from "zod";
import { body, handler, HttpError, zId, zText } from "@/lib/api";
import { tx } from "@/lib/db";
import { MAX_CHANGES } from "@/lib/command";
import { TAGS } from "@/lib/types";

const update = z.object({
  id: zId,
  categoryId: z.number().int().min(0).optional(), // 0 = la categoría nueva
  concept: zText.optional(),
  tag: z.enum(TAGS).optional(),
  note: z.string().max(500).optional(),
});
const schema = z.object({
  updates: z.array(update).max(MAX_CHANGES).default([]),
  remove: z.array(zId).max(MAX_CHANGES).default([]),
  newCategory: z.object({ name: zText, type: z.enum(["ingreso", "egreso"]) }).optional(),
});

const SNAPSHOT = `SELECT id, date, type, category_id AS "categoryId", concept, amount_cents AS amount, note, tag, source, batch_id AS "batchId" FROM transactions WHERE id = ANY($1)`;

/** Aplica cambios en bloque (todo o nada) y devuelve cómo estaban antes, para poder deshacer. */
export const POST = handler(async (req) => {
  const { updates, remove, newCategory } = await body(req, schema);
  if (!updates.length && !remove.length) throw new HttpError(400, "No hay nada que aplicar");

  return tx(async (c) => {
    const ids = [...new Set([...updates.map((u) => u.id), ...remove])];
    const before = (await c.query(SNAPSHOT, [ids])).rows;

    let created = 0;
    if (updates.some((u) => u.categoryId === 0)) {
      if (!newCategory) throw new HttpError(400, "Falta la categoría nueva");
      const found = await c.query("SELECT id FROM categories WHERE lower(name)=lower($1) AND type=$2 LIMIT 1", [newCategory.name, newCategory.type]);
      created = found.rows[0]?.id ?? (await c.query("INSERT INTO categories (name, type) VALUES ($1,$2) RETURNING id", [newCategory.name, newCategory.type])).rows[0].id;
    }

    for (const u of updates) {
      const vals: unknown[] = [u.id], sets: string[] = [];
      let where = "id=$1";
      const add = (col: string, v: unknown) => { vals.push(v); sets.push(`${col}=$${vals.length}`); return vals.length; };
      if (u.categoryId !== undefined) {
        const n = add("category_id", u.categoryId === 0 ? created : u.categoryId);
        where += ` AND EXISTS (SELECT 1 FROM categories k WHERE k.id=$${n} AND k.type=transactions.type)`; // el tipo debe coincidir
      }
      if (u.concept !== undefined) add("concept", u.concept);
      if (u.tag !== undefined) add("tag", u.tag);
      if (u.note !== undefined) add("note", u.note);
      if (!sets.length) continue;
      const r = await c.query(`UPDATE transactions SET ${sets.join(", ")} WHERE ${where}`, vals);
      if (!r.rowCount) throw new HttpError(400, "Un movimiento ya no existe o la categoría no corresponde a su tipo; no se aplicó nada");
    }
    const removed = remove.length ? (await c.query("DELETE FROM transactions WHERE id = ANY($1)", [remove])).rowCount : 0;
    return { updated: updates.length, removed, before };
  });
});
