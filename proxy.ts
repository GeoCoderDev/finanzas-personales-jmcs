import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, validSession } from "@/lib/auth";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  // Bloquea peticiones de escritura que vengan de otro sitio
  const origin = req.headers.get("origin");
  if (isApi && req.method !== "GET" && origin && new URL(origin).host !== req.headers.get("host"))
    return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  if (pathname === "/login" || pathname === "/api/auth/login") return NextResponse.next();
  if (await validSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (isApi) return NextResponse.json({ error: "Sesión expirada" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|icon.svg|manifest.webmanifest).*)"] };
