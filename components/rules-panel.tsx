"use client";
import { useState } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AiOrder } from "@/components/ai-order";
import { Field } from "@/components/field";
import { Empty } from "@/components/page";
import { Pick } from "@/components/pick";
import { api, useStore } from "@/components/store";
import { planSchema, resolveCommand, type Preview } from "@/lib/command";
import type { ConfigState } from "@/lib/config";
import { allTags, normalizeTag, tagLabel, validTag } from "@/lib/tags";
import type { Rule } from "@/lib/types";

const NONE = "__ninguna__";

/** Reglas automáticas: «si el concepto contiene X → categoría / etiqueta / concepto». */
export function RulesPanel() {
  const { state, refresh, run } = useStore();
  const rules = state.settings.rules ?? [];
  const [form, setForm] = useState({ match: "", categoryId: 0, tag: NONE, concept: "" });
  const [applying, setApplying] = useState<{ rule: Rule; preview: Preview | null; message: string } | null>(null);
  const cats = state.categories.filter((c) => !c.archived);
  const catName = (id?: number) => state.categories.find((c) => c.id === id)?.name;
  const tags = allTags(state.settings, state.transactions);
  const can = !!form.match.trim() && (form.categoryId > 0 || form.tag !== NONE || !!form.concept.trim());

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!can) return;
    try {
      const r = await api<{ before: ConfigState }>("/api/config", "POST", { items: [{ kind: "rule", match: form.match.trim(), categoryId: form.categoryId || undefined, tag: form.tag === NONE ? undefined : form.tag, concept: form.concept.trim() || undefined }] });
      await refresh();
      setForm({ match: "", categoryId: 0, tag: NONE, concept: "" });
      toast.success("Regla guardada", { action: { label: "Deshacer", onClick: async () => { await api("/api/config", "PUT", { before: r.before }).catch(() => null); await refresh(); } } });
    } catch (err) { toast.error((err as Error).message); }
  }

  /** Calcula qué movimientos ya registrados cambiarían si se aplicara la regla. */
  function previewExisting(rule: Rule) {
    const plan = planSchema.parse({
      action: "update", filter: { conceptContains: [rule.match] },
      set: { category: catName(rule.categoryId) ?? "", tag: rule.tag ?? "", concept: rule.concept ?? "" },
    });
    const r = resolveCommand(plan, { categories: state.categories, transactions: state.transactions, tags });
    setApplying({ rule, preview: r.ok ? r.preview : null, message: r.ok ? "" : r.message });
  }

  async function applyExisting() {
    const p = applying?.preview;
    if (!p) return;
    try {
      const r = await api<{ updated: number; before: unknown[] }>("/api/transactions/bulk", "POST", { updates: p.updates, remove: [], newCategory: p.newCategory });
      await refresh();
      setApplying(null);
      toast.success(`${r.updated} movimientos actualizados`, { duration: 15000, action: { label: "Deshacer", onClick: async () => { try { await api("/api/transactions/restore", "POST", { rows: r.before }); await refresh(); toast.success("Cambios deshechos"); } catch (e) { toast.error((e as Error).message); } } } });
    } catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="grid gap-4">
      <AiOrder placeholder="Ej. todo lo de pichanga siempre va en Deportes" examples={["lo de pichanga va en Deportes con etiqueta salida", "cuando diga taxi ponlo como Pasajes"]} />

      <Card>
        <CardHeader><CardTitle className="text-base">Tus reglas</CardTitle><CardDescription>Se aplican solas cada vez que registras (manual, voz o boleta). Las ves en la revisión antes de guardar.</CardDescription></CardHeader>
        <CardContent className="grid gap-3">
          {!rules.length && <Empty>Aún no tienes reglas. Crea la primera abajo o pídesela a la IA.</Empty>}
          {rules.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
              <Switch checked={r.enabled} onCheckedChange={(enabled) => run(() => api("/api/rules", "PUT", { id: r.id, enabled }))} aria-label={`Activar regla ${r.match}`} />
              <div className="min-w-0 flex-1">
                <div>Si el concepto contiene <Badge variant="secondary" className="font-medium">{r.match}</Badge></div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                  <span>→</span>
                  {r.categoryId && <Badge variant="outline" className="font-normal">categoría {catName(r.categoryId) ?? "?"}</Badge>}
                  {r.tag && <Badge variant="outline" className="font-normal">etiqueta {tagLabel(r.tag)}</Badge>}
                  {r.concept && <Badge variant="outline" className="font-normal">concepto {r.concept}</Badge>}
                </div>
              </div>
              <Button variant="outline" size="sm" className="h-8" onClick={() => previewExisting(r)}><Wand2 /> Aplicar a lo ya registrado</Button>
              <Button variant="ghost" size="icon" className="size-8 text-bad" aria-label={`Eliminar regla ${r.match}`} onClick={() => run(() => api("/api/rules", "DELETE", { id: r.id }), "Regla eliminada")}><Trash2 /></Button>
            </div>
          ))}

          <form className="grid gap-3 border-t pt-4 sm:grid-cols-2" onSubmit={add}>
            <Field label="Si el concepto contiene" className="sm:col-span-2"><Input value={form.match} maxLength={60} onChange={(e) => setForm({ ...form, match: e.target.value })} placeholder="Ej. pichanga" /></Field>
            <Field label="Poner categoría"><Pick<number> label="Categoría" value={form.categoryId} onChange={(categoryId) => setForm({ ...form, categoryId })} placeholder="No cambiar" options={[{ value: 0, label: "No cambiar" }, ...cats.map((c) => ({ value: c.id, label: `${c.name} (${c.type})` }))]} /></Field>
            <Field label="Poner etiqueta"><Pick<string> label="Etiqueta" value={form.tag} onChange={(tag) => setForm({ ...form, tag })} options={[{ value: NONE, label: "No cambiar" }, ...tags.map((t) => ({ value: t, label: tagLabel(t) }))]} /></Field>
            <Field label="Renombrar concepto a (opcional)" className="sm:col-span-2" hint="Útil para unificar nombres: «taxi», «uber» → «Taxi»."><Input value={form.concept} maxLength={120} onChange={(e) => setForm({ ...form, concept: e.target.value })} placeholder="No cambiar" /></Field>
            <div className="sm:col-span-2"><Button disabled={!can}><Plus /> Agregar regla</Button></div>
          </form>
        </CardContent>
      </Card>

      <Dialog open={!!applying} onOpenChange={(o) => !o && setApplying(null)}>
        <DialogContent className="sm:max-w-lg">
          {applying && (
            <>
              <DialogHeader><DialogTitle>Aplicar «{applying.rule.match}» a lo ya registrado</DialogTitle>
                <DialogDescription>{applying.preview ? `${applying.preview.count} movimientos cambiarían (${applying.preview.describe.join(", ")}).` : applying.message}</DialogDescription></DialogHeader>
              {applying.preview && (
                <ul className="grid divide-y rounded-lg border text-xs">
                  {applying.preview.sample.map((t) => <li key={t.id} className="flex justify-between gap-2 px-2 py-1.5"><span className="truncate">{t.date.slice(8, 10)}/{t.date.slice(5, 7)} {t.concept} · {t.category}</span></li>)}
                  {applying.preview.count > applying.preview.sample.length && <li className="px-2 py-1.5 text-muted-foreground">…y {applying.preview.count - applying.preview.sample.length} más</li>}
                </ul>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setApplying(null)}>Cerrar</Button>
                {applying.preview && <Button onClick={applyExisting}>Aplicar cambios</Button>}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
