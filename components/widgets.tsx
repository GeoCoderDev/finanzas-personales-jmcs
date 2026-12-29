"use client";
import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, OctagonAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import * as A from "@/lib/analytics";
import { conceptKey } from "@/lib/concepts";
import { money, shortMonth, dayLabel } from "@/lib/format";
import { tagColor, tagLabel } from "@/lib/tags";
import { limitRows, SCOPE_LABEL } from "@/lib/limits";
import { KIND_LABEL, type AppState, type Widget } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Columns, Donut, Lines, Meter, Ranking } from "./charts";
import { Empty } from "./page";
import { Pick } from "./pick";

type Props = { state: AppState; month: string };
const categoryName = (s: AppState, id: number) => s.categories.find((c) => c.id === id)?.name ?? "?";
const byCategory = (s: AppState, rows: AppState["transactions"]) => A.groupSum(rows, (t) => t.categoryId).map((g) => ({ name: categoryName(s, g.key), amount: g.amount, rows: g.rows }));
const byConcept = (rows: AppState["transactions"]) => A.groupSum(rows, (t) => conceptKey(t.concept)).map((g) => ({ name: g.rows[0].concept, amount: g.amount, detail: `${g.count}×` }));

const A_LINK = "font-medium text-primary underline-offset-4 hover:underline";

export function Budgets({ state, month }: Props) {
  const rows = A.budgetStatus(state, month);
  if (!rows.length) return <Empty>Aún no defines presupuestos. <Link className={A_LINK} href="/presupuestos">Crear</Link></Empty>;
  return (
    <div className="grid gap-4">
      {rows.map((b) => {
        const saving = state.categories.find((c) => c.id === b.id)?.isSavings;
        const level = saving ? "good" : b.ratio > 1 ? "bad" : b.ratio >= 0.8 ? "warn" : "good";
        return (
          <div key={b.id} className="grid gap-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate">{b.name}</span>
                <Badge variant="outline" className={cn("px-1.5 py-0 text-[11px]", level === "bad" && "border-bad/40 text-bad", level === "warn" && "border-warn/40 text-warn", level === "good" && "border-good/40 text-good")}>
                  {!saving && b.ratio > 1 && <AlertTriangle className="size-3" />}{Math.round(b.ratio * 100)}%
                </Badge>
              </span>
              <span className="shrink-0 text-muted-foreground tabular">{money(b.spent)} / {money(b.budget)}</span>
            </div>
            <Meter value={b.ratio} tone={level} />
          </div>
        );
      })}
    </div>
  );
}

function CategoryDetail({ state, month }: Props) {
  const groups = byCategory(state, A.inMonth(A.expenses(state), month));
  if (!groups.length) return <Empty>Sin gastos este mes.</Empty>;
  return (
    <div className="divide-y">
      {groups.map((g) => (
        <details key={g.name} className="group py-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md py-2 text-sm hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-1.5"><ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />{g.name}</span>
            <b className="font-medium tabular">{money(g.amount)}</b>
          </summary>
          <Table><TableBody>{byConcept(g.rows).map((c) => (
            <TableRow key={c.name} className="border-0 hover:bg-transparent">
              <TableCell className="pl-6">{c.name} <span className="text-xs text-muted-foreground">{c.detail}</span></TableCell>
              <TableCell className="text-right tabular">{money(c.amount)}</TableCell>
            </TableRow>
          ))}</TableBody></Table>
        </details>
      ))}
    </div>
  );
}

function ConceptBreakdown({ state, month }: Props) {
  const groups = byCategory(state, A.inMonth(A.expenses(state), month));
  const [picked, setPicked] = useState("Comida");
  const group = groups.find((g) => g.name === picked) ?? groups[0];
  if (!group) return <Empty>Sin gastos este mes.</Empty>;
  return (
    <div className="grid gap-4">
      <Pick value={group.name} onChange={setPicked} label="Categoría a detallar" options={groups.map((g) => ({ value: g.name, label: g.name }))} />
      <Ranking data={byConcept(group.rows).slice(0, 12)} />
    </div>
  );
}

function Fixed({ state, month }: Props) {
  const rows = A.fixedStatus(state, month);
  if (!rows.length) return <Empty>Sin pagos fijos. <Link className={A_LINK} href="/presupuestos">Agregar</Link></Empty>;
  return (
    <Table><TableBody>{rows.map((r) => (
      <TableRow key={r.id}>
        <TableCell>{r.concept}<div className="text-xs text-muted-foreground">{dayLabel(r.date)}</div></TableCell>
        <TableCell>
          {r.paid ? <Badge variant="outline" className="border-good/40 text-good">Pagado</Badge>
            : r.overdue ? <Badge variant="outline" className="border-bad/40 text-bad">Vencido</Badge>
            : <Badge variant="secondary">Pendiente</Badge>}
        </TableCell>
        <TableCell className="text-right tabular">{money(r.amount)}</TableCell>
      </TableRow>
    ))}</TableBody></Table>
  );
}

