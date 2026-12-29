"use client";
import { useState } from "react";
import { ArrowRight, LogOut, Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page";
import { Pick } from "@/components/pick";
import { api, useStore } from "@/components/store";
import { knownConcepts, similarity } from "@/lib/concepts";
import { normalizeTag, tagLabel, validTag } from "@/lib/tags";
import * as A from "@/lib/analytics";
import { money, toCents } from "@/lib/format";
import type { Category, TxType } from "@/lib/types";

function CategoryRow({ c }: { c: Category }) {
  const { run } = useStore();
  const save = (change: Partial<Category>) => run(() => api("/api/categories", "PUT", { id: c.id, name: c.name, budget: c.budget, isSavings: c.isSavings, archived: c.archived, ...change }), "Guardado");
  return (
    <TableRow>
      <TableCell className="pl-6"><Input key={c.name} className="h-8 min-w-36" defaultValue={c.name} aria-label="Nombre de categoría" onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== c.name) save({ name }); }} /></TableCell>
      <TableCell><Badge variant="secondary" className="font-normal">{c.type}</Badge></TableCell>
      <TableCell><label className="flex items-center gap-2 text-sm text-muted-foreground"><Switch checked={c.isSavings} onCheckedChange={(v) => save({ isSavings: v })} />{c.type === "egreso" ? "Es ahorro" : "Retiro de ahorro"}</label></TableCell>
      <TableCell className="pr-6"><label className="flex items-center gap-2 text-sm text-muted-foreground"><Switch checked={!c.archived} onCheckedChange={(v) => save({ archived: !v })} />Activa</label></TableCell>
    </TableRow>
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

  const [newTag, setNewTag] = useState("");
  const types = [{ value: "egreso" as TxType, label: "Egreso" }, { value: "ingreso" as TxType, label: "Ingreso" }];
  return (
    <div className="grid gap-6">
      <PageHeader title="Ajustes" description="Saldo, categorías y orden de tus conceptos" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">General</CardTitle></CardHeader>
          <CardContent className="grid gap-5">
            <form className="grid gap-3 rounded-xl border bg-muted/30 p-4" onSubmit={async (e) => {
              e.preventDefault();
              const real = toCents(new FormData(e.currentTarget).get("real") as string);
              if (!Number.isFinite(real)) return;
              await run(() => api("/api/settings", "PUT", { initialBalance: state.settings.initialBalance + real - bal.available }), "Saldo cuadrado");
            }}>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span>Libre <b className="tabular">{money(bal.available)}</b></span>
                <span className="text-muted-foreground">Ahorrado {money(bal.saved)}</span>
                <span className="text-muted-foreground">Otros fondos {money(bal.invested + bal.lent + bal.other)}</span>
                <span className="text-muted-foreground">Total {money(bal.total)}</span>
              </div>
              <div className="flex gap-2"><Input name="real" type="number" step="0.01" className="tabular" placeholder="Tu saldo libre real hoy (S/)" aria-label="Saldo libre real hoy" required /><Button variant="secondary">Cuadrar saldo</Button></div>
              <p className="text-xs text-muted-foreground">Es el saldo que tu Excel llama “Saldo”: lo que tienes para gastar, sin contar ahorros ni inversiones. Ajusta el saldo inicial para que coincida.</p>
            </form>
            <Field label="Saldo inicial (lo que tenías antes del primer registro)">
              <Input key={state.settings.initialBalance} type="number" step="0.01" className="tabular" defaultValue={state.settings.initialBalance / 100}
                onBlur={(e) => { const v = toCents(e.target.value || "0"); if (v !== state.settings.initialBalance) run(() => api("/api/settings", "PUT", { initialBalance: v }), "Saldo inicial guardado"); }} />
            </Field>
            <Field label="Un gasto hormiga es de hasta (S/)">
              <Input key={state.settings.smallExpense} type="number" min="0.01" step="0.01" className="tabular" defaultValue={state.settings.smallExpense / 100}
                onBlur={(e) => { const v = toCents(e.target.value); if (v > 0 && v !== state.settings.smallExpense) run(() => api("/api/settings", "PUT", { smallExpense: v }), "Guardado"); }} />
            </Field>
            <div><Button variant="outline" onClick={async () => { await api("/api/auth/logout", "POST"); window.location.href = "/login"; }}><LogOut /> Cerrar sesión</Button></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Unificar conceptos</CardTitle><CardDescription>Junta nombres repetidos o mal escritos en uno solo.</CardDescription></CardHeader>
          <CardContent className="grid gap-5">
            {pairs.length > 0 && (
              <Table><TableBody>{pairs.map(({ keep, drop }) => (
                <TableRow key={drop.concept + keep.concept}>
                  <TableCell className="text-sm"><span className="inline-flex flex-wrap items-center gap-1.5">“{drop.concept}” <ArrowRight className="size-3.5 text-muted-foreground" /> “{keep.concept}”</span></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" onClick={() => rename(keep.type, drop.concept, keep.concept)}>Unir</Button></TableCell>
                </TableRow>
              ))}</TableBody></Table>
            )}
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await rename(merge.type, merge.from, merge.to.trim())) setMerge({ ...merge, from: "", to: "" }); }}>
              <Field label="Tipo"><Pick label="Tipo" value={merge.type} onChange={(type) => setMerge({ type, from: "", to: "" })} options={types} /></Field>
              <Field label="Concepto a cambiar"><Pick<string> label="Concepto a cambiar" value={merge.from} onChange={(from) => setMerge({ ...merge, from })} placeholder="Cambiar…" options={names.map((n) => ({ value: n, label: n }))} /></Field>
              <Field label="Nuevo nombre" className="sm:col-span-2">
                <Input list="destino" value={merge.to} onChange={(e) => setMerge({ ...merge, to: e.target.value })} placeholder="por…" aria-label="Nuevo nombre" required />
                <datalist id="destino">{names.map((n) => <option key={n} value={n} />)}</datalist>
              </Field>
              <Button className="sm:col-span-2" disabled={!merge.from || !merge.to.trim()}>Aplicar cambio</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Etiquetas</CardTitle><CardDescription>Además de las base, crea las tuyas (ej. “regalo”, “salida”). También las puedes crear al registrar.</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              {["planificado", "impulsivo", "imprevisto", "emergencia"].map((t) => <Badge key={t} variant="secondary" className="font-normal">{tagLabel(t)}</Badge>)}
              {(state.settings.tags ?? []).map((t) => {
                const used = state.transactions.filter((x) => x.tag === t).length;
                return (
                  <Badge key={t} variant="outline" className="gap-1 pr-1 font-normal">
                    {tagLabel(t)}{used > 0 && <span className="text-muted-foreground">· {used}</span>}
                    <button type="button" disabled={used > 0} aria-label={`Quitar etiqueta ${t}`} title={used > 0 ? "En uso: cambia esos movimientos primero" : "Quitar"}
                      className="rounded-full p-0.5 hover:bg-muted disabled:opacity-30" onClick={() => run(() => api("/api/settings", "PUT", { tags: (state.settings.tags ?? []).filter((x) => x !== t) }), "Etiqueta quitada")}><X className="size-3" /></button>
                  </Badge>
                );
              })}
            </div>
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const n = normalizeTag(newTag); if (validTag(n) && await run(() => api("/api/settings", "PUT", { tags: [...new Set([...(state.settings.tags ?? []), n])] }), "Etiqueta creada")) setNewTag(""); }}>
              <Input value={newTag} maxLength={24} onChange={(e) => setNewTag(e.target.value)} placeholder="Nueva etiqueta" aria-label="Nueva etiqueta" />
              <Button disabled={!validTag(normalizeTag(newTag))}><Plus /> Agregar</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Categorías</CardTitle></CardHeader>
          <CardContent className="grid gap-5 px-0">
            <form className="flex flex-wrap gap-2 px-6" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("/api/categories", "POST", category), "Categoría creada")) setCategory({ ...category, name: "" }); }}>
              <Input className="min-w-48 flex-1" value={category.name} onChange={(e) => setCategory({ ...category, name: e.target.value })} placeholder="Nueva categoría" aria-label="Nueva categoría" required />
              <Pick label="Tipo de categoría" className="w-36" value={category.type} onChange={(type) => setCategory({ ...category, type })} options={types} />
              <Button><Plus /> Agregar</Button>
            </form>
            <Table><TableBody>{state.categories.map((c) => <CategoryRow key={c.id} c={c} />)}</TableBody></Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
