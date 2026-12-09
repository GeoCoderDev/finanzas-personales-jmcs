import { z } from "zod";
import { body, handler, HttpError, zDate, zId } from "@/lib/api";
import { tx } from "@/lib/db";

export const POST = handler(async (req) => {
  const c = await body(req, z.object({ goalId: zId, date: zDate, amount: z.number().int().min(-100_000_000_000).max(100_000_000_000).refine((n) => n !== 0) }));
  await tx(async (db) => {
    const goal = await db.query("SELECT id FROM goals WHERE id=$1 FOR UPDATE", [c.goalId]);
    if (!goal.rowCount) throw new HttpError(404, "La meta no existe");
    const { rows } = await db.query("SELECT COALESCE(sum(amount_cents),0)::bigint AS saved FROM contributions WHERE goal_id=$1", [c.goalId]);
    if (Number(rows[0].saved) + c.amount < 0) throw new HttpError(400, "No puedes retirar más de lo ahorrado");
    await db.query("INSERT INTO contributions (goal_id, date, amount_cents) VALUES ($1,$2,$3)", [c.goalId, c.date, c.amount]);
  });
});
