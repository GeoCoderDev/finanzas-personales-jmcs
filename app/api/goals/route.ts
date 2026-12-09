import { z } from "zod";
import { body, handler, zCents, zDate, zId, zText } from "@/lib/api";
import { db } from "@/lib/db";
import { KINDS } from "@/lib/types";

export const POST = handler(async (req) => {
  const g = await body(req, z.object({ name: zText, kind: z.enum(KINDS), target: zCents.nullable(), targetDate: zDate.nullable() }));
  await db().query("INSERT INTO goals (name, kind, target_cents, target_date) VALUES ($1,$2,$3,$4)", [g.name, g.kind, g.target, g.targetDate]);
});
export const DELETE = handler(async (req) => {
  const { id } = await body(req, z.object({ id: zId }));
  await db().query("DELETE FROM goals WHERE id=$1", [id]);
});
