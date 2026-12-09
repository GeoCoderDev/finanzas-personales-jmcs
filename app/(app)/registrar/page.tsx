"use client";
import { useEffect, useRef, useState } from "react";
import { EntryFields, toPayload, valid, type Form } from "@/components/entry";
import { prepareReceipt, toWav } from "@/components/media";
import { api, useStore } from "@/components/store";
import { money, toCents } from "@/lib/format";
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
  const [form, setForm] = useState<Form>(blank);
  const [formKey, setFormKey] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const [saved, setSaved] = useState<{ batchId: string; transcript: string; items: Draft[] } | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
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
        setText("");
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

  async function toggleRecording() {
    if (recorder.current?.state === "recording") { recorder.current.stop(); return; }
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        clearInterval(timer.current); setSeconds(null);
        stream.getTracks().forEach((t) => t.stop());
        capture("voz", async () => ({ kind: "voz", mimeType: "audio/wav", data: await toWav(new Blob(chunks, { type: rec.mimeType })) }));
      };
      recorder.current = rec;
      rec.start();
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
    setReview(null); setText("");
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

  const reviewTotal = review?.items.reduce((s, i) => s + (toCents(i.amount) || 0), 0) ?? 0;

  return (
    <div className="stack" style={{ maxWidth: 720, margin: "0 auto" }}>
      <h1>Registrar</h1>
      <div className="row">
        {([["voz", "🎤 Voz o texto"], ["boleta", "🧾 Boleta"], ["manual", "✍️ Manual"]] as const).map(([id, label]) =>
          <button key={id} className={tab === id ? "primary" : ""} onClick={() => { setTab(id); setError(""); }} disabled={seconds !== null}>{label}</button>)}
      </div>
      {!state.aiEnabled && tab !== "manual" && <p className="alert">Configura GEMINI_API_KEY para usar la IA.</p>}

      {tab === "voz" && (
        <div className="card stack">
          <button className={`mic primary ${seconds !== null ? "recording" : ""}`} onClick={toggleRecording} disabled={!!busy} aria-label={seconds !== null ? "Detener grabación" : "Grabar"}>
            {seconds !== null ? "■" : "🎤"}
          </button>
          <p className="muted" style={{ textAlign: "center", margin: 0 }}>
            {seconds !== null ? `Grabando… ${seconds}s (toca para terminar)` : "Di, por ejemplo: “gasté 20 soles en café y 5 en un emoliente”"}
          </p>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) capture("texto", async () => ({ kind: "texto", text })); }}>
            <input style={{ flex: 1 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="…o escríbelo aquí" aria-label="Escribir movimientos" />
            <button disabled={!!busy || !text.trim() || seconds !== null}>Registrar</button>
          </form>
        </div>
      )}

      {tab === "boleta" && (
        <div className="card stack">
          <p style={{ margin: 0 }}>Sube una foto o PDF de tu boleta, factura o captura de Yape/Plin. Podrás corregir todo antes de guardar.</p>
          <input type="file" accept="image/*,application/pdf" aria-label="Archivo de boleta" disabled={!!busy}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) capture("boleta", async () => ({ kind: "boleta", ...(await prepareReceipt(file)) })); }} />
        </div>
      )}

      {tab === "manual" && (
        <form className="card stack" onSubmit={saveManual}>
          <div className="entry"><EntryFields key={formKey} value={form} onChange={setForm} /></div>
          <button className="primary" disabled={!valid(form)}>Guardar</button>
        </form>
      )}

      {busy && <p className="muted" role="status">{busy}</p>}
      {error && <p className="alert alerta" role="alert">{error}</p>}

      {saved && (
        <div className="card stack">
          <div className="row between">
            <h2 style={{ margin: 0 }}>✅ Guardado</h2>
            <button onClick={async () => { if (await run(() => api(`/api/batch/${saved.batchId}`, "DELETE"), "Deshecho")) setSaved(null); }}>Deshacer</button>
          </div>
          {saved.transcript && <p className="muted small" style={{ margin: 0 }}>“{saved.transcript}”</p>}
          <table><tbody>{saved.items.map((i, n) => (
            <tr key={n}><td>{i.concept} {i.matched && <span className="chip">ya conocido</span>}<div className="muted small">{category(i.categoryId)} · {i.type}{i.note && ` · ${i.note}`}</div></td><td className="num">{money(i.amount)}</td></tr>
          ))}</tbody></table>
        </div>
      )}

      {review && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Revisa antes de guardar</h2>
          {review.transcript && <p className="muted small" style={{ margin: 0 }}>“{review.transcript}”</p>}
          {review.receiptTotal != null && (
            <p className={Math.abs(review.receiptTotal - reviewTotal) > 1 ? "warn" : "good"} style={{ margin: 0 }}>
              Total de la boleta: {money(review.receiptTotal)} · Suma de la tabla: {money(reviewTotal)}
            </p>
          )}
          {review.items.map((item) => (
            <div key={item.key} className={`entry ${item.doubt || item.duplicate ? "doubtful" : ""}`}>
              {(item.doubt || item.duplicate) && <p className="full warn small" style={{ margin: 0 }}>⚠ {[item.doubt, item.duplicate && "Posible duplicado: ya existe uno igual en esa fecha"].filter(Boolean).join(" · ")}</p>}
              <EntryFields value={item} onChange={(f) => setReview({ ...review, items: review.items.map((i) => (i.key === item.key ? { ...i, ...f } : i)) })} />
              <button className="link danger full" onClick={() => { const items = review.items.filter((i) => i.key !== item.key); setReview(items.length ? { ...review, items } : null); }}>Quitar este ítem</button>
            </div>
          ))}
          <div className="row">
            <button className="primary" onClick={saveReview} disabled={!review.items.every(valid)}>Guardar {review.items.length}</button>
            <button onClick={() => setReview(null)}>Descartar</button>
          </div>
        </div>
      )}
    </div>
  );
}
