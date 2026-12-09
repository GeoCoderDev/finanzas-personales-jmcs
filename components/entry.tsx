"use client";
import { useState } from "react";
import { knownConcepts, matchConcept } from "@/lib/concepts";
import { toCents } from "@/lib/format";
import { TAGS, type Tag, type TxType } from "@/lib/types";
import { useStore } from "./store";

export interface Form { date: string; type: TxType; categoryId: number; concept: string; amount: string; note: string; tag: Tag }

export function toPayload(f: Form) {
  return { ...f, concept: f.concept.trim(), amount: toCents(f.amount) };
}
export const valid = (f: Form) => !!f.date && !!f.concept.trim() && toCents(f.amount) > 0 && f.categoryId > 0;

/** Campos de un movimiento; sugiere conceptos ya usados. */
export function EntryFields({ value, onChange }: { value: Form; onChange: (f: Form) => void }) {
  const { state } = useStore();
  const [known] = useState(() => knownConcepts(state.transactions));
  const set = (patch: Partial<Form>) => onChange({ ...value, ...patch });
  const categories = state.categories.filter((c) => c.type === value.type && (!c.archived || c.id === value.categoryId));
  const list = `conceptos-${value.type}`;

  function blurConcept() {
    const exact = known.find((k) => k.type === value.type && k.concept.toLowerCase() === value.concept.trim().toLowerCase());
    const match = exact ?? matchConcept(value.concept, value.type, value.categoryId || null, known);
    if (!match) return;
    const sure = exact || ("score" in match && match.score === 1);
    if (sure) set({ concept: match.concept, categoryId: value.categoryId || match.categoryId });
  }

  return (
    <>
      <label className="field">Fecha<input type="date" value={value.date} onChange={(e) => set({ date: e.target.value })} required /></label>
      <label className="field">Tipo
        <select value={value.type} onChange={(e) => set({ type: e.target.value as TxType, categoryId: 0 })}>
          <option value="egreso">Egreso</option><option value="ingreso">Ingreso</option>
        </select>
      </label>
      <label className="field">Concepto
        <input list={list} value={value.concept} maxLength={120} onChange={(e) => set({ concept: e.target.value })} onBlur={blurConcept} required />
        <datalist id={list}>{known.filter((k) => k.type === value.type).map((k) => <option key={k.concept} value={k.concept} />)}</datalist>
      </label>
      <label className="field">Categoría
        <select value={value.categoryId} onChange={(e) => set({ categoryId: Number(e.target.value) })} required>
          <option value={0} disabled>Elegir…</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="field">Monto (S/)<input type="number" inputMode="decimal" step="0.01" min="0.01" value={value.amount} onChange={(e) => set({ amount: e.target.value })} required /></label>
      <label className="field">Etiqueta
        <select value={value.tag} onChange={(e) => set({ tag: e.target.value as Tag })}>
          {TAGS.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
        </select>
      </label>
      <label className="field full">Nota<input value={value.note} maxLength={500} placeholder="Opcional" onChange={(e) => set({ note: e.target.value })} /></label>
    </>
  );
}
