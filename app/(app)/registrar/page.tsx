"use client";
import { useEffect, useRef, useState } from "react";
import { EntryFields, toPayload, valid, type Form } from "@/components/entry";
import { prepareReceipt, toWav } from "@/components/media";
import { api, useStore } from "@/components/store";
import { AlertTriangle, CheckCircle2, Keyboard, Loader2, Mic, Receipt, Send, Square, Undo2, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/field";
import { Waveform } from "@/components/waveform";
import { DictateButton } from "@/components/dictate";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/page";
import { cn } from "@/lib/utils";
import { money, toCents } from "@/lib/format";
import { PREFILL_EVENT, takePrefill } from "@/lib/prefill";
import type { Draft } from "@/lib/types";

type Review = { source: "voz" | "texto" | "boleta"; transcript: string; receiptTotal: number | null; items: (Form & { key: number; doubt: string; matched: boolean; duplicate: boolean })[] };
const MAX_SECONDS = 60;

export default function Registrar() {
  const { state, run, refresh, toast } = useStore();
  const blank = (): Form => ({ date: state.today, type: "egreso", categoryId: 0, concept: "", amount: "", note: "", tag: "planificado" });
  const [tab, setTab] = useState<"voz" | "boleta" | "manual">("voz");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [formKey, setFormKey] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const [saved, setSaved] = useState<{ batchId: string; transcript: string; items: Draft[] } | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const discard = useRef(false);
  const hintRef = useRef("");
  hintRef.current = hint;
  const addHint = (t: string) => setHint((h) => `${h ? `${h} ` : ""}${t}`.slice(0, 500));
  const category = (id: number) => state.categories.find((c) => c.id === id)?.name;

  useEffect(() => () => {
    clearInterval(timer.current);
    const r = recorder.current;
    if (r && r.state !== "inactive") { r.onstop = null; r.stop(); r.stream.getTracks().forEach((t) => t.stop()); }
  }, []);

  async function capture(source: Review["source"], payload: () => Promise<object>) {
    setError(""); setSaved(null); setReview(null); setBusy("Analizando con IA…");
    try {
      const res = await api<{ transcript: string; receiptTotal: number | null; items: Draft[] }>("/api/ai/capture", "POST", await payload());
      if (!res.items.length) throw new Error(`No encontré gastos ni ingresos${res.transcript ? ` en: "${res.transcript}"` : ""}`);
      // Voz y texto se guardan directo; si hay dudas o es una boleta, se revisa primero
      if (source !== "boleta" && res.items.every((i) => !i.doubt && !i.duplicate)) {
        const items = res.items.map(({ date, type, categoryId, concept, amount, note, tag }) => ({ date, type, categoryId, concept, amount, note, tag }));
        const { batchId } = await api<{ batchId: string }>("/api/transactions", "POST", { source, items });
        setSaved({ batchId, transcript: res.transcript, items: res.items });
        setText(""); setHint(""); setFile(null);
        await refresh();
      } else {
        setReview({ source, ...res, items: res.items.map((i, key) => ({ ...i, key, amount: i.amount ? (i.amount / 100).toFixed(2) : "" })) });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  function cancelRecording() {
    const r = recorder.current;
    if (r && r.state === "recording") { discard.current = true; r.stop(); }
  }

  async function toggleRecording() {
    if (recorder.current?.state === "recording") { recorder.current.stop(); return; }
    setError("");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(media);
      const chunks: Blob[] = [];
      discard.current = false;
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        clearInterval(timer.current); setSeconds(null); setStream(null);
        media.getTracks().forEach((t) => t.stop());
        if (discard.current) { toast({ text: "Grabación cancelada, no se registró nada" }); return; }
        capture("voz", async () => ({ kind: "voz", mimeType: "audio/wav", hint: hintRef.current, data: await toWav(new Blob(chunks, { type: rec.mimeType })) }));
      };
      recorder.current = rec;
      rec.start();
      setStream(media);
      let s = 0;
      setSeconds(0);
      timer.current = setInterval(() => { setSeconds(++s); if (s >= MAX_SECONDS && rec.state === "recording") rec.stop(); }, 1000);
    } catch {
      setError("No pude usar el micrófono. Da permiso en el navegador (requiere HTTPS o localhost).");
    }
  }

  async function saveReview() {
    const r = review!;
    let batchId = "";
    const ok = await run(async () => {
      ({ batchId } = await api<{ batchId: string }>("/api/transactions", "POST", {
        source: r.source, items: r.items.map(({ date, type, categoryId, concept, amount, note, tag }) => toPayload({ date, type, categoryId, concept, amount, note, tag })),
      }));
    });
    if (!ok) return;
    toast({ text: `${r.items.length} movimiento(s) guardado(s)`, undo: () => api(`/api/batch/${batchId}`, "DELETE") });
    setReview(null); setText(""); setHint(""); setFile(null);
  }

  async function saveManual(e: React.FormEvent) {
    e.preventDefault();
    let batchId = "";
    if (await run(async () => { ({ batchId } = await api<{ batchId: string }>("/api/transactions", "POST", { source: "manual", items: [toPayload(form)] })); })) {
      toast({ text: `Guardado: ${form.concept} ${money(toCents(form.amount))}`, undo: () => api(`/api/batch/${batchId}`, "DELETE") });
      setForm({ ...blank(), date: form.date });
      setFormKey((k) => k + 1);
    }
  }

  // Llega desde el chat flotante con un concepto ya elegido.
  useEffect(() => {
    const apply = () => {
      const p = takePrefill();
      if (!p) return;
      setTab("manual"); setError("");
      setForm({ ...blank(), type: p.type, concept: p.concept, categoryId: p.categoryId });
      setFormKey((k) => k + 1);
    };
    apply();
    window.addEventListener(PREFILL_EVENT, apply);
    return () => window.removeEventListener(PREFILL_EVENT, apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reviewTotal = review?.items.reduce((s, i) => s + (toCents(i.amount) || 0), 0) ?? 0;

  return (
    <div className="mx-auto grid max-w-2xl gap-5">
      <PageHeader title="Registrar" description="Dicta, escribe, sube una boleta o ingresa los datos a mano" />
      <Tabs value={tab} onValueChange={(v) => { setTab(v as typeof tab); setError(""); }}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="voz" disabled={seconds !== null}><Mic /> Voz o texto</TabsTrigger>
          <TabsTrigger value="boleta" disabled={seconds !== null}><Receipt /> Boleta</TabsTrigger>
          <TabsTrigger value="manual" disabled={seconds !== null}><Keyboard /> Manual</TabsTrigger>
        </TabsList>
      </Tabs>
      {!state.aiEnabled && tab !== "manual" && <Alert className="border-warn/40"><AlertTriangle className="text-warn" /><AlertDescription>Configura GEMINI_API_KEY para usar la IA.</AlertDescription></Alert>}

      {tab === "voz" && (
        <Card>
          <CardContent className="grid gap-6">
            <div className="flex flex-col items-center gap-3 py-2">
              <Button size="icon" onClick={toggleRecording} disabled={!!busy} aria-label={seconds !== null ? "Detener grabación" : "Grabar"}
                className={cn("size-24 rounded-full shadow-md", seconds !== null && "animate-pulse bg-bad text-white hover:bg-bad/90")}>
                {seconds !== null ? <Square className="size-9 fill-current" /> : <Mic className="size-9" />}
              </Button>
              {seconds !== null && (
                <Button type="button" variant="outline" size="sm" onClick={cancelRecording}><X /> Cancelar grabación</Button>
              )}
              {seconds !== null && (
                <div className="flex w-full max-w-xs items-center gap-3 rounded-full border bg-muted/40 px-4 py-2 text-bad">
                  <span className="size-2 shrink-0 animate-pulse rounded-full bg-bad" aria-hidden />
                  <Waveform stream={stream} className="h-8 min-w-0 flex-1" />
                  <span className="shrink-0 text-sm tabular-nums text-foreground">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
                </div>
              )}
              <p className="text-center text-sm text-muted-foreground">
                {seconds !== null ? `Grabando… ${seconds}s (toca el cuadro para registrar, o cancela)` : "Di, por ejemplo: “gasté 20 soles en café y 5 en un emoliente”"}
              </p>
            </div>
            <Field label="Indicación para la grabación (opcional)" hint="Ej. “las pilas ponlas como Pilas”, “todo esto fue impulsivo”. Si escribes el texto abajo, pon ahí mismo lo que necesites.">
              <div className="flex gap-2">
                <Input value={hint} maxLength={500} onChange={(e) => setHint(e.target.value)} placeholder="Qué concepto o categoría usar…" disabled={seconds !== null || !!busy} />
                <DictateButton onText={addHint} disabled={seconds !== null || !!busy} />
              </div>
            </Field>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) capture("texto", async () => ({ kind: "texto", text })); }}>
              <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="…o escríbelo aquí" aria-label="Escribir movimientos" />
              <Button disabled={!!busy || !text.trim() || seconds !== null}><Send /> <span className="hidden sm:inline">Registrar</span></Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === "boleta" && (
        <Card>
          <CardContent className="grid gap-4">
            <p className="text-sm text-muted-foreground">Sube una foto o PDF de tu boleta, factura o captura de Yape/Plin. Podrás corregir todo antes de guardar.</p>
            <Input type="file" accept="image/*,application/pdf" aria-label="Archivo de boleta" disabled={!!busy} className="cursor-pointer"
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            {file && <p className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm"><span className="min-w-0 truncate">{file.name}</span><button type="button" className="shrink-0 text-xs text-muted-foreground hover:text-foreground" onClick={() => setFile(null)}>Quitar</button></p>}
            <Field label="Indicación (opcional)" hint="Ej. “el arroz y los fideos van como Abarrotes”, “usa el concepto Pan para las bolsas de pan”.">
              <div className="flex items-start gap-2">
                <Textarea value={hint} maxLength={500} rows={2} onChange={(e) => setHint(e.target.value)} placeholder="Qué concepto o categoría usar para ciertos ítems…" disabled={!!busy} />
                <DictateButton onText={addHint} disabled={!!busy} />
              </div>
            </Field>
            <Button disabled={!file || !!busy} onClick={() => file && capture("boleta", async () => ({ kind: "boleta", hint, ...(await prepareReceipt(file)) }))}><Receipt /> Analizar boleta</Button>
          </CardContent>
        </Card>
      )}

      {tab === "manual" && (
        <Card>
          <CardContent>
            <form className="grid gap-5" onSubmit={saveManual}>
              <div className="grid gap-4 sm:grid-cols-2"><EntryFields key={formKey} value={form} onChange={setForm} /></div>
              <Button disabled={!valid(form)}>Guardar movimiento</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="size-4 animate-spin" />{busy}</p>}
      {error && <Alert className="border-bad/40" role="alert"><AlertTriangle className="text-bad" /><AlertDescription className="text-bad">{error}</AlertDescription></Alert>}

      {saved && (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 className="size-5 text-good" /> Guardado</CardTitle>
            <Button variant="outline" size="sm" onClick={async () => { if (await run(() => api(`/api/batch/${saved.batchId}`, "DELETE"), "Deshecho")) setSaved(null); }}><Undo2 /> Deshacer</Button>
          </CardHeader>
          <CardContent className="grid gap-2">
            {saved.transcript && <p className="text-sm italic text-muted-foreground">“{saved.transcript}”</p>}
            <Table><TableBody>{saved.items.map((i, n) => (
              <TableRow key={n}>
                <TableCell>{i.concept} {i.matched && <Badge variant="secondary" className="ml-1 font-normal">ya conocido</Badge>}<div className="text-xs text-muted-foreground">{category(i.categoryId)} · {i.type}{i.note && ` · ${i.note}`}</div></TableCell>
                <TableCell className="text-right font-medium tabular">{money(i.amount)}</TableCell>
              </TableRow>
            ))}</TableBody></Table>
          </CardContent>
        </Card>
      )}

      {review && (
        <Card>
          <CardHeader><CardTitle className="text-base">Revisa antes de guardar</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {review.transcript && <p className="text-sm italic text-muted-foreground">“{review.transcript}”</p>}
            {review.receiptTotal != null && (
              <Alert className={Math.abs(review.receiptTotal - reviewTotal) > 1 ? "border-warn/40" : "border-good/40"}>
                <AlertDescription className="text-foreground">Total de la boleta: <b className="tabular">{money(review.receiptTotal)}</b> · Suma de la tabla: <b className="tabular">{money(reviewTotal)}</b></AlertDescription>
              </Alert>
            )}
            {review.items.map((item) => (
              <div key={item.key} className={cn("grid gap-4 rounded-xl border p-4 sm:grid-cols-2", (item.doubt || item.duplicate) && "border-warn/60 bg-warn/5")}>
                {(item.doubt || item.duplicate) && (
                  <p className="flex items-start gap-2 text-sm text-warn sm:col-span-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    {[item.doubt, item.duplicate && "Posible duplicado: ya existe uno igual en esa fecha"].filter(Boolean).join(" · ")}</p>
                )}
                <EntryFields value={item} onChange={(f) => setReview({ ...review, items: review.items.map((i) => (i.key === item.key ? { ...i, ...f } : i)) })} />
                <div className="sm:col-span-2">
                  <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => { const items = review.items.filter((i) => i.key !== item.key); setReview(items.length ? { ...review, items } : null); }}><X /> Quitar este ítem</Button>
                </div>
              </div>
            ))}
            <div className="flex gap-2">
              <Button onClick={saveReview} disabled={!review.items.every(valid)}>Guardar {review.items.length}</Button>
              <Button variant="outline" onClick={() => setReview(null)}>Descartar</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
