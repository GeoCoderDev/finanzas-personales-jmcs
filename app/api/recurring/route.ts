import { z } from "zod";
import { body, handler, HttpError, zCents, zId, zText } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = handler(async (req) => {
  const r = await body(req, z.object({ concept: zText, categoryId: zId, amount: zCents, day: z.number().int().min(1).max(31) }));
  const res = await db().query(
    "INSERT INTO recurring (concept, category_id, amount_cents, day_of_month) SELECT $1,id,$3,$4 FROM categories WHERE id=$2 AND type='egreso'",
    [r.concept, r.categoryId, r.amount, r.day]);
  if (!res.rowCount) throw new HttpError(400, "Elige una categoría de egreso");
});
export const DELETE = handler(async (req) => {
  const { id } = await body(req, z.object({ id: zId }));
  await db().query("DELETE FROM recurring WHERE id=$1", [id]);
});
