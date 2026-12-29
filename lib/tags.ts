import { TAGS, type Settings, type Tx } from "./types";

/** Una etiqueta se guarda en minúsculas, sin espacios dobles, de 1 a 24 caracteres. */
export const TAG_RE = /^[\p{L}\p{N}][\p{L}\p{N} \-]{0,23}$/u;
export const normalizeTag = (raw: string) => raw.trim().replace(/\s+/g, " ").toLowerCase();
export const validTag = (t: string) => TAG_RE.test(t);
export const tagLabel = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Colores para las etiquetas (se elige un índice). */
export const TAG_PALETTE = ["#257de0", "#f47230", "#2ca58d", "#a855f7", "#e5484d", "#d4a017", "#0ea5e9", "#64748b"];
const DEFAULT_COLOR: Record<string, number> = { planificado: 0, impulsivo: 1, imprevisto: 5, emergencia: 4 };

/** Color de una etiqueta: el que eligió el usuario o uno estable según su nombre. */
export function tagColor(settings: Pick<Settings, "tagColors">, tag: string) {
  const chosen = settings.tagColors?.[tag];
  if (chosen !== undefined && TAG_PALETTE[chosen]) return TAG_PALETTE[chosen];
  if (tag in DEFAULT_COLOR) return TAG_PALETTE[DEFAULT_COLOR[tag]];
  let h = 0;
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TAG_PALETTE[2 + (h % (TAG_PALETTE.length - 2))];
}

/** Etiquetas base + las que creó el usuario (+ las que ya usan sus movimientos, por si se borró una de la lista). */
export function allTags(settings: Pick<Settings, "tags">, txs: Pick<Tx, "tag">[] = []) {
  const out: string[] = [...TAGS];
  for (const t of [...(settings.tags ?? []), ...new Set(txs.map((x) => x.tag))]) if (t && !out.includes(t)) out.push(t);
  return out;
}
