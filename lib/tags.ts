import { TAGS, type Settings, type Tx } from "./types";

/** Una etiqueta se guarda en minúsculas, sin espacios dobles, de 1 a 24 caracteres. */
export const TAG_RE = /^[\p{L}\p{N}][\p{L}\p{N} \-]{0,23}$/u;
export const normalizeTag = (raw: string) => raw.trim().replace(/\s+/g, " ").toLowerCase();
export const validTag = (t: string) => TAG_RE.test(t);
export const tagLabel = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Etiquetas base + las que creó el usuario (+ las que ya usan sus movimientos, por si se borró una de la lista). */
export function allTags(settings: Pick<Settings, "tags">, txs: Pick<Tx, "tag">[] = []) {
  const out: string[] = [...TAGS];
  for (const t of [...(settings.tags ?? []), ...new Set(txs.map((x) => x.tag))]) if (t && !out.includes(t)) out.push(t);
  return out;
}