export function Goals({ state }: { state: AppState }) {
  if (!state.goals.length) return <Empty>Sin fondos todavía. <Link className={A_LINK} href="/ahorros">Crear uno</Link></Empty>;
  return (
    <div className="grid gap-4">
      {state.goals.map((g) => {
        const saved = A.sum(state.contributions.filter((c) => c.goalId === g.id));
        return (
          <div key={g.id} className="grid gap-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">{g.name} <span className="text-muted-foreground">{g.target ? `${Math.round((saved / g.target) * 100)}%` : KIND_LABEL[g.kind].split(" ")[0]}</span></span>
              <span className="text-muted-foreground tabular">{money(saved)}{g.target ? ` / ${money(g.target)}` : ""}</span>
            </div>
            {g.target ? <Meter value={saved / g.target} tone="chart" /> : null}
          </div>
        );
      })}
    </div>
  );
}

const INSIGHT = {
  alerta: { icon: OctagonAlert, cls: "border-bad/40 [&>svg]:text-bad" },
  aviso: { icon: AlertTriangle, cls: "border-warn/40 [&>svg]:text-warn" },
  bien: { icon: CheckCircle2, cls: "border-good/40 [&>svg]:text-good" },
} as const;

export function Insights({ state, month, limit = 100 }: Props & { limit?: number }) {
  const list = A.insights(state, month).slice(0, limit);
  if (!list.length) return <Empty>Todavía no hay patrones que destacar. Aparecen al acumular movimientos.</Empty>;
  return (
    <div className="grid gap-2.5">
      {list.map((i, n) => {
        const { icon: Icon, cls } = INSIGHT[i.level];
        return (
          <Alert key={n} className={cls}>
            <Icon />
            <AlertTitle>{i.title}</AlertTitle>
            <AlertDescription>{i.detail}</AlertDescription>
          </Alert>
        );
      })}
    </div>
  );
}

export function Limits({ state, month }: Props) {
  const rows = limitRows(state, month);
  if (!rows.length) return <Empty>Sin topes por etiqueta, categoría o concepto. <Link className={A_LINK} href="/reglas">Crear uno</Link></Empty>;
  return (
    <div className="grid gap-4">
      {rows.map((r) => (
        <div key={r.key} className="grid gap-1.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label} <span className="text-xs text-muted-foreground">{SCOPE_LABEL[r.scope].toLowerCase()}</span></span>
            <span className="shrink-0 tabular text-muted-foreground">{money(r.spent)} / {money(r.amount)}</span>
          </div>
          <Meter value={r.ratio} tone={r.ratio > 1 ? "bad" : r.ratio >= 0.8 ? "warn" : "good"} />
        </div>
      ))}
      <Link className={`${A_LINK} text-sm`} href="/reglas">Administrar topes</Link>
    </div>
  );
}

