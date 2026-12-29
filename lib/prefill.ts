// Puente entre el chat flotante y /registrar: "Registrar con este concepto".
const KEY = "finanzas:prefill";
export const PREFILL_EVENT = "finanzas:prefill";
/** Abre el chat flotante desde cualquier parte (p. ej. el botón «Antes de gastar» del inicio). */
export const OPEN_ASSISTANT_EVENT = "finanzas:open-assistant";
export const openAssistant = (mode?: string) => window.dispatchEvent(new CustomEvent(OPEN_ASSISTANT_EVENT, { detail: { mode } }));
export interface Prefill { concept: string; categoryId: number; type: "egreso" | "ingreso" }

export function sendPrefill(p: Prefill) {
  try { sessionStorage.setItem(KEY, JSON.stringify(p)); } catch { /* sin almacenamiento: se abre /registrar vacío */ }
  window.dispatchEvent(new Event(PREFILL_EVENT));
}

export function takePrefill(): Prefill | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    const p = JSON.parse(raw);
    return typeof p?.concept === "string" ? p : null;
  } catch { return null; }
}
