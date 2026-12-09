"use client";
import { useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/page";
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
    <div className="grid gap-6">
      <PageHeader title="Patrones e IA" description="Detecta hábitos de gasto y pregúntale a tus finanzas" />
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Sparkles className="size-4 text-primary" /> Pregúntale a tus finanzas</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => ask("")} disabled={busy || !state.aiEnabled}><Sparkles /> Analizar mi mes</Button>
            {QUESTIONS.map((q) => <Button key={q} variant="outline" size="sm" className="h-9" onClick={() => { setQuestion(q); ask(q); }} disabled={busy || !state.aiEnabled}>{q}</Button>)}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (question.trim()) ask(question); }}>
            <Input value={question} maxLength={600} onChange={(e) => setQuestion(e.target.value)} placeholder="Escribe tu pregunta" aria-label="Pregunta" />
            <Button disabled={busy || !state.aiEnabled || !question.trim()}><Send /> <span className="hidden sm:inline">Preguntar</span></Button>
          </form>
          {!state.aiEnabled && <p className="text-sm text-muted-foreground">Configura GEMINI_API_KEY para activar el asistente.</p>}
          {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="size-4 animate-spin" /> Pensando…</p>}
          {answer && <div className="whitespace-pre-wrap rounded-xl border bg-muted/40 p-4 text-sm leading-relaxed">{answer}</div>}
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="md:col-span-2"><CardHeader><CardTitle className="text-base">Detectado en {monthLabel(month)}</CardTitle></CardHeader><CardContent><Insights state={state} month={month} /></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Día de la semana (este mes)</CardTitle></CardHeader><CardContent><Columns x="name" series={[{ key: "amount", label: "Gasto" }]} data={A.byWeekday(A.inMonth(A.expenses(state), month))} /></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Gastos hormiga repetidos</CardTitle></CardHeader><CardContent><Ranking empty="No hay gastos pequeños repetidos este mes." data={small.repeated.map((r) => ({ name: r.concept, amount: r.amount, detail: `${r.count}×` }))} /></CardContent></Card>
      </div>
    </div>
  );
}
