import { ApiError, GoogleGenAI, type Part } from "@google/genai";
import { HttpError } from "./api";

export const model = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

/** Modelos a probar en orden: el principal y luego los de respaldo (GEMINI_FALLBACK_MODELS, separados por coma). */
export function modelChain(env: NodeJS.ProcessEnv = process.env) {
  const fallbacks = (env.GEMINI_FALLBACK_MODELS ?? "gemini-2.5-flash,gemini-2.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
  return [...new Set([env.GEMINI_MODEL || "gemini-3.5-flash-lite", ...fallbacks])];
}

const statusOf = (e: unknown) => (e instanceof ApiError ? e.status : (e as { status?: number })?.status ?? 0);
/** Sin status = no hubo respuesta (timeout, red caída): también vale la pena reintentar. */
export const isBusy = (e: unknown) => { const s = statusOf(e); return s === 0 || s === 429 || s === 500 || s === 502 || s === 503 || s === 504; };

interface Options { models: string[]; budgetMs: number; retryDelayMs?: number; sleep?: (ms: number) => Promise<void>; now?: () => number }

/**
 * Ejecuta `call` con reintento y cambio de modelo cuando Google está saturado.
 * - 503/500/504: un reintento rápido en el mismo modelo, luego pasa al siguiente.
 * - 429 o timeout: pasa directo al siguiente modelo (otra cuota / otro servidor).
 * - 404 (modelo inexistente) y 400 en un modelo de respaldo: lo salta.
 * - 401/403 o 400 del modelo principal: error real, se corta de inmediato.
 * Todo dentro de `budgetMs`, para no chocar con el límite de la función serverless.
 */
export async function withFallback<T>(call: (model: string, timeoutMs: number) => Promise<T>, o: Options): Promise<T> {
  const now = o.now ?? Date.now, sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = now() + o.budgetMs;
  const share = Math.floor(o.budgetMs / o.models.length);
  let last: unknown;
  for (const [i, name] of o.models.entries()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const left = deadline - now();
      if (left < 2000) throw last ?? new Error("sin tiempo");
      try {
        return await call(name, Math.min(left, share));
      } catch (e) {
        last = e;
        const s = statusOf(e);
        const fatal = s === 401 || s === 403 || (s === 400 && i === 0);
        if (fatal) throw e;
        console.warn(`Gemini ${name} falló (${s || "sin respuesta"})${i < o.models.length - 1 ? ", probando otro modelo" : ""}`);
        const quickRetry = attempt === 0 && (s === 500 || s === 503 || s === 504);
        if (!quickRetry) break;
        await sleep(o.retryDelayMs ?? 1200);
      }
    }
  }
  throw last;
}

export async function generate(parts: Part[], system: string, schema?: object, budgetMs = 48000) {
  if (!process.env.GEMINI_API_KEY) throw new HttpError(503, "Falta GEMINI_API_KEY en las variables de entorno");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  try {
    const text = await withFallback(async (name, timeout) => {
      const res = await ai.models.generateContent({
        model: name,
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction: system,
          httpOptions: { timeout },
          abortSignal: AbortSignal.timeout(timeout + 1000),
          ...(schema ? { responseMimeType: "application/json", responseJsonSchema: schema } : {}),
        },
      });
      if (!res.text) throw Object.assign(new Error("respuesta vacía"), { status: 503 });
      return res.text;
    }, { models: modelChain(), budgetMs });
    return text;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error("Gemini:", e);
    const status = statusOf(e);
    if (status === 400 || status === 401 || status === 403) throw new HttpError(502, "Gemini rechazó la petición. Revisa GEMINI_API_KEY.");
    if (status === 404) throw new HttpError(502, `El modelo "${model()}" no está disponible. Cambia GEMINI_MODEL.`);
    if (isBusy(e)) throw new HttpError(503, "Los servidores de Google están saturados. Ya probé con modelos de respaldo; intenta de nuevo en un minuto o regístralo en la pestaña Manual.");
    throw new HttpError(502, "No se pudo contactar a Gemini. Intenta de nuevo.");
  }
}
