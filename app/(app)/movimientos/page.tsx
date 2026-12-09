"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { EntryFields, toPayload, valid, type Form } from "@/components/entry";
import { api, useStore } from "@/components/store";
import { dayLabel, money, monthLabel } from "@/lib/format";
import { TAGS, type Tx } from "@/lib/types";

export default function Movimientos() {
  const { state, run } = useStore();
  const [month, setMonth] = useState(state.today.slice(0, 7));
  const [category, setCategory] = useState(0);
  const [tag, setTag] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(100);
  const [editing, setEditing] = useState<{ id: number; form: Form } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const names = new Map(state.categories.map((c) => [c.id, c.name]));
  const months = useMemo(() => [...new Set([state.today.slice(0, 7), ...state.transactions.map((t) => t.date.slice(0, 7))])].sort().reverse(), [state]);

  useEffect(() => { if (editing && !dialog.current?.open) dialog.current?.showModal(); if (!editing) dialog.current?.close(); }, [editing]);

  const rows = state.transactions.filter((t) =>
    (!month || t.date.startsWith(month)) && (!category || t.categoryId === category) && (!tag || t.tag === tag) &&
    (!search || `${t.concept} ${t.note}`.toLowerCase().includes(search.toLowerCase())));
  const total = (type: string) => rows.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);

  const edit = (t: Tx) => setEditing({ id: t.id, form: { date: t.date, type: t.type, categoryId: t.categoryId, concept: t.concept, amount: (t.amount / 100).toFixed(2), note: t.note, tag: t.tag } });

  return (
    <div className="stack">
      <div className="head"><h1>Movimientos</h1><a className="button" href="/api/export">Exportar CSV</a></div>
      <div className="row">
        <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Mes">
          <option value="">Todos los meses</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
        <select value={category} onChange={(e) => setCategory(Number(e.target.value))} aria-label="Categoría">
          <option value={0}>Todas las categorías</option>{state.categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type})</option>)}
        </select>
        <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Etiqueta">
          <option value="">Todas las etiquetas</option>{TAGS.map((t) => <option key={t}>{t}</option>)}
        </select>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar concepto o nota" aria-label="Buscar" />
      </div>
      <p className="muted" style={{ margin: 0 }}>{rows.length} registros · Ingresos {money(total("ingreso"))} · Egresos {money(total("egreso"))}</p>
      <div className="card scroll">
        <table>
          <thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Etiqueta</th><th className="num">Monto</th><th /></tr></thead>
          <tbody>
            {rows.slice(0, limit).map((t) => (
              <tr key={t.id}>
                <td className="small">{dayLabel(t.date)}</td>
                <td>{t.concept}{t.note && <div className="muted small">{t.note}</div>}</td>
                <td>{names.get(t.categoryId)}</td>
                <td>{t.tag !== "planificado" && <span className="chip">{t.tag}</span>}</td>
                <td className={`num ${t.type === "ingreso" ? "good" : ""}`}>{t.type === "ingreso" ? "+" : ""}{money(t.amount)}</td>
                <td className="num"><button className="link" onClick={() => edit(t)}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="muted">No hay movimientos con estos filtros.</p>}
        {rows.length > limit && <button onClick={() => setLimit(limit + 200)}>Ver más</button>}
      </div>
      <dialog ref={dialog} onClose={() => setEditing(null)}>
        {editing && (
          <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api(`/api/transactions/${editing.id}`, "PUT", toPayload(editing.form)), "Actualizado")) setEditing(null); }}>
            <h2>Editar movimiento</h2>
            <div className="entry"><EntryFields value={editing.form} onChange={(form) => setEditing({ ...editing, form })} /></div>
            <div className="row between">
              <button type="button" className="danger" onClick={async () => { if (confirm("¿Eliminar este movimiento?") && await run(() => api(`/api/transactions/${editing.id}`, "DELETE"), "Eliminado")) setEditing(null); }}>Eliminar</button>
              <div className="row"><button type="button" onClick={() => setEditing(null)}>Cancelar</button><button className="primary" disabled={!valid(editing.form)}>Guardar</button></div>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
