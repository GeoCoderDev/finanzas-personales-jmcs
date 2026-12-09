"use client";
import { useState } from "react";
import { api, useStore } from "@/components/store";
import { knownConcepts, similarity } from "@/lib/concepts";
import * as A from "@/lib/analytics";
import { money, toCents } from "@/lib/format";
import type { Category, TxType } from "@/lib/types";

function CategoryRow({ c }: { c: Category }) {
  const { run } = useStore();
  const save = (change: Partial<Category>) => run(() => api("/api/categories", "PUT", { id: c.id, name: c.name, budget: c.budget, isSavings: c.isSavings, archived: c.archived, ...change }), "Guardado");
  return (
    <tr>
      <td><input key={c.name} defaultValue={c.name} aria-label="Nombre de categoría" onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== c.name) save({ name }); }} /></td>
      <td className="small muted">{c.type}</td>
      <td><label className="row small"><input type="checkbox" checked={c.isSavings} onChange={(e) => save({ isSavings: e.target.checked })} />{c.type === "egreso" ? "es ahorro" : "retiro de ahorro"}</label></td>
      <td><label className="row small"><input type="checkbox" checked={!c.archived} onChange={(e) => save({ archived: !e.target.checked })} />activa</label></td>
    </tr>
  );
}

export default function Ajustes() {
  const { state, run } = useStore();
  const [category, setCategory] = useState<{ name: string; type: TxType }>({ name: "", type: "egreso" });
  const [merge, setMerge] = useState<{ type: TxType; from: string; to: string }>({ type: "egreso", from: "", to: "" });
  const bal = A.balances(state, "9999-12");
  const known = knownConcepts(state.transactions);
  const names = [...new Set(state.transactions.filter((t) => t.type === merge.type).map((t) => t.concept))].sort((a, b) => a.localeCompare(b));
  // Pares de conceptos que podrían ser el mismo
  const pairs = known.flatMap((a, i) => known.slice(i + 1).filter((b) => a.type === b.type && similarity(b.concept, a.concept) >= 0.8).map((b) => ({ keep: a, drop: b }))).slice(0, 8);
  const rename = (type: TxType, from: string, to: string) => run(() => api("/api/concepts", "PUT", { type, from: [from], to }), `"${from}" ahora es "${to}"`);

  return (
    <div className="stack">
      <h1>Ajustes</h1>
      <div className="grid">
        <section className="card stack">
          <h2 style={{ margin: 0 }}>General</h2>
          <form className="stack" onSubmit={async (e) => {
            e.preventDefault();
            const real = toCents(new FormData(e.currentTarget).get("real") as string);
            if (!Number.isFinite(real)) return;
            await run(() => api("/api/settings", "PUT", { initialBalance: state.settings.initialBalance + real - bal.available }), "Saldo cuadrado");
          }}>
            <div className="small">Según la app: <b>libre {money(bal.available)}</b> · ahorrado {money(bal.saved)} · otros fondos {money(bal.invested + bal.lent + bal.other)} · total {money(bal.total)}</div>
            <div className="row"><input name="real" type="number" step="0.01" placeholder="Tu saldo libre real hoy (S/)" aria-label="Saldo libre real hoy" required /><button>Cuadrar saldo</button></div>
            <p className="muted small" style={{ margin: 0 }}>Es el saldo que tu Excel llama “Saldo”: lo que tienes para gastar, sin contar ahorros ni inversiones. Ajusta el saldo inicial para que coincida.</p>
          </form>
          <label className="field">Saldo inicial (lo que tenías antes del primer registro)
            <input key={state.settings.initialBalance} type="number" step="0.01" defaultValue={state.settings.initialBalance / 100}
              onBlur={(e) => { const v = toCents(e.target.value || "0"); if (v !== state.settings.initialBalance) run(() => api("/api/settings", "PUT", { initialBalance: v }), "Saldo inicial guardado"); }} />
          </label>
          <label className="field">Un gasto hormiga es de hasta (S/)
            <input key={state.settings.smallExpense} type="number" min="0.01" step="0.01" defaultValue={state.settings.smallExpense / 100}
              onBlur={(e) => { const v = toCents(e.target.value); if (v > 0 && v !== state.settings.smallExpense) run(() => api("/api/settings", "PUT", { smallExpense: v }), "Guardado"); }} />
          </label>
          <div><button onClick={async () => { await api("/api/auth/logout", "POST"); window.location.href = "/login"; }}>Cerrar sesión</button></div>
        </section>

        <section className="card stack">
          <h2 style={{ margin: 0 }}>Unificar conceptos</h2>
          {pairs.length > 0 && <table><tbody>{pairs.map(({ keep, drop }) => (
            <tr key={drop.concept + keep.concept}><td className="small">“{drop.concept}” → “{keep.concept}”</td>
              <td className="num"><button onClick={() => rename(keep.type, drop.concept, keep.concept)}>Unir</button></td></tr>
          ))}</tbody></table>}
          <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await rename(merge.type, merge.from, merge.to.trim())) setMerge({ ...merge, from: "", to: "" }); }}>
            <select value={merge.type} onChange={(e) => setMerge({ type: e.target.value as TxType, from: "", to: "" })} aria-label="Tipo"><option value="egreso">Egreso</option><option value="ingreso">Ingreso</option></select>
            <select value={merge.from} onChange={(e) => setMerge({ ...merge, from: e.target.value })} aria-label="Concepto a cambiar" required><option value="" disabled>Cambiar…</option>{names.map((n) => <option key={n}>{n}</option>)}</select>
            <input list="destino" value={merge.to} onChange={(e) => setMerge({ ...merge, to: e.target.value })} placeholder="por…" aria-label="Nuevo nombre" required />
            <datalist id="destino">{names.map((n) => <option key={n} value={n} />)}</datalist>
            <button disabled={!merge.from || !merge.to.trim()}>Aplicar</button>
          </form>
        </section>

        <section className="card wide stack">
          <h2 style={{ margin: 0 }}>Categorías</h2>
          <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("/api/categories", "POST", category), "Categoría creada")) setCategory({ ...category, name: "" }); }}>
            <input value={category.name} onChange={(e) => setCategory({ ...category, name: e.target.value })} placeholder="Nueva categoría" aria-label="Nueva categoría" required />
            <select value={category.type} onChange={(e) => setCategory({ ...category, type: e.target.value as TxType })} aria-label="Tipo de categoría"><option value="egreso">Egreso</option><option value="ingreso">Ingreso</option></select>
            <button>Agregar</button>
          </form>
          <div className="scroll"><table><tbody>{state.categories.map((c) => <CategoryRow key={c.id} c={c} />)}</tbody></table></div>
        </section>
      </div>
    </div>
  );
}
