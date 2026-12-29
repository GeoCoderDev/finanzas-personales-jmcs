import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { COOKIE, validSession } from "./auth";
import { isDate } from "./format";
import { normalizeTag, validTag } from "./tags";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Envuelve una ruta: verifica sesión y traduce errores. */
export function handler<C>(fn: (req: Request, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    try {
      if (!(await validSession((await cookies()).get(COOKIE)?.value))) throw new HttpError(401, "Sesión expirada");
      return NextResponse.json((await fn(req, ctx)) ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof z.ZodError) return NextResponse.json({ error: `Dato no válido: ${e.issues[0].path.join(".")}` }, { status: 400 });
      const code = (e as { code?: string }).code;
      if (code === "23505") return NextResponse.json({ error: "Ya existe uno con ese nombre" }, { status: 409 });
      if (code === "23503") return NextResponse.json({ error: "Categoría no válida o en uso" }, { status: 409 });
      console.error(e);
      return NextResponse.json({ error: "Error del servidor. Revisa los logs." }, { status: 500 });
    }
  };
}

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let json: unknown;
  try { json = await req.json(); } catch { throw new HttpError(400, "Cuerpo no válido"); }
  return schema.parse(json);
}

export const zDate = z.string().refine(isDate);
export const zCents = z.number().int().positive().max(100_000_000_000);
export const zId = z.number().int().positive();
export const zText = z.string().trim().min(1).max(120);
/** Etiqueta: base o creada por el usuario. */
export const zTag = z.string().transform(normalizeTag).refine(validTag, "Etiqueta no válida (1 a 24 letras, números, espacios o guiones)");

export const zTx = z.object({
  date: zDate,
  type: z.enum(["ingreso", "egreso"]),
  categoryId: zId,
  concept: zText,
  amount: zCents,
  note: z.string().trim().max(500).default(""),
  tag: zTag.default("planificado"),
});
