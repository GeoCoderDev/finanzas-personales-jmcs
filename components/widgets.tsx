"use client";
import Link from "next/link";
import { useState } from "react";
import * as A from "@/lib/analytics";
import { conceptKey } from "@/lib/concepts";
import { money, shortMonth, dayLabel } from "@/lib/format";
import { KIND_LABEL, type AppState, type Widget } from "@/lib/types";
import { Columns, Donut, Lines, Ranking } from "./charts";

type Props = { state: AppState; month: string };
const categoryName = (s: AppState, id: number) => s.categories.find((c) => c.id === id)?.name ?? "?";
const byCategory = (s: AppState, rows: AppState["transactions"]) => A.groupSum(rows, (t) => t.categoryId).map((g) => ({ name: categoryName(s, g.key), amount: g.amount, rows: g.rows }));
const byConcept = (rows: AppState["transactions"]) => A.groupSum(rows, (t) => conceptKey(t.concept)).map((g) => ({ name: g.rows[0].concept, amount: g.amount, detail: `${g.count}×` }));

export function Budgets({ state, month }: Props) {
  const rows = A.budgetStatus(state, month);
  if (!rows.length) return <p className="muted">Aún no defines presupuestos. <Link href="/presupuestos">Crear</Link></p>;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {rows.map((b) => {
        const saving = state.categories.find((c) => c.id === b.id)?.isSavings;
        const level = saving ? "good" : b.ratio > 1 ? "bad" : b.ratio >= 0.8 ? "warn" : "good";
        return (
          <div key={b.id}>
            <div className="row between small"><span>{b.name} <span className={level}>{!saving && b.ratio > 1 ? "⚠ excedido " : ""}{Math.round(b.ratio * 100)}%</span></span><span className="num">{money(b.spent)} / {money(b.budget)}</span></div>
            <div className="track"><i style={{ width: `${Math.min(b.ratio, 1) * 100}%`, background: `var(--${level})` }} /></div>
          </div>
        );
      })}
    </div>
  );
}

function CategoryDetail({ state, month }: Props) {
  const groups = byCategory(state, A.inMonth(A.expenses(state), month));
  if (!groups.length) return <p className="muted">Sin gastos este mes.</p>;
  return (
    <div>
      {groups.map((g) => (
        <details key={g.name} style={{ borderBottom: "1px solid var(--grid)", padding: "6px 0" }}>
          <summary><span style={{ display: "inline-flex", justifyContent: "space-between", width: "calc(100% - 24px)" }}><span>{g.name}</span><b className="num">{money(g.amount)}</b></span></summary>
          <table><tbody>{byConcept(g.rows).map((c) => <tr key={c.name}><td>{c.name} <span className="muted small">{c.detail}</span></td><td className="num">{money(c.amount)}</td></tr>)}</tbody></table>
        </details>
      ))}
    </div>
  );
}

function ConceptBreakdown({ state, month }: Props) {
  const groups = byCategory(state, A.inMonth(A.expenses(state), month));
  const [picked, setPicked] = useState("Comida");
  const group = groups.find((g) => g.name === picked) ?? groups[0];
  if (!group) return <p className="muted">Sin gastos este mes.</p>;
  return (
    <div className="stack">
      <select value={group.name} onChange={(e) => setPicked(e.target.value)} aria-label="Categoría a detallar">{groups.map((g) => <option key={g.name}>{g.name}</option>)}</select>
      <Ranking data={byConcept(group.rows).slice(0, 12)} />
    </div>
  );
}

function Fixed({ state, month }: Props) {
  const rows = A.fixedStatus(state, month);
  if (!rows.length) return <p className="muted">Sin pagos fijos. <Link href="/presupuestos">Agregar</Link></p>;
  return (
    <table><tbody>{rows.map((r) => (
      <tr key={r.id}><td>{r.concept}<div className="muted small">{dayLabel(r.date)}</div></td>
        <td className={r.paid ? "good" : r.overdue ? "bad" : "muted"}>{r.paid ? "✓ Pagado" : r.overdue ? "⚠ Vencido" : "Pendiente"}</td>
        <td className="num">{money(r.amount)}</td></tr>
    ))}</tbody></table>
  );
}

