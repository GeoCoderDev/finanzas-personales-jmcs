"use client";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money } from "@/lib/format";

const axis = { tick: { fill: "var(--muted)", fontSize: 12 }, tickLine: false, axisLine: false } as const;
const compact = (v: number) => (Math.abs(v) >= 100000 ? `${(v / 100000).toFixed(1)}k` : String(Math.round(v / 100)));
const tooltip = (
  <Tooltip formatter={(v) => money(Number(v))} cursor={{ fill: "var(--grid)", opacity: 0.5 }}
    contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8 }} itemStyle={{ color: "var(--text)" }} labelStyle={{ color: "var(--muted)" }} />
);
export const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s0)"];

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return <div className="legend">{items.map((i) => <span key={i.label}><i style={{ background: i.color }} />{i.label}{i.value && <span className="muted"> {i.value}</span>}</span>)}</div>;
}

interface Series { key: string; label: string }

export function Columns({ data, x, series }: { data: object[]; x: string; series: Series[] }) {
  return (
    <>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey={x} {...axis} />
          <YAxis {...axis} width={40} tickFormatter={compact} />
          {tooltip}
          {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[i]} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
      {series.length > 1 && <Legend items={series.map((s, i) => ({ label: s.label, color: COLORS[i] }))} />}
    </>
  );
}

export function Lines({ data, x, series }: { data: object[]; x: string; series: Series[] }) {
  return (
    <>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey={x} {...axis} minTickGap={16} />
          <YAxis {...axis} width={40} tickFormatter={compact} />
          {tooltip}
          {series.map((s, i) => <Line key={s.key} dataKey={s.key} name={s.label} stroke={COLORS[i]} strokeWidth={2} dot={data.length < 13} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
      {series.length > 1 && <Legend items={series.map((s, i) => ({ label: s.label, color: COLORS[i] }))} />}
    </>
  );
}

/** Dona con las 5 partes mayores; el resto se agrupa en "Resto". */
export function Donut({ data }: { data: { name: string; amount: number }[] }) {
  const total = data.reduce((s, d) => s + d.amount, 0);
  if (!total) return <p className="muted">Sin datos este mes.</p>;
  const top = data.slice(0, 5);
  const rest = data.slice(5).reduce((s, d) => s + d.amount, 0);
  const parts = rest ? [...top, { name: "Resto", amount: rest }] : top;
  return (
    <>
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie data={parts} dataKey="amount" nameKey="name" innerRadius={55} outerRadius={90} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
            {parts.map((p, i) => <Cell key={p.name} fill={p.name === "Resto" ? COLORS[5] : COLORS[i]} />)}
          </Pie>
          {tooltip}
        </PieChart>
      </ResponsiveContainer>
      <Legend items={parts.map((p, i) => ({ label: p.name, color: p.name === "Resto" ? COLORS[5] : COLORS[i], value: `${Math.round((p.amount / total) * 100)}% · ${money(p.amount)}` }))} />
    </>
  );
}

/** Barras horizontales con etiqueta y monto visibles. */
export function Ranking({ data, empty = "Sin datos este mes." }: { data: { name: string; amount: number; detail?: string }[]; empty?: string }) {
  if (!data.length) return <p className="muted">{empty}</p>;
  const max = Math.max(...data.map((d) => d.amount), 1);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {data.map((d) => (
        <div key={d.name}>
          <div className="row between small"><span>{d.name} {d.detail && <span className="muted">{d.detail}</span>}</span><span className="num">{money(d.amount)}</span></div>
          <div className="track"><i style={{ width: `${(d.amount / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
