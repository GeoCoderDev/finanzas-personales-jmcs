"use client";
import { useMemo } from "react";
import { knownConcepts, matchConcept } from "@/lib/concepts";
import { applyRules } from "@/lib/rules";
import { toCents } from "@/lib/format";
import { TagPicker } from "@/components/tag-picker";
import type { Tag, TxType } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { ConceptCombobox } from "./concept-combobox";
import { Field } from "./field";
import { Pick } from "./pick";
import { useStore } from "./store";

export interface Form { date: string; type: TxType; categoryId: number; concept: string; amount: string; note: string; tag: Tag }

export function toPayload(f: Form) {
  return { ...f, concept: f.concept.trim(), amount: toCents(f.amount) };
}
export const valid = (f: Form) => !!f.date && !!f.concept.trim() && toCents(f.amount) > 0 && f.categoryId > 0;

/** Campos de un movimiento; sugiere conceptos ya usados. */
export function EntryFields({ value, onChange }: { value: Form; onChange: (f: Form) => void }) {
  const { state } = useStore();
  const allKnown = useMemo(() => knownConcepts(state.transactions), [state.transactions]);
  const known = allKnown;
  const ofType = useMemo(() => allKnown.filter((k) => k.type === value.type), [allKnown, value.type]);
  const set = (patch: Partial<Form>) => onChange({ ...value, ...patch });
  const categories = state.categories.filter((c) => c.type === value.type && (!c.archived || c.id === value.categoryId));

  /** Reglas automáticas: al fijar el concepto se aplican (categoría, etiqueta, nombre). */
  function ruled(f: Form): Form {
    const r = applyRules(state.settings.rules, { type: f.type, categoryId: f.categoryId, concept: f.concept, tag: f.tag }, state.categories);
    return r.applied.length ? { ...f, ...r.item } : f;
  }

  function blurConcept() {
    const exact = known.find((k) => k.type === value.type && k.concept.toLowerCase() === value.concept.trim().toLowerCase());
    const match = exact ?? matchConcept(value.concept, value.type, value.categoryId || null, known);
    if (!match) return onChange(ruled(value));
    const sure = exact || ("score" in match && match.score === 1);
    onChange(ruled(sure ? { ...value, concept: match.concept, categoryId: value.categoryId || match.categoryId } : value));
  }

  return (
    <>
      <Field label="Fecha"><Input type="date" value={value.date} onChange={(e) => set({ date: e.target.value })} required /></Field>
      <Field label="Tipo">
        <Pick label="Tipo" value={value.type} onChange={(type) => set({ type, categoryId: 0 })} options={[{ value: "egreso", label: "Egreso" }, { value: "ingreso", label: "Ingreso" }]} />
      </Field>
      <Field label="Concepto">
        <ConceptCombobox known={ofType} value={value.concept} placeholder="Ej. Almuerzo, Netflix…" required
          onChange={(concept) => set({ concept })} onCommit={blurConcept}
          onPick={(k) => onChange(ruled({ ...value, concept: k.concept, categoryId: k.categoryId }))} />
      </Field>
      <Field label="Categoría">
        <Pick label="Categoría" value={value.categoryId} onChange={(categoryId) => set({ categoryId })} placeholder="Elegir…" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
      </Field>
      <Field label="Monto (S/)"><Input type="number" inputMode="decimal" step="0.01" min="0.01" placeholder="0.00" className="tabular" value={value.amount} onChange={(e) => set({ amount: e.target.value })} required /></Field>
      <Field label="Etiqueta">
        <TagPicker value={value.tag} onChange={(tag) => set({ tag })} />
      </Field>
      <Field label="Nota" className="sm:col-span-2"><Input value={value.note} maxLength={500} placeholder="Opcional" onChange={(e) => set({ note: e.target.value })} /></Field>
    </>
  );
}
