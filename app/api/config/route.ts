import { randomUUID } from "node:crypto";
import { z } from "zod";
import { body, handler, HttpError } from "@/lib/api";
import { applyConfig, configItem, type ConfigState } from "@/lib/config";
import { tx } from "@/lib/db";
import { TAGS } from "@/lib/types";

type Client = Parameters<Parameters<typeof tx>[0]>[0];
const KEYS = ["limits", "rules", "tags", "caps"] as const;

async function load(c: Client): Promise<ConfigState> {
  const rows = (await c.query("SELECT key, value FROM settings WHERE key = ANY($1)", [[...KEYS]])).rows;
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  return { limits: get("limits") ?? {}, rules: get("rules") ?? [], tags: get("tags") ?? [], caps: get("caps") ?? {} };
}
async function save(c: Client, cfg: ConfigState) {
  const clean = { ...cfg, tags: [...new Set(cfg.tags)].filter((t) => !(TAGS as readonly string[]).includes(t)) };
  for (const k of KEYS) await c.query("INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2", [k, JSON.stringify(clean[k])]);
}

/** Aplica topes, reglas y etiquetas de una vez (todo o nada). Devuelve cómo estaba antes, para deshacer. */
export const POST = handler(async (req) => {
  const { items } = await body(req, z.object({ items: z.array(configItem).min(1).max(20) }));
  return tx(async (c) => {
    const cats = new Set((await c.query("SELECT id FROM categories")).rows.map((r) => r.id));
    for (const it of items) {
      if (it.kind === "rule" && it.categoryId && !cats.has(it.categoryId)) throw new HttpError(400, "La categoría de la regla no existe");
      if (it.kind === "limit" && it.scope === "categoria" && !cats.has(Number(it.target))) throw new HttpError(400, "La categoría del tope no existe");
    }
    const before = await load(c);
    await save(c, applyConfig(before, items, randomUUID));
    return { before };
  });
});

/** Deshacer: vuelve a dejar la configuración como estaba. */
export const PUT = handler(async (req) => {
  const { before } = await body(req, z.object({
    before: z.object({
      limits: z.record(z.string(), z.record(z.string(), z.number().int().min(0))),
      rules: z.array(z.object({ id: z.string(), match: z.string().max(60), categoryId: z.number().int().optional(), tag: z.string().max(24).optional(), concept: z.string().max(120).optional(), enabled: z.boolean() })).max(200),
      tags: z.array(z.string().max(24)).max(60),
      caps: z.record(z.string(), z.number().int().min(0)),
    }),
  }));
  await tx((c) => save(c, before));
});
