import { jwtVerify, SignJWT } from "jose";

export const COOKIE = "finanzas_sesion";

function key() {
  const secret = process.env.AUTH_SECRET, password = process.env.APP_PASSWORD;
  if (!secret || secret.length < 32 || !password) throw new Error("Configura APP_PASSWORD y AUTH_SECRET (mínimo 32 caracteres)");
  // Cambiar la contraseña cierra todas las sesiones.
  return new TextEncoder().encode(`${secret}:${password}`);
}
export const createSession = () => new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setExpirationTime("30d").sign(key());
export async function validSession(token: string | undefined) {
  if (!token) return false;
  try { await jwtVerify(token, key()); return true; } catch { return false; }
}
