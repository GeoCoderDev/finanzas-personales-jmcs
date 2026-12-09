import { ApiError, GoogleGenAI, type Part } from "@google/genai";
import { HttpError } from "./api";

export const model = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function generate(parts: Part[], system: string, schema?: object) {
  if (!process.env.GEMINI_API_KEY) throw new HttpError(503, "Falta GEMINI_API_KEY en las variables de entorno");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  try {
    const res = await ai.models.generateContent({
      model: model(),
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: system,
        ...(schema ? { responseMimeType: "application/json", responseJsonSchema: schema } : {}),
      },
    });
    if (!res.text) throw new HttpError(502, "La IA no devolvió respuesta. Intenta de nuevo.");
    return res.text;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error("Gemini:", e);
    const status = e instanceof ApiError ? e.status : 0;
    if (status === 429) throw new HttpError(429, "Se alcanzó el límite de tu API de Gemini. Espera un momento.");
    if (status === 404) throw new HttpError(502, `El modelo "${model()}" no está disponible. Cambia GEMINI_MODEL.`);
    if (status === 400 || status === 401 || status === 403) throw new HttpError(502, "Gemini rechazó la petición. Revisa GEMINI_API_KEY.");
    throw new HttpError(502, "No se pudo contactar a Gemini. Intenta de nuevo.");
  }
}
