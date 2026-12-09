"use client";
import { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, PartyPopper, Plus, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Confirm } from "@/components/confirm";
import { Meter } from "@/components/charts";
import { Field } from "@/components/field";
import { PageHeader, Stat } from "@/components/page";
import { Pick } from "@/components/pick";
import { api, useStore } from "@/components/store";
import * as A from "@/lib/analytics";
import { dayLabel, money, monthLabel, toCents } from "@/lib/format";
import { KIND_LABEL, KINDS, type Goal, type Kind } from "@/lib/types";

const VERBS: Record<Kind, [string, string]> = { ahorro: ["Aportar", "Retirar"], inversion: ["Invertir", "Retirar"], prestamo: ["Prestar", "Me pagaron"], otro: ["Asignar", "Retirar"] };

function FundCard({ goal }: { goal: Goal }) {
  const { state, run } = useStore();
  const [amount, setAmount] = useState("");
  const history = state.contributions.filter((c) => c.goalId === goal.id);
  const saved = A.sum(history);
  const target = goal.target;
  const left = target ? Math.max(target - saved, 0) : 0;
  const monthsLeft = target && goal.targetDate
    ? Math.max((Number(goal.targetDate.slice(0, 4)) - Number(state.today.slice(0, 4))) * 12 + Number(goal.targetDate.slice(5, 7)) - Number(state.today.slice(5, 7)), 1) : null;
  const first = history.at(-1)?.date;
  const elapsed = first ? (Number(state.today.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(state.today.slice(5, 7)) - Number(first.slice(5, 7)) + 1 : 0;
  const pace = elapsed ? saved / elapsed : 0;
  const [put, take] = VERBS[goal.kind];
  const available = A.balances(state, "9999-12").available;

  const move = async (sign: 1 | -1) => {
    if (await run(() => api("/api/contributions", "POST", { goalId: goal.id, date: state.today, amount: sign * toCents(amount) }), sign > 0 ? `${put}: registrado` : `${take}: registrado`)) setAmount("");
  };

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="grid gap-1.5">
          <CardTitle className="text-base">{goal.name}</CardTitle>
          <Badge variant="secondary" className="w-fit font-normal">{KIND_LABEL[goal.kind]}</Badge>
        </div>
        <Confirm title={`¿Eliminar "${goal.name}"?`} description="Lo asignado vuelve a tu saldo libre." onConfirm={() => run(() => api("/api/goals", "DELETE", { id: goal.id }))}>
          <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Eliminar ${goal.name}`}><Trash2 /></Button>
        </Confirm>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex items-baseline gap-2"><span className="text-2xl font-semibold tabular">{money(saved)}</span>{target && <span className="text-sm text-muted-foreground">de {money(target)}</span>}</div>
        {target && <Meter value={saved / target} tone="chart" />}
        {target && (
          <p className="text-sm text-muted-foreground">
            {!left ? <span className="flex items-center gap-1.5 text-good"><PartyPopper className="size-4" /> ¡Meta cumplida!</span> : <>
              Faltan {money(left)}.
              {monthsLeft && ` Para llegar al ${dayLabel(goal.targetDate!)} aporta ${money(Math.ceil(left / monthsLeft))} al mes.`}
              {pace > 0 && ` A tu ritmo (${money(Math.round(pace))}/mes) llegas en ${Math.ceil(left / pace)} mes(es).`}
            </>}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Input type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Monto S/" aria-label={`Monto para ${goal.name}`} className="w-32 tabular" />
          <Button disabled={!(toCents(amount) > 0) || toCents(amount) > available} onClick={() => move(1)} title={toCents(amount) > available ? "Supera tu saldo libre" : ""}><ArrowDownToLine /> {put}</Button>
          <Button variant="outline" disabled={!(toCents(amount) > 0)} onClick={() => move(-1)}><ArrowUpFromLine /> {take}</Button>
        </div>
        {history.length > 0 && (
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden"><ChevronRight className="size-4 transition-transform group-open:rotate-90" />Historial ({history.length})</summary>
            <Table><TableBody>{history.map((c) => <TableRow key={c.id}><TableCell>{dayLabel(c.date)}</TableCell><TableCell className={`text-right tabular ${c.amount < 0 ? "text-bad" : ""}`}>{money(c.amount)}</TableCell></TableRow>)}</TableBody></Table>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

export default function Ahorros() {
  const { state, run } = useStore();
  const blank = { name: "", kind: "ahorro" as Kind, target: "", targetDate: "" };
  const [form, setForm] = useState(blank);
  const b = A.balances(state, "9999-12");
  const savings = state.categories.filter((c) => c.isSavings).map((c) => c.id);
  const byMonth = A.groupSum(state.transactions.filter((t) => t.type === "egreso" && savings.includes(t.categoryId)), (t) => t.date.slice(0, 7)).sort((x, y) => (x.key < y.key ? 1 : -1));
  const rows: [string, number, string][] = [["Ahorrado", b.saved, "fondos de ahorro + categoría de ahorro"], ["Invertido", b.invested, "ETFs y otras inversiones"], ["Prestado", b.lent, "dinero que te deben"], ["Otros fondos", b.other, ""]];

  return (
    <div className="grid gap-6">
      <PageHeader title="Ahorros y fondos" description="Todo acumulado desde tu primer registro. Tu saldo total se reparte entre lo libre y tus fondos." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Saldo total" value={money(b.total)} hint="Todo tu dinero" />
        <Stat label="Libre para gastar" tone={b.available < 0 ? "bad" : "good"} value={money(b.available)} />
        {rows.filter(([, v], i) => v !== 0 || i === 0).map(([label, value, hint]) => <Stat key={label} label={label} value={money(value)} hint={hint} />)}
      </div>
      {b.available < 0 && <Alert className="border-bad/40"><AlertDescription className="text-bad">Tus fondos suman más que tu saldo total. Revisa el saldo en Ajustes → Cuadrar saldo.</AlertDescription></Alert>}

      {b.savingsCat !== 0 && (
        <Card className="py-0">
          <details className="group p-6">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm [&::-webkit-details-marker]:hidden"><ChevronRight className="size-4 transition-transform group-open:rotate-90" /><b>Ahorro registrado como gasto</b> <span className="text-muted-foreground">— {money(b.savingsCat)} acumulado</span></summary>
            <p className="mt-3 text-sm text-muted-foreground">Son tus movimientos en categorías marcadas “es ahorro”. Cuentan como ahorrado, no como gasto.</p>
            <Table><TableBody>{byMonth.map((m) => <TableRow key={m.key}><TableCell>{monthLabel(m.key)}</TableCell><TableCell className="text-xs text-muted-foreground">{m.count} mov.</TableCell><TableCell className="text-right tabular">{money(m.amount)}</TableCell></TableRow>)}</TableBody></Table>
          </details>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Nuevo fondo</CardTitle></CardHeader>
        <CardContent>
          <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1.4fr_1fr_1fr_auto] lg:items-end" onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api("/api/goals", "POST", { name: form.name, kind: form.kind, target: form.target ? toCents(form.target) : null, targetDate: form.targetDate || null }), "Fondo creado")) setForm(blank);
          }}>
            <Field label="Nombre"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ETF S&P 500, préstamo a Juan, laptop…" required /></Field>
            <Field label="Tipo"><Pick<Kind> label="Tipo" value={form.kind} onChange={(kind) => setForm({ ...form, kind })} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} /></Field>
            <Field label="Meta S/ (opcional)"><Input type="number" min="0.01" step="0.01" className="tabular" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></Field>
            <Field label="Fecha objetivo"><Input type="date" min={state.today} value={form.targetDate} disabled={!form.target} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} /></Field>
            <Button><Plus /> Crear</Button>
          </form>
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">{state.goals.map((g) => <FundCard key={g.id} goal={g} />)}</div>
    </div>
  );
}
