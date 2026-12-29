"use client";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Empty } from "./page";

const compact = (v: number) => (Math.abs(v) >= 100000 ? `${(v / 100000).toFixed(1)}k` : String(Math.round(v / 100)));
export const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];

interface Series { key: string; label: string; color?: string }
const configOf = (series: Series[]): ChartConfig => Object.fromEntries(series.map((s, i) => [s.key, { label: s.label, color: s.color ?? COLORS[i] }]));

/** Fila del tooltip: color, nombre y monto. */
const row = (config: ChartConfig, percent = false) => (value: unknown, name: unknown, item: { color?: string; payload?: { fill?: string } }) => (
  <div className="flex w-full items-center justify-between gap-4">
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <i className="size-2 rounded-[2px]" style={{ background: item.color ?? item.payload?.fill }} />
      {config[String(name)]?.label ?? String(name)}
    </span>
    <span className="font-medium tabular text-foreground">{percent ? `${Number(value)}%` : money(Number(value))}</span>
  </div>
);

export function Columns({ data, x, series, percent }: { data: object[]; x: string; series: Series[]; percent?: boolean }) {
  const config = configOf(series);
  return (
    <ChartContainer config={config} className="h-56 w-full">
      <BarChart data={data} barGap={2} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={x} tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis width={40} tickLine={false} axisLine={false} tickFormatter={percent ? (v: number) => `${v}%` : compact} />
        <ChartTooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<ChartTooltipContent formatter={row(config, percent)} />} />
        {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
        {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.key} fill={`var(--color-${s.key})`} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />)}
      </BarChart>
    </ChartContainer>
  );
}

export function Lines({ data, x, series }: { data: object[]; x: string; series: Series[] }) {
  const config = configOf(series);
  return (
    <ChartContainer config={config} className="h-56 w-full">
      <LineChart data={data} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={x} tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
        <YAxis width={40} tickLine={false} axisLine={false} tickFormatter={compact} />
        <ChartTooltip content={<ChartTooltipContent formatter={row(config)} />} />
        {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
        {series.map((s) => <Line key={s.key} dataKey={s.key} name={s.key} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} dot={data.length < 13} isAnimationActive={false} />)}
      </LineChart>
    </ChartContainer>
  );
}

/** Dona con las 5 partes mayores; el resto se agrupa en "Resto". */
export function Donut({ data, colors }: { data: { name: string; amount: number }[]; colors?: Record<string, string> }) {
  const total = data.reduce((s, d) => s + d.amount, 0);
  if (!total) return <Empty>Sin datos este mes.</Empty>;
  const top = data.slice(0, 5);
  const rest = data.slice(5).reduce((s, d) => s + d.amount, 0);
  const parts = (rest ? [...top, { name: "Resto", amount: rest }] : top).map((p, i) => ({ ...p, fill: p.name === "Resto" ? COLORS[5] : colors?.[p.name] ?? COLORS[i] }));
  const config: ChartConfig = Object.fromEntries(parts.map((p) => [p.name, { label: p.name, color: p.fill }]));
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
      <ChartContainer config={config} className="mx-auto aspect-square h-48">
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent hideLabel formatter={row(config)} />} />
          <Pie data={parts} dataKey="amount" nameKey="name" innerRadius={55} outerRadius={88} strokeWidth={2} stroke="var(--card)" isAnimationActive={false}>
            {parts.map((p) => <Cell key={p.name} fill={p.fill} />)}
          </Pie>
        </PieChart>
      </ChartContainer>
      <ul className="grid gap-2 text-sm">
        {parts.map((p) => (
          <li key={p.name} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2"><i className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.fill }} /><span className="truncate">{p.name}</span></span>
            <span className="shrink-0 text-muted-foreground tabular">{Math.round((p.amount / total) * 100)}% · {money(p.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barras horizontales con etiqueta y monto visibles. */
export function Ranking({ data, empty = "Sin datos este mes." }: { data: { name: string; amount: number; detail?: string }[]; empty?: string }) {
  if (!data.length) return <Empty>{empty}</Empty>;
  const max = Math.max(...data.map((d) => d.amount), 1);
  return (
    <div className="grid gap-3">
      {data.map((d) => (
        <div key={d.name} className="grid gap-1.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{d.name} {d.detail && <span className="text-muted-foreground">{d.detail}</span>}</span>
            <span className="shrink-0 font-medium tabular">{money(d.amount)}</span>
          </div>
          <Progress value={(d.amount / max) * 100} className="h-1.5 bg-muted [&>div]:bg-chart-1" />
        </div>
      ))}
    </div>
  );
}

/** Barra de progreso con color semántico (bien / aviso / mal). */
export function Meter({ value, tone = "good", className }: { value: number; tone?: "good" | "warn" | "bad" | "chart"; className?: string }) {
  const color = tone === "good" ? "[&>div]:bg-good" : tone === "warn" ? "[&>div]:bg-warn" : tone === "bad" ? "[&>div]:bg-bad" : "[&>div]:bg-chart-3";
  return <Progress value={Math.min(Math.max(value, 0), 1) * 100} className={cn("h-2 bg-muted", color, className)} />;
}
