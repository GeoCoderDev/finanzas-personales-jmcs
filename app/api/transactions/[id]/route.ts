import { body, handler, HttpError, zTx } from "@/lib/api";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };
const id = async (ctx: Ctx) => {
  const n = Number((await ctx.params).id);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, "Id no válido");
  return n;
};

export const PUT = handler<Ctx>(async (req, ctx) => {
  const t = await body(req, zTx);
  const r = await db().query(
    `UPDATE transactions SET date=$2, type=$3, category_id=$4, concept=$5, amount_cents=$6, note=$7, tag=$8
     WHERE id=$1 AND EXISTS (SELECT 1 FROM categories WHERE id=$4 AND type=$3)`,
    [await id(ctx), t.date, t.type, t.categoryId, t.concept, t.amount, t.note, t.tag]);
  if (!r.rowCount) throw new HttpError(400, "No se pudo actualizar");
});

export const DELETE = handler<Ctx>(async (_req, ctx) => {
  await db().query("DELETE FROM transactions WHERE id=$1", [await id(ctx)]);
});
