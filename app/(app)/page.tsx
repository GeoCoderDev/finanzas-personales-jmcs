"use client";
import Link from "next/link";
import { useState } from "react";
import { api, useStore } from "@/components/store";
import { layout, WIDGETS } from "@/components/widgets";
import * as A from "@/lib/analytics";
import { addMonths, money, monthLabel } from "@/lib/format";
import type { Widget } from "@/lib/types";

export default function Dashboard() {
  const { state, run } = useStore();
  const [month, setMonth] = useState(state.today.slice(0, 7));
  const [draft, setDraft] = useState<Widget[] | null>(null);
  const widgets = draft ?? layout(state.settings.dashboard);
  const balance = A.balances(state, month);
  const spent = A.sum(A.inMonth(A.expenses(state), month));
  const earned = A.sum(A.inMonth(A.incomes(state), month));
  const projected = A.projection(state, month);
  const previous = A.sum(A.inMonth(A.expenses(state), addMonths(month, -1)));

  const move = (i: number, delta: number) => {
    const next = [...widgets];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    setDraft(next);
  };
  const patch = (id: string, change: Partial<Widget>) => setDraft(widgets.map((w) => (w.id === id ? { ...w, ...change } : w)));

  return (
    <div className="stack">
      <div className="head">
        <div className="row">
          <button onClick={() => setMonth(addMonths(month, -1))} aria-label="Mes anterior">‹</button>
          <h1>{monthLabel(month)}</h1>
          <button onClick={() => setMonth(addMonths(month, 1))} aria-label="Mes siguiente" disabled={month >= state.today.slice(0, 7)}>›</button>
        </div>
        <div className="row">
          <button onClick={() => setDraft(draft ? null : widgets)}>{draft ? "Cancelar" : "⚙ Elegir gráficos"}</button>
          <Link className="button" href="/registrar">+ Registrar</Link>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><span>Saldo total (acumulado)</span><strong className={balance.total < 0 ? "bad" : ""}>{money(balance.total)}</strong><small>todo tu dinero a fin de {monthLabel(month)}</small></div>
        <div className="kpi"><span>Libre para gastar</span><strong className={balance.available < 0 ? "bad" : ""}>{money(balance.available)}</strong><small>{money(balance.assigned)} en fondos · <Link href="/ahorros">ver</Link></small></div>
        <div className="kpi"><span>Ingresos del mes</span><strong>{money(earned)}</strong></div>
        <div className="kpi"><span>Egresos del mes</span><strong>{money(spent)}</strong><small>Mes anterior: {money(previous)}</small></div>
        {projected != null
          ? <div className="kpi"><span>Proyección de egresos</span><strong>{money(projected)}</strong><small>estimado al cierre del mes</small></div>
          : <div className="kpi"><span>Balance del mes</span><strong className={earned - spent < 0 ? "bad" : "good"}>{money(earned - spent)}</strong></div>}
      </div>

      {!state.transactions.length && <p className="alert">Aún no hay movimientos. <Link href="/importar">Importa tu Excel</Link> para empezar con todo tu historial.</p>}

      {draft && (
        <div className="card">
          <h2>Elige qué ver y en qué orden</h2>
          <table><tbody>{widgets.map((w, i) => (
            <tr key={w.id}>
              <td><label className="row"><input type="checkbox" checked={w.visible} onChange={(e) => patch(w.id, { visible: e.target.checked })} />{WIDGETS.find((d) => d.id === w.id)!.title}</label></td>
              <td><label className="row small"><input type="checkbox" checked={w.wide} onChange={(e) => patch(w.id, { wide: e.target.checked })} />ancho</label></td>
              <td className="num"><button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir">↑</button> <button onClick={() => move(i, 1)} disabled={i === widgets.length - 1} aria-label="Bajar">↓</button></td>
            </tr>
          ))}</tbody></table>
          <button className="primary" style={{ marginTop: 12 }} onClick={async () => { if (await run(() => api("/api/settings", "PUT", { dashboard: draft }), "Dashboard guardado")) setDraft(null); }}>Guardar</button>
        </div>
      )}

      <div className="grid">
        {widgets.filter((w) => w.visible).map((w) => {
          const def = WIDGETS.find((d) => d.id === w.id)!;
          return <section key={w.id} className={`card ${w.wide ? "wide" : ""}`}><h2>{def.title}</h2>{def.render({ state, month })}</section>;
        })}
      </div>
    </div>
  );
}
