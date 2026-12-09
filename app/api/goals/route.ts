import { z } from "zod";
import { body, handler, zCents, zDate, zId, zText } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = handler(async (req) => {
  const g = await body(req, z.object({ name: zText, target: zCents, targetDate: zDate.nullable() }));
  await db().query("INSERT INTO goals (name, target_cents, target_date) VALUES ($1,$2,$3)", [g.name, g.target, g.targetDate]);
});
export const DELETE = handler(async (req) => {
  const { id } = await body(req, z.object({ id: zId }));
  await db().query("DELETE FROM goals WHERE id=$1", [id]);
});
