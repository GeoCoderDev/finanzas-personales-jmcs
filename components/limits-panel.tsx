"use client";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AiOrder } from "@/components/ai-order";
import { Meter } from "@/components/charts";
import { ConceptCombobox } from "@/components/concept-combobox";
import { Field } from "@/components/field";
import { Empty } from "@/components/page";
import { Pick } from "@/components/pick";
import { api, useStore } from "@/components/store";
import * as A from "@/lib/analytics";
import { knownConcepts } from "@/lib/concepts";
import type { ConfigItem, ConfigState } from "@/lib/config";
import { addMonths, money, monthLabel, toCents } from "@/lib/format";
import { conceptKey } from "@/lib/concepts";
import { limitRows, SCOPE_LABEL } from "@/lib/limits";
import { allTags, tagLabel } from "@/lib/tags";
import type { LimitScope } from "@/lib/types";

/** Topes de gasto por mes: general, por etiqueta, por categoría y por concepto. */
export function LimitsPanel() {
  const { state, refresh } = useStore();
  const current = state.today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const [form, setForm] = useState<{ scope: LimitScope; tag: string; categoryId: number; concept: string; amount: string }>({ scope: "etiqueta", tag: "impulsivo", categoryId: 0, concept: "", amount: "" });
  const rows = limitRows(state, month);
  const cap = A.monthlyCap(state, month);
  const spent = A.sum(A.inMonth(A.expenses(state), month));
  const known = useMemo(() => knownConcepts(state.transactions).filter((k) => k.type === "egreso"), [state.transactions]);
  const cats = state.categories.filter((c) => c.type === "egreso" && !c.archived);

  async function save(items: ConfigItem[], text: string) {
    try {
      const r = await api<{ before: ConfigState }>("/api/config", "POST", { items });
      await refresh();
      toast.success(text, { duration: 12000, action: { label: "Deshacer", onClick: async () => { try { await api("/api/config", "PUT", { before: r.before }); await refresh(); } catch (e) { toast.error((e as Error).message); } } } });
      return true;
    } catch (e) { toast.error((e as Error).message); return false; }
  }

  const target = form.scope === "etiqueta" ? form.tag : form.scope === "categoria" ? String(form.categoryId) : conceptKey(form.concept);
  const amount = toCents(form.amount);
  const canAdd = amount > 0 && !!target && target !== "0";

  return (
    <div className="grid gap-4">
      <AiOrder placeholder="Ej. máximo 150 al mes en Comida, y 100 para impulsivo" examples={["tope de 40 en café", "no más de 100 en gastos impulsivos este mes"]} />

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center rounded-lg border bg-card shadow-xs">
          <Button variant="ghost" size="icon" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mes anterior"><ChevronLeft /></Button>
          <span className="min-w-32 text-center text-sm font-medium">{monthLabel(month)}</span>
          <Button variant="ghost" size="icon" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mes siguiente"><ChevronRight /></Button>
        </div>
        {month !== current && <Button variant="ghost" size="sm" onClick={() => setMonth(current)}>Ir a este mes</Button>}
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">Un tope rige desde el mes en que lo defines hasta que lo cambies en otro mes. Cámbialo aquí para un mes concreto y los siguientes lo heredan.</p>

      <Card>
        <CardHeader><CardTitle className="text-base">Tope general del mes</CardTitle><CardDescription>Lo máximo que quieres gastar en total.</CardDescription></CardHeader>
        <CardContent className="grid gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <Input key={`${month}-${cap?.cap ?? 0}`} type="number" min="0" step="0.01" className="w-36 tabular" aria-label="Tope general" placeholder="Sin tope" defaultValue={cap ? cap.cap / 100 : ""}
              onBlur={(e) => { const c = toCents(e.target.value || "0"); if (c !== (cap?.cap ?? 0)) save([{ kind: "cap", month, amount: c }], c ? "Tope general guardado" : "Tope general quitado"); }} />
            <span className="text-sm text-muted-foreground">Gastado: {money(spent)}{cap ? ` · ${Math.round((spent / cap.cap) * 100)}%` : ""}</span>
          </div>
          {cap && <Meter value={spent / cap.cap} tone={spent > cap.cap ? "bad" : spent / cap.cap >= 0.85 ? "warn" : "good"} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Topes por etiqueta, categoría o concepto</CardTitle><CardDescription>Se guarda al salir de cada monto.</CardDescription></CardHeader>
        <CardContent className="grid gap-4">
          {!rows.length && <Empty>Aún no hay topes para {monthLabel(month)}. Agrega uno abajo o pídeselo a la IA.</Empty>}
          {rows.map((r) => (
            <div key={r.key} className="grid gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2"><Badge variant="secondary" className="font-normal">{SCOPE_LABEL[r.scope]}</Badge><span className="truncate font-medium">{r.label}</span></div>
                <div className="flex items-center gap-1.5">
                  <Input key={`${month}-${r.key}-${r.amount}`} type="number" min="0.01" step="0.01" className="h-8 w-28 text-right tabular" aria-label={`Tope de ${r.label}`} defaultValue={r.amount / 100}
                    onBlur={(e) => { const c = toCents(e.target.value || "0"); if (c > 0 && c !== r.amount) save([{ kind: "limit", scope: r.scope, target: r.target, month, amount: c }], `Tope de ${r.label} guardado`); }} />
                  <Button variant="ghost" size="icon" className="size-8 text-bad" aria-label={`Quitar tope de ${r.label}`} onClick={() => save([{ kind: "limit", scope: r.scope, target: r.target, month, amount: 0 }], `Tope de ${r.label} quitado`)}><Trash2 /></Button>
                </div>
              </div>
              <Meter value={r.ratio} tone={r.ratio > 1 ? "bad" : r.ratio >= 0.8 ? "warn" : "good"} />
              <div className="flex justify-between text-xs text-muted-foreground tabular">
                <span>{money(r.spent)} de {money(r.amount)} · {Math.round(r.ratio * 100)}%{r.ratio > 1 ? ` · te pasaste ${money(r.spent - r.amount)}` : ` · quedan ${money(r.amount - r.spent)}`}</span>
                {r.since !== month && <span>heredado de {monthLabel(r.since)}</span>}
              </div>
            </div>
          ))}

          <form className="grid gap-3 border-t pt-4 sm:grid-cols-[9rem_1fr_9rem_auto]" onSubmit={async (e) => {
            e.preventDefault();
            if (!canAdd) return;
            const label = form.scope === "categoria" ? cats.find((c) => c.id === form.categoryId)?.name : form.scope === "etiqueta" ? tagLabel(form.tag) : form.concept.trim();
            if (await save([{ kind: "limit", scope: form.scope, target, month, amount }], `Tope de ${label} guardado`)) setForm({ ...form, amount: "", concept: "" });
          }}>
            <Field label="Aplicar a"><Pick<LimitScope> label="Aplicar a" value={form.scope} onChange={(scope) => setForm({ ...form, scope })} options={(["etiqueta", "categoria", "concepto"] as const).map((v) => ({ value: v, label: SCOPE_LABEL[v] }))} /></Field>
            <Field label={SCOPE_LABEL[form.scope]}>
              {form.scope === "etiqueta" && <Pick<string> label="Etiqueta" value={form.tag} onChange={(tag) => setForm({ ...form, tag })} options={allTags(state.settings, state.transactions).map((t) => ({ value: t, label: tagLabel(t) }))} />}
              {form.scope === "categoria" && <Pick<number> label="Categoría" value={form.categoryId} onChange={(categoryId) => setForm({ ...form, categoryId })} placeholder="Elegir…" options={cats.map((c) => ({ value: c.id, label: c.name }))} />}
              {form.scope === "concepto" && <ConceptCombobox known={known} value={form.concept} placeholder="Ej. Café" onChange={(concept) => setForm({ ...form, concept })} onPick={(k) => setForm({ ...form, concept: k.concept })} />}
            </Field>
            <Field label="Tope al mes (S/)"><Input type="number" min="0.01" step="0.01" inputMode="decimal" className="tabular" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" /></Field>
            <div className="flex items-end"><Button disabled={!canAdd}><Plus /> Agregar</Button></div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
