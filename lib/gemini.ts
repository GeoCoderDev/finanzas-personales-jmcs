import { ApiError, GoogleGenAI, type Part } from "@google/genai";
import { HttpError } from "./api";

export const model = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

/** Modelos a probar en orden: el principal y luego los de respaldo (GEMINI_FALLBACK_MODELS, separados por coma). */
export function modelChain(env: NodeJS.ProcessEnv = process.env) {
<<<<<<< HEAD
  const fallbacks = (env.GEMINI_FALLBACK_MODELS ?? "gemini-2.5-flash,gemini-2.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
=======
  const fallbacks = (env.GEMINI_FALLBACK_MODELS ?? "gemini-3.8-flash,gemini-3.1-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
>>>>>>> 9763dea (Se agregan funcionalidades de modificacion de movimientos por ia)
  return [...new Set([env.GEMINI_MODEL || "gemini-3.5-flash-lite", ...fallbacks])];
}

const statusOf = (e: unknown) => (e instanceof ApiError ? e.status : (e as { status?: number })?.status ?? 0);
/** Sin status = no hubo respuesta (timeout, red caída): también vale la pena reintentar. */
export const isBusy = (e: unknown) => { const s = statusOf(e); return s === 0 || s === 429 || s === 500 || s === 502 || s === 503 || s === 504; };

<<<<<<< HEAD
=======
/**
 * De la lista de modelos de la cuenta, elige los de texto "flash" estables (sin preview/tts/live/imagen),
 * del más nuevo al más viejo. Así el respaldo sigue funcionando cuando Google retira un nombre.
 */
export function pickModels(models: { name?: string; supportedActions?: string[] }[], exclude: string[] = [], max = 3) {
  const version = (n: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? 0);
  return models
    .filter((m) => !m.supportedActions || m.supportedActions.includes("generateContent"))
    .map((m) => (m.name ?? "").replace(/^models\//, ""))
    .filter((n) => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(n) && !exclude.includes(n))
    .sort((a, b) => version(b) - version(a) || Number(a.endsWith("-lite")) - Number(b.endsWith("-lite")))
    .slice(0, max);
}

// Modelos que dieron 404 (retirados): no se vuelven a intentar por un rato. Y los descubiertos, cacheados.
const dead = new Map<string, number>();
let discovered: { at: number; names: { name?: string; supportedActions?: string[] }[] } | null = null;
const HOUR = 3600_000;

>>>>>>> 9763dea (Se agregan funcionalidades de modificacion de movimientos por ia)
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
  const started = Date.now();
  const tried: string[] = [];

  const attempt = (models: string[]) => withFallback(async (name, timeout) => {
    if (!tried.includes(name)) tried.push(name);
    try {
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
    } catch (e) {
      if (statusOf(e) === 404) dead.set(name, Date.now());
      throw e;
    }
  }, { models, budgetMs: Math.max(budgetMs - (Date.now() - started), 4000) });

  try {
<<<<<<< HEAD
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
=======
    const alive = modelChain().filter((m) => !((dead.get(m) ?? 0) > Date.now() - HOUR / 2));
    try {
      return await attempt(alive.length ? alive : modelChain());
    } catch (e) {
      // Ningún modelo configurado existe (Google los retira cada tanto): buscar los vigentes en la cuenta
      if (statusOf(e) !== 404) throw e;
      if (!discovered || discovered.at < Date.now() - HOUR) {
        const names: { name?: string; supportedActions?: string[] }[] = [];
        for await (const m of await ai.models.list({ config: { pageSize: 100 } })) names.push(m);
        discovered = { at: Date.now(), names };
      }
      const extra = pickModels(discovered.names, tried);
      if (!extra.length) throw e;
      console.warn(`Gemini: ningún modelo configurado existe (${tried.join(", ")}); probando ${extra.join(", ")}. Actualiza GEMINI_MODEL.`);
      return await attempt(extra);
    }
>>>>>>> 9763dea (Se agregan funcionalidades de modificacion de movimientos por ia)
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error("Gemini:", e);
    const status = statusOf(e);
    if (status === 400 || status === 401 || status === 403) throw new HttpError(502, "Gemini rechazó la petición. Revisa GEMINI_API_KEY.");
<<<<<<< HEAD
    if (status === 404) throw new HttpError(502, `El modelo "${model()}" no está disponible. Cambia GEMINI_MODEL.`);
=======
    if (status === 404) throw new HttpError(502, `Ningún modelo de Gemini está disponible (probé: ${tried.join(", ")}). Cambia GEMINI_MODEL por uno vigente.`);
>>>>>>> 9763dea (Se agregan funcionalidades de modificacion de movimientos por ia)
    if (isBusy(e)) throw new HttpError(503, "Los servidores de Google están saturados. Ya probé con modelos de respaldo; intenta de nuevo en un minuto o regístralo en la pestaña Manual.");
    throw new HttpError(502, "No se pudo contactar a Gemini. Intenta de nuevo.");
  }
}
