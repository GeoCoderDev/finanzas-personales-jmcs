"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Gauge, PiggyBank, Plus, SlidersHorizontal, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Meter } from "@/components/charts";
import { CapHero } from "@/components/cap-hero";
import { Field } from "@/components/field";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { PageHeader, Stat } from "@/components/page";
import { api, useStore } from "@/components/store";
import { layout, WIDGETS } from "@/components/widgets";
import * as A from "@/lib/analytics";
import { addMonths, money, monthLabel, toCents } from "@/lib/format";
import type { Widget } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function Dashboard() {
  const { state, run } = useStore();
  const [month, setMonth] = useState(state.today.slice(0, 7));
  const [draft, setDraft] = useState<Widget[] | null>(null);
  const widgets = draft ?? layout(state.settings.dashboard);
  const balance = A.balances(state, month);
  const spent = A.sum(A.inMonth(A.expenses(state), month));
  const earned = A.sum(A.inMonth(A.incomes(state), month));
  const cap = A.capStatus(state, month);
  const [capOpen, setCapOpen] = useState(false);
  const [capText, setCapText] = useState("");
  const previous = A.sum(A.inMonth(A.expenses(state), addMonths(month, -1)));

  const move = (i: number, delta: number) => {
    const next = [...widgets];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    setDraft(next);
  };
  const patch = (id: string, change: Partial<Widget>) => setDraft(widgets.map((w) => (w.id === id ? { ...w, ...change } : w)));
  const isCurrent = month >= state.today.slice(0, 7);

  return (
    <div className="grid gap-6">
      <PageHeader title={monthLabel(month)} description="Resumen de tu dinero este mes">
        <div className="flex items-center rounded-lg border bg-card shadow-xs">
          <Button variant="ghost" size="icon" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mes anterior"><ChevronLeft /></Button>
          <Button variant="ghost" size="sm" className="tabular" onClick={() => setMonth(state.today.slice(0, 7))} disabled={isCurrent}>Hoy</Button>
          <Button variant="ghost" size="icon" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mes siguiente" disabled={isCurrent}><ChevronRight /></Button>
        </div>
        <Button variant="outline" onClick={() => setDraft(widgets)}><SlidersHorizontal /> <span className="hidden sm:inline">Elegir gráficos</span></Button>
        <Button asChild><Link href="/registrar"><Plus /> Registrar</Link></Button>
      </PageHeader>

      {isCurrent && <CapHero state={state} onDefine={() => { setCapText(""); setCapOpen(true); }} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Saldo total" icon={<Wallet className="size-4" />} tone={balance.total < 0 ? "bad" : undefined} value={money(balance.total)} hint={`A fin de ${monthLabel(month)}`} />
        <Stat label="Libre para gastar" icon={<PiggyBank className="size-4" />} tone={balance.available < 0 ? "bad" : undefined} value={money(balance.available)}
          hint={<>{money(balance.assigned)} en fondos · <Link className="text-primary hover:underline" href="/ahorros">ver</Link></>} />
        <Stat label="Ingresos del mes" icon={<TrendingUp className="size-4 text-good" />} value={money(earned)} />
        <Stat label="Egresos del mes" icon={<TrendingDown className="size-4 text-bad" />} value={money(spent)} hint={`Mes anterior: ${money(previous)}`} />
        <Stat className="col-span-2 lg:col-span-1" label={cap ? "Te queda de tu tope" : "Tope de gasto"} icon={<Gauge className="size-4" />}
          tone={cap ? (cap.left < 0 ? "bad" : cap.ratio >= 0.85 ? "warn" : "good") : undefined}
          value={cap ? money(cap.left) : "Sin definir"}
          hint={<span className="grid gap-1.5">
            {cap && <Meter value={cap.ratio} tone={cap.ratio > 1 ? "bad" : cap.ratio >= 0.85 ? "warn" : "good"} className="h-1.5" />}
            <span>{cap ? (cap.left < 0 ? `Te pasaste ${money(-cap.left)} de ${money(cap.cap)}` : `${money(cap.spent)} de ${money(cap.cap)}`) : "Un máximo de egresos por mes"}</span>
            <span>
              {cap?.perDay != null && cap.left >= 0 && `≈ ${money(cap.perDay)} al día · `}<button type="button" className="text-primary hover:underline" onClick={() => { setCapText(cap ? String(cap.cap / 100) : ""); setCapOpen(true); }}>{cap ? "cambiar tope" : "definir tope"}</button>
            </span>
          </span>} />
      </div>

      <Dialog open={capOpen} onOpenChange={setCapOpen}>
        <DialogContent className="sm:max-w-md">
          <form className="grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            const cents = toCents(capText || "0");
            run(() => api("/api/settings", "PUT", { caps: { ...(state.settings.caps ?? {}), [month]: cents } }), cents ? "Tope guardado" : "Tope quitado").then((ok) => ok && setCapOpen(false));
          }}>
            <DialogHeader><DialogTitle>Tope de gasto · {monthLabel(month)}</DialogTitle>
              <DialogDescription>Lo máximo que quieres gastar en el mes. Rige desde este mes en adelante, hasta que lo cambies en otro mes.</DialogDescription></DialogHeader>
            <Field label="Máximo de egresos (S/)"><Input autoFocus type="number" min="0" step="0.01" inputMode="decimal" value={capText} onChange={(e) => setCapText(e.target.value)} placeholder="Ej. 2400" /></Field>
            <DialogFooter className="sm:justify-between">
              <Button type="button" variant="ghost" disabled={!cap} onClick={() => run(() => api("/api/settings", "PUT", { caps: { ...(state.settings.caps ?? {}), [month]: 0 } }), "Tope quitado").then((ok) => ok && setCapOpen(false))}>Quitar tope</Button>
              <Button>Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {!state.transactions.length && (
        <Alert><AlertDescription>Aún no hay movimientos. <Link className="font-medium text-primary hover:underline" href="/importar">Importa tu Excel</Link> para empezar con todo tu historial.</AlertDescription></Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {widgets.filter((w) => w.visible).map((w) => {
          const def = WIDGETS.find((d) => d.id === w.id)!;
          return (
            <Card key={w.id} className={cn("min-w-0", w.wide && "md:col-span-2")}>
              <CardHeader><CardTitle className="text-base">{def.title}</CardTitle></CardHeader>
              <CardContent>{def.render({ state, month })}</CardContent>
            </Card>
          );
        })}
      </div>

      <Sheet open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Personalizar dashboard</SheetTitle>
            <SheetDescription>Elige qué gráficos ver, su orden y si ocupan todo el ancho.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 divide-y overflow-y-auto px-4">
            {draft?.map((w, i) => (
              <div key={w.id} className="flex items-center gap-3 py-3">
                <Switch checked={w.visible} onCheckedChange={(v) => patch(w.id, { visible: v })} aria-label={`Mostrar ${WIDGETS.find((d) => d.id === w.id)!.title}`} />
                <div className="min-w-0 flex-1">
                  <div className={cn("truncate text-sm", !w.visible && "text-muted-foreground")}>{WIDGETS.find((d) => d.id === w.id)!.title}</div>
                  <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => patch(w.id, { wide: !w.wide })}>{w.wide ? "Ancho completo" : "Media columna"} · cambiar</button>
                </div>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir"><ArrowUp /></Button>
                <Button variant="ghost" size="icon" className="size-8" onClick={() => move(i, 1)} disabled={i === draft.length - 1} aria-label="Bajar"><ArrowDown /></Button>
              </div>
            ))}
          </div>
          <SheetFooter className="flex-row justify-end border-t">
            <Button variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button onClick={async () => { if (await run(() => api("/api/settings", "PUT", { dashboard: draft }), "Dashboard guardado")) setDraft(null); }}>Guardar</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
