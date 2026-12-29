"use client";
import { HeartHandshake, ShieldCheck, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Meter } from "@/components/charts";
import * as A from "@/lib/analytics";
import { money } from "@/lib/format";
import { openAssistant } from "@/lib/prefill";
import type { AppState } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Lo primero que ves al abrir la app: cuánto puedes gastar hoy para cumplir tu tope, y un freno antes de gastar. */
export function CapHero({ state, onDefine }: { state: AppState; onDefine: () => void }) {
  const d = A.dailyAllowance(state);
  if (!d) {
    return (
      <Card className="border-dashed"><CardContent className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-sm"><Target className="size-5 text-primary" /><span>Define un tope de gasto mensual y aquí verás cuánto puedes gastar cada día.</span></div>
        <Button size="sm" onClick={onDefine}>Definir tope</Button>
      </CardContent></Card>
    );
  }
  const over = d.left < 0, tight = !over && d.ratio >= 0.85;
  const aheadOfPace = d.ratio > d.elapsed + 0.05; // vas más rápido que el calendario
  const tone = over || d.todayLeft < 0 ? "bad" : tight || d.todayLeft === 0 || aheadOfPace ? "warn" : "good";
  const title = over ? `Ya superaste tu tope por ${money(-d.left)}`
    : d.todayLeft > 0 ? `Hoy puedes gastar hasta ${money(d.todayLeft)}`
    : d.todayLeft === 0 ? "Hoy ya usaste todo tu presupuesto del día"
    : `Hoy te pasaste ${money(-d.todayLeft)} de tu presupuesto del día`;
  const detail = over ? "Cada gasto extra te aleja más. Si puedes, evítalos lo que resta del mes."
    : aheadOfPace ? `Llevas ${Math.round(d.ratio * 100)}% del tope y solo ${Math.round(d.elapsed * 100)}% del mes. Para llegar, baja el ritmo.`
    : `Llevas ${Math.round(d.ratio * 100)}% del tope con ${Math.round(d.elapsed * 100)}% del mes: vas bien. Te quedan ${money(d.left)} para ${d.daysLeft} ${d.daysLeft === 1 ? "día" : "días"}.`;
  return (
    <Card className={cn("border-l-4", tone === "bad" ? "border-l-bad" : tone === "warn" ? "border-l-warn" : "border-l-good")}>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tu tope de {money(d.cap)}</div>
            <div className="text-xl font-semibold leading-tight sm:text-2xl">{title}</div>
            <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
          </div>
          <div className="flex shrink-0 gap-2"><Button variant="outline" onClick={() => openAssistant("puedo")}><ShieldCheck /> Antes de gastar</Button><Button variant="outline" onClick={() => openAssistant("consejo")}><HeartHandshake /> Aconséjame</Button></div>
        </div>
        <div className="grid gap-1">
          <Meter value={d.ratio} tone={over ? "bad" : tone === "good" ? "good" : "warn"} />
          <div className="flex justify-between text-xs text-muted-foreground tabular"><span>Gastado {money(d.spent)}</span><span>Hoy: {money(d.todaySpent)} de {money(d.allowance)}</span></div>
        </div>
      </CardContent>
    </Card>
  );
}
