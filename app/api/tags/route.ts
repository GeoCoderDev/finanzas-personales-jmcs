import { z } from "zod";
import { body, handler, HttpError, zTag } from "@/lib/api";
import { tx } from "@/lib/db";
import { TAG_PALETTE } from "@/lib/tags";
import { TAGS } from "@/lib/types";

const BASE = TAGS as readonly string[];
type Client = Parameters<Parameters<typeof tx>[0]>[0];

async function read<T>(c: Client, key: string, fallback: T): Promise<T> {
  const r = await c.query("SELECT value FROM settings WHERE key=$1", [key]);
  return (r.rows[0]?.value as T) ?? fallback;
}
const write = (c: Client, key: string, value: unknown) =>
  c.query("INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2", [key, JSON.stringify(value)]);

/** Mueve el color de una etiqueta a otra (o lo quita) y guarda la lista de etiquetas propias. */
/** Al renombrar o eliminar una etiqueta, sus topes y reglas la siguen (o se quitan). */
async function moveReferences(c: Client, from: string, to: string | null) {
  const limits = await read<Record<string, Record<string, number>>>(c, "limits", {});
  const k = `etiqueta:${from}`;
  if (limits[k]) {
    if (to) limits[`etiqueta:${to}`] = { ...limits[k], ...(limits[`etiqueta:${to}`] ?? {}) };
    delete limits[k];
    await write(c, "limits", limits);
  }
  const rules = await read<{ tag?: string }[]>(c, "rules", []);
  if (rules.some((r) => r.tag === from)) {
    await write(c, "rules", (rules as { tag?: string; categoryId?: number; concept?: string }[]).map((r) => (r.tag === from ? { ...r, tag: to ?? undefined } : r)).filter((r) => r.tag || r.categoryId || r.concept));
  }
}

async function save(c: Client, tags: string[], colors: Record<string, number>) {
  await write(c, "tags", [...new Set(tags)].filter((t) => !BASE.includes(t)));
  await write(c, "tagColors", colors);
}

/** Editar una etiqueta: renombrarla (si el nuevo nombre ya existe, se unen) y/o cambiarle el color. */
export const PUT = handler(async (req) => {
  const { tag, rename, color } = await body(req, z.object({ tag: zTag, rename: zTag.optional(), color: z.number().int().min(0).max(TAG_PALETTE.length - 1).optional() }));
  await tx(async (c) => {
    const tags = await read<string[]>(c, "tags", []);
    const colors = await read<Record<string, number>>(c, "tagColors", {});
    if (rename && rename !== tag) {
      if (BASE.includes(tag)) throw new HttpError(400, "Las etiquetas base no se pueden renombrar");
      if (!tags.includes(tag)) throw new HttpError(404, "Esa etiqueta no existe");
      await c.query("UPDATE transactions SET tag=$2 WHERE tag=$1", [tag, rename]);
      await moveReferences(c, tag, rename);
      const next = tags.filter((t) => t !== tag);
      if (!BASE.includes(rename)) next.push(rename);
      if (colors[tag] !== undefined && colors[rename] === undefined && !BASE.includes(rename)) colors[rename] = colors[tag];
      delete colors[tag];
      await save(c, next, colors);
    }
    if (color !== undefined) {
      const target = rename && rename !== tag ? rename : tag;
      await save(c, tags.includes(target) || target === tag ? tags : [...tags, target], { ...colors, [target]: color });
    }
  });
});

/** Eliminar una etiqueta propia; sus movimientos pasan a otra (por defecto "planificado"). */
export const DELETE = handler(async (req) => {
  const { tag, moveTo } = await body(req, z.object({ tag: zTag, moveTo: zTag.default("planificado") }));
  if (BASE.includes(tag)) throw new HttpError(400, "Las etiquetas base no se pueden eliminar");
  if (moveTo === tag) throw new HttpError(400, "Elige otra etiqueta para los movimientos");
  await tx(async (c) => {
    const tags = await read<string[]>(c, "tags", []);
    if (!tags.includes(tag)) throw new HttpError(404, "Esa etiqueta no existe");
    if (!BASE.includes(moveTo) && !tags.includes(moveTo)) throw new HttpError(400, "La etiqueta de destino no existe");
    await c.query("UPDATE transactions SET tag=$2 WHERE tag=$1", [tag, moveTo]);
    await moveReferences(c, tag, null);
    const colors = await read<Record<string, number>>(c, "tagColors", {});
    delete colors[tag];
    await save(c, tags.filter((t) => t !== tag), colors);
  });
});
