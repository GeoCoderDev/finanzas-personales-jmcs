// Puente entre el chat flotante y /registrar: "Registrar con este concepto".
const KEY = "finanzas:prefill";
export const PREFILL_EVENT = "finanzas:prefill";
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