export const WIDGETS: { id: string; title: string; wide?: boolean; hidden?: boolean; render: (p: Props) => React.ReactNode }[] = [
  { id: "insights", title: "Alertas y patrones", wide: true, render: (p) => <Insights {...p} limit={3} /> },
  { id: "categories", title: "Distribución de egresos", render: ({ state, month }) => <Donut data={byCategory(state, A.inMonth(A.expenses(state), month))} /> },
  { id: "flow", title: "Ingresos vs egresos (6 meses)", render: ({ state, month }) => <Columns x="label" series={[{ key: "ingresos", label: "Ingresos" }, { key: "egresos", label: "Egresos" }]} data={A.monthlyFlow(state, month).map((m) => ({ ...m, label: shortMonth(m.month) }))} /> },
  { id: "limits", title: "Topes del mes", render: (p) => <Limits {...p} /> },
  { id: "budgets", title: "Presupuesto vs real", render: (p) => <Budgets {...p} /> },
  { id: "detail", title: "Detalle por categoría", render: (p) => <CategoryDetail {...p} /> },
  { id: "pace", title: "Gasto acumulado vs mes anterior", render: ({ state, month }) => <Lines x="day" series={[{ key: "actual", label: "Este mes" }, { key: "anterior", label: "Mes anterior" }]} data={A.cumulative(state, month)} /> },
  { id: "concepts", title: "Detalle de una categoría", render: (p) => <ConceptBreakdown {...p} /> },
  { id: "fixed", title: "Pagos fijos del mes", render: (p) => <Fixed {...p} /> },
  { id: "goals", title: "Fondos y metas", render: ({ state }) => <Goals state={state} /> },
  { id: "top", title: "Top 10 conceptos", hidden: true, render: ({ state, month }) => <Ranking data={byConcept(A.inMonth(A.expenses(state), month)).slice(0, 10)} /> },
  { id: "small", title: "Gastos hormiga", hidden: true, render: ({ state, month }) => <Ranking empty="No hay gastos pequeños repetidos." data={A.smallExpenses(state, month).repeated.map((r) => ({ name: r.concept, amount: r.amount, detail: `${r.count}×` }))} /> },
  { id: "tags", title: "Gastos por etiqueta", hidden: true, render: ({ state, month }) => {
    const groups = A.groupSum(A.inMonth(A.expenses(state), month), (t) => t.tag);
    return <Donut data={groups.map((g) => ({ name: tagLabel(g.key), amount: g.amount }))} colors={Object.fromEntries(groups.map((g) => [tagLabel(g.key), tagColor(state.settings, g.key)]))} />;
  } },
  { id: "tagtrend", title: "Etiquetas mes a mes", hidden: true, wide: true, render: ({ state, month }) => {
    const { tags, data } = A.monthlyByTag(state, month);
    return tags.length
      ? <Columns x="label" series={tags.map((t) => ({ key: t.replace(/\W/g, "_"), label: tagLabel(t), color: tagColor(state.settings, t) }))}
          data={data.map((m) => ({ label: shortMonth(m.month), ...Object.fromEntries(tags.map((t) => [t.replace(/\W/g, "_"), (m as Record<string, number | string>)[t]])) }))} />
      : <Empty>Sin datos todavía.</Empty>;
  } },
  { id: "impulsive", title: "Gasto impulsivo por mes", hidden: true, render: ({ state, month }) => <Columns x="label" series={[{ key: "impulsivo", label: "Impulsivo", color: tagColor(state.settings, "impulsivo") }]}
    data={A.monthlyFlow(state, month).map((m) => ({ label: shortMonth(m.month), impulsivo: A.sum(A.inMonth(A.expenses(state), m.month).filter((t) => t.tag === "impulsivo")) }))} /> },
  { id: "cappace", title: "Ritmo frente a tu tope", hidden: true, render: ({ state, month }) => {
    const data = A.capPace(state, month);
    return data ? <Lines x="day" series={[{ key: "gastado", label: "Gastado", color: "var(--chart-1)" }, { key: "tope", label: "Línea del tope", color: "var(--chart-2)" }]} data={data} /> : <Empty>Define un tope de gasto en el inicio para ver tu ritmo.</Empty>;
  } },
  { id: "fixedvar", title: "Fijo vs variable", hidden: true, render: ({ state, month }) => <Donut data={A.fixedVsVariable(state, month).filter((d) => d.amount > 0)} /> },
  { id: "versus", title: "Categorías vs mes anterior", hidden: true, wide: true, render: ({ state, month }) => <Columns x="name" series={[{ key: "actual", label: "Este mes" }, { key: "anterior", label: "Mes anterior" }]} data={A.versusPrevious(state, month)} /> },
  { id: "biggest", title: "Compras más grandes del mes", hidden: true, render: ({ state, month }) => <Ranking empty="Sin gastos este mes." data={[...A.inMonth(A.expenses(state), month)].sort((a, b) => b.amount - a.amount).slice(0, 8).map((t) => ({ name: t.concept, amount: t.amount, detail: dayLabel(t.date) }))} /> },
  { id: "saving", title: "Tasa de ahorro por mes (%)", hidden: true, render: ({ state, month }) => <Columns percent x="label" series={[{ key: "tasa", label: "% de tus ingresos que te quedó" }]} data={A.savingsRate(state, month).map((m) => ({ label: shortMonth(m.month), tasa: m.tasa }))} /> },
  { id: "weekday", title: "Gasto por día de la semana", hidden: true, render: ({ state, month }) => <Columns x="name" series={[{ key: "amount", label: "Gasto" }]} data={A.byWeekday(A.inMonth(A.expenses(state), month))} /> },
  { id: "balance", title: "Evolución del saldo", hidden: true, render: ({ state, month }) => <Lines x="label" series={[{ key: "saldo", label: "Saldo disponible" }]} data={A.monthlyFlow(state, month, 12).map((m) => ({ ...m, label: shortMonth(m.month) }))} /> },
  { id: "income", title: "Ingresos por categoría", hidden: true, render: ({ state, month }) => <Ranking data={byCategory(state, A.inMonth(A.incomes(state), month))} /> },
];

/** Respeta el orden guardado; los gráficos nuevos se agregan al final. */
export function layout(saved: Widget[]): Widget[] {
  const kept = saved.filter((w) => WIDGETS.some((d) => d.id === w.id));
  const missing = WIDGETS.filter((d) => !kept.some((w) => w.id === d.id)).map((d) => ({ id: d.id, visible: !d.hidden, wide: !!d.wide }));
  return [...kept, ...missing];
}
