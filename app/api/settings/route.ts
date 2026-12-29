import { z } from "zod";
import { body, handler } from "@/lib/api";
import { db } from "@/lib/db";

const schema = z.object({
  initialBalance: z.number().int().min(-100_000_000_000).max(100_000_000_000).optional(),
  smallExpense: z.number().int().positive().max(100_000_000).optional(),
  caps: z.record(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), z.number().int().min(0).max(100_000_000_000)).refine((c) => Object.keys(c).length <= 240).optional(),
  dashboard: z.array(z.object({ id: z.string().max(40), visible: z.boolean(), wide: z.boolean() })).max(40).optional(),
});

export const PUT = handler(async (req) => {
  const data = await body(req, schema);
  for (const [key, value] of Object.entries(data))
    await db().query("INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2", [key, JSON.stringify(value)]);
});
