// Convierte las filas de tu Excel (o de la hoja equivalente) en movimientos.
import { isDate, toCents } from "./format";
import type { TxType } from "./types";

/** Filas que tu Excel usaba solo para arrastrar el saldo de un mes a otro. */
const CARRY = /^(sobrante( mes)? de\b|sueldo restante acumulado|ingresos? sobrantes?)/i;
const WITHDRAWAL = /recuperaci[oó]n.*ahorro|retiro.*ahorro/i;

export interface ImportRow { date: string; type: TxType; category: string; concept: string; amount: number; note: string }

const clean = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");
const header = (v: unknown) => clean(v).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function parseDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const m = clean(v).match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/); // día/mes/año
  const iso = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : clean(v);
  return isDate(iso) ? iso : null;
}

export function parseRows(data: unknown[][]) {
  const start = data.findIndex((r) => {
    const h = r.map(header);
    return h.includes("fecha") && h.includes("concepto") && h.includes("monto");
  });
  if (start < 0) return null;
  const h = data[start].map(header);
  const col = (name: string) => h.indexOf(name);
  const [date, type, category, concept, amount] = ["fecha", "tipo", "categoria", "concepto", "monto"].map(col);
  const note = col("nota") >= 0 ? col("nota") : col("detalle");
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const ignored: ImportRow[] = [];
  data.slice(start + 1).forEach((r, i) => {
    if (!clean(r[concept]) && !clean(r[amount])) return;
    const d = parseDate(r[date]);
    const cents = typeof r[amount] === "number" ? toCents(r[amount] as number) : toCents(clean(r[amount]));
    const problem = !d ? "fecha no válida" : !clean(r[concept]) ? "sin concepto" : !(cents > 0) ? "monto no válido" : "";
    if (problem) { errors.push(`Fila ${start + i + 2}: ${problem}`); return; }
    const row: ImportRow = {
      date: d!, type: header(r[type]) === "ingreso" ? "ingreso" : "egreso",
      category: clean(r[category]) || "Otros", concept: clean(r[concept]).slice(0, 120),
      amount: cents, note: note >= 0 ? clean(r[note]).slice(0, 500) : "",
    };
    if (row.type === "ingreso" && CARRY.test(row.concept)) { ignored.push(row); return; }
    if (row.type === "ingreso" && WITHDRAWAL.test(row.concept)) row.category = "Retiro de Ahorro";
    rows.push(row);
  });
  return { rows, errors, ignored };
}
