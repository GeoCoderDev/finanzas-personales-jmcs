import { addMonths, daysInMonth, money } from "./format";
import { conceptKey } from "./concepts";
import { categoryBudget, limitRows } from "./limits";
import type { AppState, Category, Tx } from "./types";

export const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);

export function groupSum<T extends { amount: number }, K>(rows: T[], key: (r: T) => K) {
  const map = new Map<K, { key: K; amount: number; count: number; rows: T[] }>();
  for (const r of rows) {
    const k = key(r);
    const g = map.get(k) ?? { key: k, amount: 0, count: 0, rows: [] };
    g.amount += r.amount; g.count++; g.rows.push(r);
    map.set(k, g);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

const savingsIds = (cats: Category[]) => new Set(cats.filter((c) => c.isSavings).map((c) => c.id));

/** Gastos reales: los movimientos a categorías de ahorro no cuentan como gasto. */
export function expenses(s: AppState) {
  const savings = savingsIds(s.categories);
  return s.transactions.filter((t) => t.type === "egreso" && !savings.has(t.categoryId));
}
/** Ingresos reales: un ingreso en una categoría de ahorro es un retiro del ahorro, no dinero nuevo. */
export const incomes = (s: AppState) => {
  const savings = savingsIds(s.categories);
  return s.transactions.filter((t) => t.type === "ingreso" && !savings.has(t.categoryId));
};

/** Todo es acumulado hasta el mes indicado. "total" es todo tu dinero; "available" es lo que no está asignado a ningún fondo. */
export function balances(s: AppState, upToMonth: string) {
  const upTo = <T extends { date: string }>(rows: T[]) => rows.filter((r) => r.date.slice(0, 7) <= upToMonth);
  const savings = savingsIds(s.categories);
  const total = s.settings.initialBalance + sum(upTo(incomes(s))) - sum(upTo(expenses(s)));
  const inSavings = (type: string) => sum(upTo(s.transactions.filter((t) => t.type === type && savings.has(t.categoryId))));
  const savingsCat = inSavings("egreso") - inSavings("ingreso"); // aportes menos retiros
  const kindOf = new Map(s.goals.map((g) => [g.id, g.kind]));
  const by = { ahorro: 0, inversion: 0, prestamo: 0, otro: 0 };
  for (const c of upTo(s.contributions)) by[kindOf.get(c.goalId) ?? "ahorro"] += c.amount;
  const saved = savingsCat + by.ahorro;
  const assigned = saved + by.inversion + by.prestamo + by.otro;
  return { total, saved, savingsCat, invested: by.inversion, lent: by.prestamo, other: by.otro, assigned, available: total - assigned };
}

export const inMonth = <T extends { date: string }>(rows: T[], ym: string) => rows.filter((r) => r.date.startsWith(ym));

export function monthlyFlow(s: AppState, ym: string, count = 6) {
  return Array.from({ length: count }, (_, i) => addMonths(ym, i - count + 1)).map((m) => ({
    month: m, ingresos: sum(inMonth(incomes(s), m)), egresos: sum(inMonth(expenses(s), m)), saldo: balances(s, m).available,
  }));
}

/** Gasto acumulado día a día del mes elegido contra el anterior. */
export function cumulative(s: AppState, ym: string) {
  const prev = addMonths(ym, -1);
  const lastDay = ym === s.today.slice(0, 7) ? Number(s.today.slice(8)) : daysInMonth(ym);
  const cur = inMonth(expenses(s), ym), old = inMonth(expenses(s), prev);
  let a = 0, b = 0;
  return Array.from({ length: Math.max(daysInMonth(ym), daysInMonth(prev)) }, (_, i) => {
    const d = i + 1;
    a += sum(cur.filter((t) => Number(t.date.slice(8)) === d));
    b += sum(old.filter((t) => Number(t.date.slice(8)) === d));
    return { day: d, actual: d <= lastDay ? a : null, anterior: d <= daysInMonth(prev) ? b : null };
  });
}

/** Ritmo del mes frente al tope: gasto acumulado y la línea ideal para llegar justo al tope. */
export function capPace(s: AppState, ym: string) {
  const c = monthlyCap(s, ym);
  if (!c) return null;
  const dim = daysInMonth(ym), lastDay = ym === s.today.slice(0, 7) ? Number(s.today.slice(8)) : dim;
  const rows = inMonth(expenses(s), ym);
  let acc = 0;
  return Array.from({ length: dim }, (_, i) => {
    const d = i + 1;
    acc += sum(rows.filter((t) => Number(t.date.slice(8)) === d));
    return { day: d, gastado: d <= lastDay ? acc : null, tope: Math.round((c.cap * d) / dim) };
  });
}

/** Pagos fijos (registrados como recurrentes) frente al resto del gasto del mes. */
export function fixedVsVariable(s: AppState, ym: string) {
  const keys = new Set(s.recurring.map((r) => conceptKey(r.concept)));
  const rows = inMonth(expenses(s), ym);
  return [
    { name: "Pagos fijos", amount: sum(rows.filter((t) => keys.has(conceptKey(t.concept)))) },
    { name: "Variable", amount: sum(rows.filter((t) => !keys.has(conceptKey(t.concept)))) },
  ];
}

/** Gasto por etiqueta en los últimos meses (las 4 etiquetas con más gasto en el periodo). */
export function monthlyByTag(s: AppState, ym: string, count = 6) {
  const months = Array.from({ length: count }, (_, i) => addMonths(ym, i - count + 1));
  const rows = expenses(s).filter((t) => months.includes(t.date.slice(0, 7)));
  const tags = groupSum(rows, (t) => t.tag).slice(0, 4).map((g) => g.key);
  return { tags, data: months.map((m) => ({ month: m, ...Object.fromEntries(tags.map((tag) => [tag, sum(rows.filter((t) => t.date.startsWith(m) && t.tag === tag))])) })) };
}

/** Tasa de ahorro por mes: (ingresos − egresos) / ingresos, en %. */
export function savingsRate(s: AppState, ym: string, count = 6) {
  return monthlyFlow(s, ym, count).map((m) => ({ month: m.month, tasa: m.ingresos > 0 ? Math.round(((m.ingresos - m.egresos) / m.ingresos) * 100) : 0 }));
}

/** Las 6 categorías con más gasto este mes, contra el mes anterior. */
export function versusPrevious(s: AppState, ym: string) {
  const cur = inMonth(expenses(s), ym), old = inMonth(expenses(s), addMonths(ym, -1));
  const name = (id: number) => s.categories.find((c) => c.id === id)?.name ?? "?";
  return groupSum(cur, (t) => t.categoryId).slice(0, 6).map((g) => ({ name: name(g.key), actual: g.amount, anterior: sum(old.filter((t) => t.categoryId === g.key)) }));
}

export const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
export const weekday = (date: string) => (new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7;

export function byWeekday(rows: Tx[]) {
  return WEEKDAYS.map((name, i) => ({ name, amount: sum(rows.filter((t) => weekday(t.date) === i)) }));
}

/** Gastos pequeños y repetidos del mes. */
export function smallExpenses(s: AppState, ym: string) {
  const small = inMonth(expenses(s), ym).filter((t) => t.amount <= s.settings.smallExpense);
  const repeated = groupSum(small, (t) => conceptKey(t.concept)).filter((g) => g.count >= 3)
    .map((g) => ({ concept: g.rows[0].concept, amount: g.amount, count: g.count }));
  return { total: sum(small), count: small.length, repeated };
}

export function fixedStatus(s: AppState, ym: string) {
  const month = inMonth(s.transactions, ym);
  return s.recurring.map((r) => {
    const paid = month.some((t) => conceptKey(t.concept) === conceptKey(r.concept) && t.categoryId === r.categoryId);
    const day = Math.min(r.day, daysInMonth(ym));
    const date = `${ym}-${String(day).padStart(2, "0")}`;
    return { ...r, paid, date, overdue: !paid && date < s.today };
  }).sort((a, b) => a.day - b.day);
}

/** Conceptos que se repiten mes a mes con monto parecido y aún no son pagos fijos. */
export function suggestedFixed(s: AppState) {
  const current = s.today.slice(0, 7);
  const months = [1, 2, 3].map((i) => addMonths(current, -i));
  const rows = expenses(s).filter((t) => months.includes(t.date.slice(0, 7)));
  const registered = new Set(s.recurring.map((r) => conceptKey(r.concept)));
  return groupSum(rows, (t) => conceptKey(t.concept)).filter((g) => {
    if (registered.has(g.key) || g.count > 4) return false;
    if (new Set(g.rows.map((t) => t.date.slice(0, 7))).size < 3) return false;
    const avg = g.amount / g.count;
    return g.rows.every((t) => Math.abs(t.amount - avg) <= avg * 0.15);
  }).map((g) => {
    const last = g.rows.reduce((a, b) => (b.date > a.date ? b : a));
    return { concept: last.concept, categoryId: last.categoryId, amount: last.amount, day: Number(last.date.slice(8)) };
  });
}

/** Tope máximo de egresos del mes: el último definido en ese mes o antes. null si no hay (o si se quitó con 0). */
export function monthlyCap(s: AppState, ym: string) {
  const caps = s.settings.caps ?? {};
  const key = Object.keys(caps).filter((k) => k <= ym).sort().pop();
  return key && caps[key] > 0 ? { cap: caps[key], since: key } : null;
}

/** Estado frente al tope: lo gastado, lo que queda y cuánto puedes gastar por día el resto del mes. */
export function capStatus(s: AppState, ym: string) {
  const c = monthlyCap(s, ym);
  if (!c) return null;
  const spent = sum(inMonth(expenses(s), ym));
  const current = ym === s.today.slice(0, 7);
  const daysLeft = current ? daysInMonth(ym) - Number(s.today.slice(8)) + 1 : 0; // incluye hoy
  const left = c.cap - spent;
  return { cap: c.cap, since: c.since, spent, left, ratio: spent / c.cap, daysLeft, perDay: current && left > 0 && daysLeft > 0 ? Math.floor(left / daysLeft) : null };
}

/** Presupuesto del día: lo que queda del tope sin contar hoy, repartido entre los días que faltan (hoy incluido). */
export function dailyAllowance(s: AppState) {
  const ym = s.today.slice(0, 7), c = capStatus(s, ym);
  if (!c) return null;
  const todaySpent = sum(expenses(s).filter((t) => t.date === s.today));
  const day = Number(s.today.slice(8)), dim = daysInMonth(ym);
  const allowance = Math.max(0, Math.floor((c.left + todaySpent) / c.daysLeft));
  return { ...c, todaySpent, allowance, todayLeft: allowance - todaySpent, elapsed: day / dim };
}

/** «¿Puedo gastar esto?»: efecto de un gasto sobre el tope del mes y sobre el día. */
export function canSpend(s: AppState, amount: number) {
  const d = dailyAllowance(s);
  if (!d) return null;
  const leftAfter = d.left - amount;
  const daysAfter = Math.max(d.daysLeft - 1, 0); // si hoy ya gastaste esto, el resto se reparte entre los demás días
  return { ...d, leftAfter, overToday: amount > d.todayLeft, overMonth: leftAfter < 0, perDayAfter: leftAfter > 0 && daysAfter > 0 ? Math.floor(leftAfter / daysAfter) : null };
}

/** Proyección de gasto al cierre: pagos fijos pendientes + ritmo del gasto variable. */
export function projection(s: AppState, ym: string) {
  if (ym !== s.today.slice(0, 7)) return null;
  const day = Number(s.today.slice(8));
  const spent = inMonth(expenses(s), ym).filter((t) => t.date <= s.today);
  const fixedKeys = new Set(s.recurring.map((r) => conceptKey(r.concept)));
  const variable = (rows: Tx[]) => sum(rows.filter((t) => !fixedKeys.has(conceptKey(t.concept)) && t.tag !== "emergencia"));
  // Con pocos días del mes, el ritmo se mezcla con el promedio de los 3 meses previos.
  const history = [1, 2, 3].map((i) => addMonths(ym, -i)).map((m) => ({ m, v: variable(inMonth(expenses(s), m)) })).filter((x) => x.v > 0);
  const pace = variable(spent) / day;
  const usual = history.length ? history.reduce((a, x) => a + x.v / daysInMonth(x.m), 0) / history.length : pace;
  const weight = Math.min(day / 15, 1);
  const daily = pace * weight + usual * (1 - weight);
  const pending = sum(fixedStatus(s, ym).filter((r) => !r.paid));
  return Math.round(sum(spent) + pending + daily * (daysInMonth(ym) - day));
}

export function budgetStatus(s: AppState, ym: string) {
  const month = inMonth(s.transactions, ym);
  return s.categories.filter((c) => c.type === "egreso" && !c.archived).flatMap((c) => {
    const budget = categoryBudget(s, c, ym); // tope del mes si lo hay; si no, el límite fijo de la categoría
    if (!budget) return [];
    const spent = sum(month.filter((t) => t.categoryId === c.id));
    return [{ id: c.id, name: c.name, budget, spent, ratio: spent / budget }];
  }).sort((a, b) => b.ratio - a.ratio);
}

export interface Insight { level: "alerta" | "aviso" | "bien"; title: string; detail: string }

export function insights(s: AppState, ym: string): Insight[] {
  const out: Insight[] = [];
  const all = expenses(s), month = inMonth(all, ym), total = sum(month);
  const name = (id: number) => s.categories.find((c) => c.id === id)?.name ?? "?";
  const cutoff = ym === s.today.slice(0, 7) ? Number(s.today.slice(8)) : 31;

  for (const b of budgetStatus(s, ym)) {
    // En categorías de ahorro superar el monto es bueno, no una alerta.
    if (s.categories.find((c) => c.id === b.id)?.isSavings) continue;
    if (b.ratio > 1) out.push({ level: "alerta", title: `Te pasaste en ${b.name}`, detail: `${money(b.spent)} de ${money(b.budget)} (${money(b.spent - b.budget)} de más).` });
    else if (b.ratio >= 0.8) out.push({ level: "aviso", title: `${b.name} está al ${Math.round(b.ratio * 100)}%`, detail: `Te quedan ${money(b.budget - b.spent)}.` });
  }

  // Topes por etiqueta o concepto (los de categoría ya salen arriba)
  for (const l of limitRows(s, ym).filter((r) => r.scope !== "categoria")) {
    const what = l.scope === "etiqueta" ? `etiqueta «${l.label}»` : `«${l.label}»`;
    if (l.ratio > 1) out.push({ level: "alerta", title: `Te pasaste en ${what}`, detail: `${money(l.spent)} de ${money(l.amount)} (${money(l.spent - l.amount)} de más).` });
    else if (l.ratio >= 0.8) out.push({ level: "aviso", title: `${what} está al ${Math.round(l.ratio * 100)}%`, detail: `Te quedan ${money(l.amount - l.spent)} de tu tope.` });
  }

  // Comparación con los mismos días de hasta 3 meses anteriores
  const previous = [1, 2, 3].map((i) => addMonths(ym, -i)).filter((m) => inMonth(all, m).length > 0);
  if (previous.length) {
    const past = all.filter((t) => previous.includes(t.date.slice(0, 7)) && Number(t.date.slice(8)) <= cutoff);
    for (const g of groupSum(month, (t) => t.categoryId)) {
      const avg = sum(past.filter((t) => t.categoryId === g.key)) / previous.length;
      if (avg > 0 && g.amount > avg * 1.3 && g.amount - avg >= 2000)
        out.push({ level: "aviso", title: `${name(g.key)} subió ${Math.round((g.amount / avg - 1) * 100)}%`, detail: `Llevas ${money(g.amount)}; a estas alturas sueles ir en ${money(Math.round(avg))}.` });
      else if (avg > 0 && g.amount < avg * 0.7 && avg - g.amount >= 2000)
        out.push({ level: "bien", title: `Bajaste en ${name(g.key)}`, detail: `${money(g.amount)} frente a ${money(Math.round(avg))} habituales.` });
    }
  }

  const small = smallExpenses(s, ym);
  if (small.repeated.length && total > 0) {
    const t = small.repeated.slice(0, 3).map((r) => `${r.concept} (${r.count}×, ${money(r.amount)})`).join(", ");
    out.push({ level: "aviso", title: `Gastos hormiga: ${money(small.total)}`, detail: `${Math.round((small.total / total) * 100)}% del mes en montos de hasta ${money(s.settings.smallExpense)}. Más repetidos: ${t}.` });
  }

  const impulsive = month.filter((t) => t.tag === "impulsivo");
  if (impulsive.length) out.push({ level: "aviso", title: `${impulsive.length} gasto(s) impulsivo(s)`, detail: `Suman ${money(sum(impulsive))}.` });

  const recent = all.filter((t) => t.date.slice(0, 7) >= addMonths(ym, -2) && t.date.slice(0, 7) <= ym);
  const days = byWeekday(recent);
  const peak = days.reduce((a, b) => (b.amount > a.amount ? b : a));
  if (recent.length >= 20 && peak.amount > (sum(recent) / 7) * 1.5)
    out.push({ level: "aviso", title: `Gastas más los ${["lunes","martes","miércoles","jueves","viernes","sábados","domingos"][WEEKDAYS.indexOf(peak.name)]}`, detail: `Concentran ${Math.round((peak.amount / sum(recent)) * 100)}% del gasto de los últimos 3 meses.` });

  // Montos fuera de lo normal para un concepto
  const history = groupSum(all, (t) => conceptKey(t.concept));
  for (const t of month) {
    const same = history.find((g) => g.key === conceptKey(t.concept))!.rows.filter((r) => r.id !== t.id).map((r) => r.amount).sort((a, b) => a - b);
    if (same.length < 4) continue;
    const median = same[Math.floor(same.length / 2)];
    if (t.amount > median * 2.5 && t.amount - median >= 1000)
      out.push({ level: "aviso", title: `Monto inusual en ${t.concept}`, detail: `${money(t.amount)} cuando normalmente es ${money(median)}.` });
  }

  const order = { alerta: 0, aviso: 1, bien: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
