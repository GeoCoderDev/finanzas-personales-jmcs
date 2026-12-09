"use client";
import { useState } from "react";
import { api, useStore } from "@/components/store";
import { Budgets } from "@/components/widgets";
import * as A from "@/lib/analytics";
import { addMonths, money, toCents } from "@/lib/format";

export default function Presupuestos() {
  const { state, run } = useStore();
  const month = state.today.slice(0, 7);
  const [form, setForm] = useState({ concept: "", categoryId: 0, amount: "", day: "1" });
  const expenseCats = state.categories.filter((c) => c.type === "egreso" && !c.archived);
  const average = (id: number) => {
    const months = [1, 2, 3].map((i) => addMonths(month, -i)).filter((m) => A.inMonth(state.transactions, m).length);
    return months.length ? Math.round(A.sum(state.transactions.filter((t) => t.categoryId === id && months.includes(t.date.slice(0, 7)))) / months.length) : 0;
  };
  const fixed = A.fixedStatus(state, month);
  const suggestions = A.suggestedFixed(state);

  return (
    <div className="stack">
      <h1>Presupuestos y pagos fijos</h1>
      <div className="grid">
        <section className="card">
          <h2>Límite mensual por categoría</h2>
          <table>
            <thead><tr><th>Categoría</th><th className="num">Promedio 3 meses</th><th>Límite S/</th></tr></thead>
            <tbody>{expenseCats.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td><td className="num muted">{money(average(c.id))}</td>
                <td><input key={c.budget ?? "vacio"} type="number" min="0" step="0.01" style={{ width: 110 }} aria-label={`Límite de ${c.name}`} placeholder="—"
                  defaultValue={c.budget ? c.budget / 100 : ""}
                  onBlur={(e) => {
                    const cents = toCents(e.target.value || "0");
                    const budget = cents > 0 ? cents : null;
                    if (budget !== c.budget) run(() => api("/api/categories", "PUT", { id: c.id, name: c.name, budget, isSavings: c.isSavings, archived: c.archived }), `Límite de ${c.name} guardado`);
                  }} /></td>
              </tr>
            ))}</tbody>
          </table>
        </section>
        <div className="stack">
          <section className="card"><h2>Cómo vas este mes</h2><Budgets state={state} month={month} /></section>
          <section className="card stack">
            <h2 style={{ margin: 0 }}>Pagos fijos</h2>
            <table><tbody>{fixed.map((r) => (
              <tr key={r.id}>
                <td>{r.concept}<div className="muted small">día {r.day} · {money(r.amount)}</div></td>
                <td>{r.paid ? <span className="good">✓ Pagado</span> :
                  <button onClick={() => run(() => api("/api/transactions", "POST", { source: "manual", items: [{ date: state.today, type: "egreso", categoryId: r.categoryId, concept: r.concept, amount: r.amount }] }), `${r.concept} registrado`)}>Registrar pago</button>}</td>
                <td className="num"><button className="link danger" onClick={() => run(() => api("/api/recurring", "DELETE", { id: r.id }))}>Quitar</button></td>
              </tr>
            ))}</tbody></table>
            {suggestions.length > 0 && <div className="small">Parecen pagos fijos: {suggestions.map((s) => <button key={s.concept} onClick={() => run(() => api("/api/recurring", "POST", s), "Pago fijo agregado")}>+ {s.concept}</button>)}</div>}
            <form className="entry" onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => api("/api/recurring", "POST", { concept: form.concept, categoryId: form.categoryId, amount: toCents(form.amount), day: Number(form.day) }), "Pago fijo agregado"))
                setForm({ concept: "", categoryId: 0, amount: "", day: "1" });
            }}>
              <label className="field">Concepto<input value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })} required /></label>
              <label className="field">Categoría<select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })} required>
                <option value={0} disabled>Elegir…</option>{expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="field">Monto (S/)<input type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></label>
              <label className="field">Día del mes<input type="number" min="1" max="31" value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} required /></label>
              <button className="full" disabled={!form.categoryId}>Agregar pago fijo</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
