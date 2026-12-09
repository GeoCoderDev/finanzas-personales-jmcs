import { z } from "zod";
import { body, handler, zText } from "@/lib/api";
import { db } from "@/lib/db";

// Renombrar o fusionar conceptos en todo el historial
export const PUT = handler(async (req) => {
  const { type, from, to } = await body(req, z.object({ type: z.enum(["ingreso", "egreso"]), from: z.array(zText).min(1).max(100), to: zText }));
  const r = await db().query("UPDATE transactions SET concept=$3 WHERE type=$1 AND concept = ANY($2)", [type, from, to]);
  if (type === "egreso") await db().query("UPDATE recurring SET concept=$2 WHERE concept = ANY($1)", [from, to]);
  return { updated: r.rowCount };
});
