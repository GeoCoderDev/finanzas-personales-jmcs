import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { COOKIE, createSession } from "@/lib/auth";
import { db } from "@/lib/db";

const digest = (s: string) => createHash("sha256").update(s).digest();

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const { rows } = await db().query(
      "SELECT count(*) FILTER (WHERE ip = $1)::int AS mine, count(*)::int AS total FROM login_failures WHERE at > now() - interval '15 minutes'", [ip]);
    if (rows[0].mine >= 8 || rows[0].total >= 50)
      return NextResponse.json({ error: "Demasiados intentos. Espera 15 minutos." }, { status: 429 });
    const { password } = await req.json().catch(() => ({ password: "" }));
    const token = await createSession(); // falla si faltan variables
    if (typeof password !== "string" || !timingSafeEqual(digest(password), digest(process.env.APP_PASSWORD!))) {
      await db().query("INSERT INTO login_failures (ip) VALUES ($1)", [ip]);
      return NextResponse.json({ error: "Contraseña incorrecta" }, { status: 401 });
    }
    await db().query("DELETE FROM login_failures WHERE ip = $1 OR at < now() - interval '1 day'", [ip]);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30, path: "/" });
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "No se pudo iniciar sesión. Revisa las variables de entorno y la base de datos." }, { status: 500 });
  }
}
