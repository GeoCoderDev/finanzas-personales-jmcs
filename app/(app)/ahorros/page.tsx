"use client";
import { useState } from "react";
import { api, useStore } from "@/components/store";
import * as A from "@/lib/analytics";
import { dayLabel, money, monthLabel, toCents } from "@/lib/format";
import { KIND_LABEL, KINDS, type Goal, type Kind } from "@/lib/types";

const VERBS: Record<Kind, [string, string]> = { ahorro: ["Aportar", "Retirar"], inversion: ["Invertir", "Retirar"], prestamo: ["Prestar", "Me pagaron"], otro: ["Asignar", "Retirar"] };

function FundCard({ goal }: { goal: Goal }) {
  const { state, run } = useStore();
  const [amount, setAmount] = useState("");
  const history = state.contributions.filter((c) => c.goalId === goal.id);
  const saved = A.sum(history);
  const target = goal.target;
  const left = target ? Math.max(target - saved, 0) : 0;
  const monthsLeft = target && goal.targetDate
    ? Math.max((Number(goal.targetDate.slice(0, 4)) - Number(state.today.slice(0, 4))) * 12 + Number(goal.targetDate.slice(5, 7)) - Number(state.today.slice(5, 7)), 1) : null;
  const first = history.at(-1)?.date;
  const elapsed = first ? (Number(state.today.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(state.today.slice(5, 7)) - Number(first.slice(5, 7)) + 1 : 0;
  const pace = elapsed ? saved / elapsed : 0;
  const [put, take] = VERBS[goal.kind];
  const available = A.balances(state, "9999-12").available;

  const move = async (sign: 1 | -1) => {
    if (await run(() => api("/api/contributions", "POST", { goalId: goal.id, date: state.today, amount: sign * toCents(amount) }), sign > 0 ? `${put}: registrado` : `${take}: registrado`)) setAmount("");
  };

  return (
    <section className="card stack">
      <div className="row between"><div><h2 style={{ margin: 0 }}>{goal.name}</h2><span className="chip">{KIND_LABEL[goal.kind]}</span></div>
        <button className="link danger" onClick={() => { if (confirm(`¿Eliminar "${goal.name}"? Lo asignado vuelve a tu saldo libre.`)) run(() => api("/api/goals", "DELETE", { id: goal.id })); }}>Eliminar</button></div>
      <div><strong style={{ fontSize: 22 }}>{money(saved)}</strong> {target && <span className="muted">de {money(target)}</span>}</div>
      {target && <div className="track"><i style={{ width: `${Math.min(saved / target, 1) * 100}%`, background: "var(--s3)" }} /></div>}
      {target && <p className="small muted" style={{ margin: 0 }}>
        {!left ? "🎉 ¡Meta cumplida!" : <>
          Faltan {money(left)}.
          {monthsLeft && ` Para llegar al ${dayLabel(goal.targetDate!)} aporta ${money(Math.ceil(left / monthsLeft))} al mes.`}
          {pace > 0 && ` A tu ritmo (${money(Math.round(pace))}/mes) llegas en ${Math.ceil(left / pace)} mes(es).`}
        </>}
      </p>}
      <div className="row">
        <input type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Monto S/" aria-label={`Monto para ${goal.name}`} style={{ width: 130 }} />
        <button className="primary" disabled={!(toCents(amount) > 0) || toCents(amount) > available} onClick={() => move(1)} title={toCents(amount) > available ? "Supera tu saldo libre" : ""}>{put}</button>
        <button disabled={!(toCents(amount) > 0)} onClick={() => move(-1)}>{take}</button>
      </div>
      {history.length > 0 && <details><summary className="small">Historial ({history.length})</summary>
        <table><tbody>{history.map((c) => <tr key={c.id}><td>{dayLabel(c.date)}</td><td className="num">{money(c.amount)}</td></tr>)}</tbody></table></details>}
    </section>
  );
}

export default function Ahorros() {
  const { state, run } = useStore();
  const blank = { name: "", kind: "ahorro" as Kind, target: "", targetDate: "" };
  const [form, setForm] = useState(blank);
  const b = A.balances(state, "9999-12");
  const savings = state.categories.filter((c) => c.isSavings).map((c) => c.id);
  const byMonth = A.groupSum(state.transactions.filter((t) => t.type === "egreso" && savings.includes(t.categoryId)), (t) => t.date.slice(0, 7)).sort((x, y) => (x.key < y.key ? 1 : -1));
  const rows: [string, number, string][] = [["Ahorrado", b.saved, "fondos de ahorro + categoría de ahorro"], ["Invertido", b.invested, "ETFs y otras inversiones"], ["Prestado", b.lent, "dinero que te deben"], ["Otros fondos", b.other, ""]];

  return (
    <div className="stack">
      <h1>Ahorros y fondos</h1>
      <p className="muted" style={{ margin: 0 }}>Todo acumulado desde tu primer registro. Tu saldo total se reparte entre lo libre y tus fondos.</p>
      <div className="kpis">
        <div className="kpi"><span>Saldo total</span><strong>{money(b.total)}</strong><small>todo tu dinero</small></div>
        <div className="kpi"><span>Libre para gastar</span><strong className={b.available < 0 ? "bad" : "good"}>{money(b.available)}</strong></div>
        {rows.filter(([, v], i) => v !== 0 || i === 0).map(([label, value, hint]) => <div className="kpi" key={label}><span>{label}</span><strong>{money(value)}</strong><small>{hint}</small></div>)}
      </div>
      {b.available < 0 && <p className="alert alerta">Tus fondos suman más que tu saldo total. Revisa el saldo en Ajustes → Cuadrar saldo.</p>}

      {b.savingsCat !== 0 && (
        <details className="card"><summary><b>Ahorro registrado como gasto</b> — {money(b.savingsCat)} acumulado</summary>
          <p className="muted small">Son tus movimientos en categorías marcadas “es ahorro”. Cuentan como ahorrado, no como gasto.</p>
          <table><tbody>{byMonth.map((m) => <tr key={m.key}><td>{monthLabel(m.key)}</td><td className="muted small">{m.count} mov.</td><td className="num">{money(m.amount)}</td></tr>)}</tbody></table>
        </details>
      )}

      <form className="card row" onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api("/api/goals", "POST", { name: form.name, kind: form.kind, target: form.target ? toCents(form.target) : null, targetDate: form.targetDate || null }), "Fondo creado")) setForm(blank);
      }}>
        <label className="field">Nuevo fondo<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ETF S&P 500, préstamo a Juan, laptop…" required /></label>
        <label className="field">Tipo<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label className="field">Meta S/ (opcional)<input type="number" min="0.01" step="0.01" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></label>
        <label className="field">Fecha objetivo (opcional)<input type="date" min={state.today} value={form.targetDate} disabled={!form.target} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} /></label>
        <button className="primary" style={{ alignSelf: "flex-end" }}>Crear</button>
      </form>
      <div className="grid">{state.goals.map((g) => <FundCard key={g.id} goal={g} />)}</div>
    </div>
  );
}
