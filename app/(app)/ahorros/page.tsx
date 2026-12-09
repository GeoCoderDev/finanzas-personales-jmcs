"use client";
import { useState } from "react";
import { api, useStore } from "@/components/store";
import * as A from "@/lib/analytics";
import { dayLabel, money, toCents } from "@/lib/format";
import type { Goal } from "@/lib/types";

function GoalCard({ goal }: { goal: Goal }) {
  const { state, run } = useStore();
  const [amount, setAmount] = useState("");
  const history = state.contributions.filter((c) => c.goalId === goal.id);
  const saved = A.sum(history);
  const left = Math.max(goal.target - saved, 0);
  const monthsLeft = goal.targetDate
    ? Math.max((Number(goal.targetDate.slice(0, 4)) - Number(state.today.slice(0, 4))) * 12 + Number(goal.targetDate.slice(5, 7)) - Number(state.today.slice(5, 7)), 1)
    : null;
  // Ritmo real: aportes divididos entre los meses transcurridos desde el primero
  const first = history.at(-1)?.date;
  const elapsed = first ? (Number(state.today.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(state.today.slice(5, 7)) - Number(first.slice(5, 7)) + 1 : 0;
  const pace = elapsed ? saved / elapsed : 0;

  const add = async (sign: 1 | -1) => {
    if (await run(() => api("/api/contributions", "POST", { goalId: goal.id, date: state.today, amount: sign * toCents(amount) }), sign > 0 ? "Aporte registrado" : "Retiro registrado")) setAmount("");
  };

  return (
    <section className="card stack">
      <div className="row between"><h2 style={{ margin: 0 }}>{goal.name}</h2>
        <button className="link danger" onClick={() => { if (confirm(`¿Eliminar la meta "${goal.name}"? Lo ahorrado vuelve a tu saldo.`)) run(() => api("/api/goals", "DELETE", { id: goal.id })); }}>Eliminar</button></div>
      <div><strong style={{ fontSize: 22 }}>{money(saved)}</strong> <span className="muted">de {money(goal.target)}</span></div>
      <div className="track"><i style={{ width: `${Math.min(saved / goal.target, 1) * 100}%`, background: "var(--s3)" }} /></div>
      <p className="small muted" style={{ margin: 0 }}>
        {!left ? "🎉 ¡Meta cumplida!" : <>
          Faltan {money(left)}.
          {monthsLeft && ` Para llegar al ${dayLabel(goal.targetDate!)} aporta ${money(Math.ceil(left / monthsLeft))} al mes.`}
          {pace > 0 && ` A tu ritmo (${money(Math.round(pace))}/mes) llegas en ${Math.ceil(left / pace)} mes(es).`}
        </>}
      </p>
      <div className="row">
        <input type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Monto S/" aria-label={`Monto para ${goal.name}`} style={{ width: 130 }} />
        <button className="primary" disabled={!(toCents(amount) > 0)} onClick={() => add(1)}>Aportar</button>
        <button disabled={!(toCents(amount) > 0)} onClick={() => add(-1)}>Retirar</button>
      </div>
      {history.length > 0 && <details><summary className="small">Historial ({history.length})</summary>
        <table><tbody>{history.map((c) => <tr key={c.id}><td>{dayLabel(c.date)}</td><td className="num">{money(c.amount)}</td></tr>)}</tbody></table></details>}
    </section>
  );
}

export default function Ahorros() {
  const { state, run } = useStore();
  const [form, setForm] = useState({ name: "", target: "", targetDate: "" });
  const b = A.balances(state, "9999-12");
  return (
    <div className="stack">
      <h1>Ahorros y metas</h1>
      <div className="kpis">
        <div className="kpi"><span>Ahorrado en total</span><strong>{money(b.saved)}</strong><small>metas + categoría de ahorro</small></div>
        <div className="kpi"><span>Disponible para gastar</span><strong>{money(b.available)}</strong></div>
      </div>
      <form className="card row" onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api("/api/goals", "POST", { name: form.name, target: toCents(form.target), targetDate: form.targetDate || null }), "Meta creada")) setForm({ name: "", target: "", targetDate: "" });
      }}>
        <label className="field">Nueva meta<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Laptop, viaje, fondo de emergencia…" required /></label>
        <label className="field">Monto (S/)<input type="number" min="0.01" step="0.01" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} required /></label>
        <label className="field">Fecha objetivo (opcional)<input type="date" min={state.today} value={form.targetDate} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} /></label>
        <button className="primary" style={{ alignSelf: "flex-end" }}>Crear</button>
      </form>
      <div className="grid">{state.goals.map((g) => <GoalCard key={g.id} goal={g} />)}</div>
    </div>
  );
}