export function Goals({ state }: { state: AppState }) {
  if (!state.goals.length) return <p className="muted">Sin fondos todavía. <Link href="/ahorros">Crear uno</Link></p>;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {state.goals.map((g) => {
        const saved = A.sum(state.contributions.filter((c) => c.goalId === g.id));
        return (
          <div key={g.id}>
            <div className="row between small"><span>{g.name} <span className="muted">{g.target ? `${Math.round((saved / g.target) * 100)}%` : KIND_LABEL[g.kind].split(" ")[0]}</span></span><span className="num">{money(saved)}{g.target ? ` / ${money(g.target)}` : ""}</span></div>
            {g.target ? <div className="track"><i style={{ width: `${Math.min(saved / g.target, 1) * 100}%`, background: "var(--s3)" }} /></div> : null}
          </div>
        );
      })}
    </div>
  );
}

export function Insights({ state, month, limit = 100 }: Props & { limit?: number }) {
  const list = A.insights(state, month).slice(0, limit);
  if (!list.length) return <p className="muted">Todavía no hay patrones que destacar. Aparecen al acumular movimientos.</p>;
  const icon = { alerta: "⛔", aviso: "⚠️", bien: "✅" };
  return <div className="stack" style={{ gap: 8 }}>{list.map((i, n) => <div key={n} className={`alert ${i.level}`}><b>{icon[i.level]} {i.title}</b><div className="small muted">{i.detail}</div></div>)}</div>;
}

export const WIDGETS: { id: string; title: string; wide?: boolean; hidden?: boolean; render: (p: Props) => React.ReactNode }[] = [
  { id: "insights", title: "Alertas y patrones", wide: true, render: (p) => <Insights {...p} limit={3} /> },
  { id: "categories", title: "Distribución de egresos", render: ({ state, month }) => <Donut data={byCategory(state, A.inMonth(A.expenses(state), month))} /> },
  { id: "flow", title: "Ingresos vs egresos (6 meses)", render: ({ state, month }) => <Columns x="label" series={[{ key: "ingresos", label: "Ingresos" }, { key: "egresos", label: "Egresos" }]} data={A.monthlyFlow(state, month).map((m) => ({ ...m, label: shortMonth(m.month) }))} /> },
  { id: "budgets", title: "Presupuesto vs real", render: (p) => <Budgets {...p} /> },
  { id: "detail", title: "Detalle por categoría", render: (p) => <CategoryDetail {...p} /> },
  { id: "pace", title: "Gasto acumulado vs mes anterior", render: ({ state, month }) => <Lines x="day" series={[{ key: "actual", label: "Este mes" }, { key: "anterior", label: "Mes anterior" }]} data={A.cumulative(state, month)} /> },
  { id: "concepts", title: "Detalle de una categoría", render: (p) => <ConceptBreakdown {...p} /> },
  { id: "fixed", title: "Pagos fijos del mes", render: (p) => <Fixed {...p} /> },
  { id: "goals", title: "Fondos y metas", render: ({ state }) => <Goals state={state} /> },
  { id: "top", title: "Top 10 conceptos", hidden: true, render: ({ state, month }) => <Ranking data={byConcept(A.inMonth(A.expenses(state), month)).slice(0, 10)} /> },
  { id: "small", title: "Gastos hormiga", hidden: true, render: ({ state, month }) => <Ranking empty="No hay gastos pequeños repetidos." data={A.smallExpenses(state, month).repeated.map((r) => ({ name: r.concept, amount: r.amount, detail: `${r.count}×` }))} /> },
  { id: "tags", title: "Gastos por etiqueta", hidden: true, render: ({ state, month }) => <Ranking data={A.groupSum(A.inMonth(A.expenses(state), month), (t) => t.tag).map((g) => ({ name: g.key, amount: g.amount, detail: `${g.count}×` }))} /> },
  { id: "weekday", title: "Gasto por día de la semana", hidden: true, render: ({ state, month }) => <Columns x="name" series={[{ key: "amount", label: "Gasto" }]} data={A.byWeekday(A.inMonth(A.expenses(state), month))} /> },
  { id: "balance", title: "Evolución del saldo", hidden: true, render: ({ state, month }) => <Lines x="label" series={[{ key: "saldo", label: "Saldo disponible" }]} data={A.monthlyFlow(state, month, 12).map((m) => ({ ...m, label: shortMonth(m.month) }))} /> },
  { id: "income", title: "Ingresos por categoría", hidden: true, render: ({ state, month }) => <Ranking data={byCategory(state, A.inMonth(A.incomes(state), month))} /> },
];

/** Respeta el orden guardado; los gráficos nuevos se agregan al final. */
export function layout(saved: Widget[]): Widget[] {
  const kept = saved.filter((w) => WIDGETS.some((d) => d.id === w.id));
  const missing = WIDGETS.filter((d) => !kept.some((w) => w.id === d.id)).map((d) => ({ id: d.id, visible: !d.hidden, wide: !!d.wide }));
  return [...kept, ...missing];
}
