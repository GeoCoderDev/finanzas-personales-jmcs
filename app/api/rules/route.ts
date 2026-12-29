import { z } from "zod";
import { body, handler, HttpError } from "@/lib/api";
import { tx } from "@/lib/db";
import type { Rule } from "@/lib/types";

const read = async (c: Parameters<Parameters<typeof tx>[0]>[0]) =>
  ((await c.query("SELECT value FROM settings WHERE key='rules'")).rows[0]?.value ?? []) as Rule[];
const write = (c: Parameters<Parameters<typeof tx>[0]>[0], rules: Rule[]) =>
  c.query("INSERT INTO settings (key, value) VALUES ('rules',$1) ON CONFLICT (key) DO UPDATE SET value=$1", [JSON.stringify(rules)]);

/** Activar o desactivar una regla. */
export const PUT = handler(async (req) => {
  const { id, enabled } = await body(req, z.object({ id: z.string().max(60), enabled: z.boolean() }));
  await tx(async (c) => {
    const rules = await read(c);
    const r = rules.find((x) => x.id === id);
    if (!r) throw new HttpError(404, "Esa regla no existe");
    r.enabled = enabled;
    await write(c, rules);
  });
});

export const DELETE = handler(async (req) => {
  const { id } = await body(req, z.object({ id: z.string().max(60) }));
  await tx(async (c) => write(c, (await read(c)).filter((r) => r.id !== id)));
});
