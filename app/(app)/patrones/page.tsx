"use client";
import { useState } from "react";
import { api, useStore } from "@/components/store";
import { Insights } from "@/components/widgets";
import { Columns, Ranking } from "@/components/charts";
import * as A from "@/lib/analytics";
import { monthLabel } from "@/lib/format";

const QUESTIONS = ["¿En qué se me va más la plata?", "¿Cuánto gasté en comida fuera este mes?", "¿Cuánto podría ahorrar sin sufrir?"];

export default function Patrones() {
  const { state } = useStore();
  const month = state.today.slice(0, 7);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(q: string) {
    setBusy(true); setAnswer("");
    try { setAnswer((await api<{ answer: string }>("/api/ai/assistant", "POST", { question: q })).answer); }
    catch (e) { setAnswer((e as Error).message); }
    setBusy(false);
  }
  const small = A.smallExpenses(state, month);

  return (
    <div className="stack">
      <h1>Patrones e IA</h1>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Pregúntale a tus finanzas</h2>
        <div className="row">
          <button className="primary" onClick={() => ask("")} disabled={busy || !state.aiEnabled}>✨ Analizar mi mes</button>
          {QUESTIONS.map((q) => <button key={q} onClick={() => { setQuestion(q); ask(q); }} disabled={busy || !state.aiEnabled}>{q}</button>)}
        </div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (question.trim()) ask(question); }}>
          <input style={{ flex: 1 }} value={question} maxLength={600} onChange={(e) => setQuestion(e.target.value)} placeholder="Escribe tu pregunta" aria-label="Pregunta" />
          <button disabled={busy || !state.aiEnabled || !question.trim()}>Preguntar</button>
        </form>
        {!state.aiEnabled && <p className="muted small">Configura GEMINI_API_KEY para activar el asistente.</p>}
        {busy && <p className="muted" role="status">Pensando…</p>}
        {answer && <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{answer}</p>}
      </div>
      <div className="grid">
        <section className="card wide"><h2>Detectado en {monthLabel(month)}</h2><Insights state={state} month={month} /></section>
        <section className="card"><h2>Día de la semana (este mes)</h2><Columns x="name" series={[{ key: "amount", label: "Gasto" }]} data={A.byWeekday(A.inMonth(A.expenses(state), month))} /></section>
        <section className="card"><h2>Gastos hormiga repetidos</h2><Ranking empty="No hay gastos pequeños repetidos este mes." data={small.repeated.map((r) => ({ name: r.concept, amount: r.amount, detail: `${r.count}×` }))} /></section>
      </div>
    </div>
  );
}
