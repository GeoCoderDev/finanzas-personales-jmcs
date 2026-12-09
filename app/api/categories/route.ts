import { z } from "zod";
import { body, handler, zCents, zId, zText } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = handler(async (req) => {
  const c = await body(req, z.object({ name: zText, type: z.enum(["ingreso", "egreso"]) }));
  await db().query("INSERT INTO categories (name, type) VALUES ($1,$2)", [c.name, c.type]);
});

export const PUT = handler(async (req) => {
  const c = await body(req, z.object({ id: zId, name: zText, budget: zCents.nullable(), isSavings: z.boolean(), archived: z.boolean() }));
  await db().query("UPDATE categories SET name=$2, budget_cents=$3, is_savings=$4 AND type='egreso', archived=$5 WHERE id=$1",
    [c.id, c.name, c.budget, c.isSavings, c.archived]);
});
