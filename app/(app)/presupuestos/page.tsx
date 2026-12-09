"use client";
import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Field } from "@/components/field";
import { PageHeader } from "@/components/page";
import { Pick } from "@/components/pick";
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
    <div className="grid gap-6">
      <PageHeader title="Presupuestos y pagos fijos" description="Define límites por categoría y controla tus pagos recurrentes" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Límite mensual por categoría</CardTitle><CardDescription>Se guarda al salir de cada campo.</CardDescription></CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Categoría</TableHead><TableHead className="text-right">Prom. 3 meses</TableHead><TableHead className="pr-6 text-right">Límite S/</TableHead></TableRow></TableHeader>
              <TableBody>{expenseCats.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="pl-6">{c.name}</TableCell>
                  <TableCell className="text-right text-muted-foreground tabular">{money(average(c.id))}</TableCell>
                  <TableCell className="pr-6 text-right"><Input key={c.budget ?? "vacio"} type="number" min="0" step="0.01" className="ml-auto h-8 w-28 text-right tabular" aria-label={`Límite de ${c.name}`} placeholder="—"
                    defaultValue={c.budget ? c.budget / 100 : ""}
                    onBlur={(e) => {
                      const cents = toCents(e.target.value || "0");
                      const budget = cents > 0 ? cents : null;
                      if (budget !== c.budget) run(() => api("/api/categories", "PUT", { id: c.id, name: c.name, budget, isSavings: c.isSavings, archived: c.archived }), `Límite de ${c.name} guardado`);
                    }} /></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Cómo vas este mes</CardTitle></CardHeader>
            <CardContent><Budgets state={state} month={month} /></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Pagos fijos</CardTitle></CardHeader>
            <CardContent className="grid gap-5">
              {fixed.length > 0 && (
                <Table><TableBody>{fixed.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.concept}<div className="text-xs text-muted-foreground">día {r.day} · {money(r.amount)}</div></TableCell>
                    <TableCell>{r.paid ? <Badge variant="outline" className="border-good/40 text-good"><Check className="size-3" /> Pagado</Badge> :
                      <Button variant="outline" size="sm" onClick={() => run(() => api("/api/transactions", "POST", { source: "manual", items: [{ date: state.today, type: "egreso", categoryId: r.categoryId, concept: r.concept, amount: r.amount }] }), `${r.concept} registrado`)}>Registrar pago</Button>}</TableCell>
                    <TableCell className="w-10 text-right"><Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Quitar ${r.concept}`} onClick={() => run(() => api("/api/recurring", "DELETE", { id: r.id }))}><X /></Button></TableCell>
                  </TableRow>
                ))}</TableBody></Table>
              )}
              {suggestions.length > 0 && (
                <div className="grid gap-2 text-sm text-muted-foreground">
                  <span>Parecen pagos fijos:</span>
                  <div className="flex flex-wrap gap-2">{suggestions.map((s) => <Button key={s.concept} variant="secondary" size="sm" onClick={() => run(() => api("/api/recurring", "POST", s), "Pago fijo agregado")}><Plus /> {s.concept}</Button>)}</div>
                </div>
              )}
              <form className="grid gap-4 rounded-xl border bg-muted/30 p-4 sm:grid-cols-2" onSubmit={async (e) => {
                e.preventDefault();
                if (await run(() => api("/api/recurring", "POST", { concept: form.concept, categoryId: form.categoryId, amount: toCents(form.amount), day: Number(form.day) }), "Pago fijo agregado"))
                  setForm({ concept: "", categoryId: 0, amount: "", day: "1" });
              }}>
                <Field label="Concepto"><Input value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })} required /></Field>
                <Field label="Categoría"><Pick<number> label="Categoría" value={form.categoryId} onChange={(categoryId) => setForm({ ...form, categoryId })} placeholder="Elegir…" options={expenseCats.map((c) => ({ value: c.id, label: c.name }))} /></Field>
                <Field label="Monto (S/)"><Input type="number" min="0.01" step="0.01" className="tabular" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></Field>
                <Field label="Día del mes"><Input type="number" min="1" max="31" className="tabular" value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} required /></Field>
                <Button className="sm:col-span-2" disabled={!form.categoryId}><Plus /> Agregar pago fijo</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
