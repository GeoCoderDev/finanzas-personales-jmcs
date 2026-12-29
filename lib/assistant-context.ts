import { limitRows } from "./limits";
import { balances, budgetStatus, expenses, groupSum, incomes, insights } from "./analytics";
import { addMonths, money } from "./format";
import type { AppState } from "./types";

/** Resumen de los últimos 12 meses ya sumado, para que la IA no haga aritmética. */
export function buildContext(s: AppState) {
  const month = s.today.slice(0, 7), since = addMonths(month, -11);
  const name = new Map(s.categories.map((c) => [c.id, c.name]));
  const recent = <T extends { date: string }>(rows: T[]) => rows.filter((r) => r.date.slice(0, 7) >= since);
  const table = (rows: ReturnType<typeof expenses>, key: (t: (typeof rows)[number]) => string) =>
    groupSum(rows, key).map((g) => `${g.key} | ${money(g.amount)} | ${g.count}`).join("\n");
  const b = balances(s, month);

  return `Hoy: ${s.today}. Saldo libre ${money(b.available)}, ahorrado ${money(b.saved)}.
INGRESOS (mes | total | cantidad)
${table(recent(incomes(s)), (t) => t.date.slice(0, 7))}
GASTOS POR MES
${table(recent(expenses(s)), (t) => t.date.slice(0, 7))}
GASTOS POR MES Y CATEGORÍA
${table(recent(expenses(s)), (t) => `${t.date.slice(0, 7)} ${name.get(t.categoryId)}`)}
GASTOS POR MES Y CONCEPTO (con categoría y etiqueta)
${table(recent(expenses(s)), (t) => `${t.date.slice(0, 7)} ${t.concept} [${name.get(t.categoryId)}] ${t.tag}`)}
TOPES POR ETIQUETA/CONCEPTO/CATEGORÍA: ${limitRows(s, month).map((l) => `${l.scope} ${l.label} ${money(l.spent)}/${money(l.amount)}`).join("; ") || "ninguno"}
PRESUPUESTOS DEL MES: ${budgetStatus(s, month).map((x) => `${x.name} ${money(x.spent)}/${money(x.budget)}`).join("; ") || "sin definir"}
FONDOS: ${s.goals.map((g) => `${g.name} (${g.kind}) ${money(s.contributions.filter((c) => c.goalId === g.id).reduce((a, c) => a + c.amount, 0))}${g.target ? `/${money(g.target)}` : ""}`).join("; ") || "ninguno"}
Saldo total ${money(b.total)}, libre ${money(b.available)}, invertido ${money(b.invested)}, prestado ${money(b.lent)}.
PATRONES DETECTADOS: ${insights(s, month).map((i) => `${i.title}: ${i.detail}`).join(" / ") || "ninguno"}`;
}
