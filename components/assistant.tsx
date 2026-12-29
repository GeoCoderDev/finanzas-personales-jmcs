"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Gauge, HeartHandshake, Loader2, MessageCircle, Mic, NotebookPen, Paperclip, Search, Send, ShieldCheck, Sparkles, Square, Tags, Trash2, Wand2, X, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as A from "@/lib/analytics";
import { conceptKey, tokens } from "@/lib/concepts";
import { addMonths, money, toCents } from "@/lib/format";
import { OPEN_ASSISTANT_EVENT, sendPrefill } from "@/lib/prefill";
import type { Preview } from "@/lib/command";
import type { ConfigPreview } from "@/lib/config";
import { limitRows, SCOPE_LABEL } from "@/lib/limits";
import { ConfigCard } from "./config-card";
import { DictateButton } from "./dictate";
import type { AppState } from "@/lib/types";
import { cn } from "@/lib/utils";
import { prepareReceipt, toWav } from "./media";
import { Waveform } from "./waveform";
import { api, useStore } from "./store";

interface Suggestion { concept: string; categoryId: number; category: string; isNew: boolean; count: number; lastAmount: number; reason: string; source: "ia" | "local" }
interface Msg { id: number; role: "user" | "bot"; text?: string; suggestions?: Suggestion[]; pending?: boolean; image?: string; config?: ConfigPreview; plan?: Preview; planState?: "open" | "working" | "done" | "cancelled" }
type Mode = "concepto" | "llevo" | "libre" | "ordenes" | "puedo" | "consejo";
/** Modos de IA que aceptan voz e imágenes. */
const RICH: Mode[] = ["consejo", "libre"];
const MAX_VOICE = 60;
interface BeforeRow { id: number; date: string; type: "ingreso" | "egreso"; categoryId: number; concept: string; amount: number; note: string; tag: string; source: string; batchId: string | null }

const MODES: Record<Mode, { label: string; icon: LucideIcon; placeholder: string; intro: string; needsAi?: boolean }> = {
  concepto: { label: "¿Qué concepto uso?", icon: Tags, placeholder: "Ej. pan francés, salchichas…", intro: "Dime qué compraste y te digo con cuál de tus conceptos registrarlo. Puedes seguir escribiendo uno tras otro." },
  llevo: { label: "¿Cuánto llevo en…?", icon: Search, placeholder: "Un concepto o categoría. Ej. Pan, Comida", intro: "Escribe un concepto o categoría y te digo cuánto llevas este mes." },
  puedo: { label: "¿Puedo gastar?", icon: ShieldCheck, placeholder: "Monto y qué es. Ej. 35 pizza", intro: "Antes de gastar, dime cuánto y en qué (ej. “35 pizza”) y te digo cómo afecta tu tope del mes y de hoy." },
  consejo: { label: "Aconséjame", icon: HeartHandshake, placeholder: "¿Qué quieres comprar? Escribe, habla o adjunta una foto", intro: "Cuéntame qué quieres gastar: escríbelo, háblame con el micrófono o adjunta una foto (producto, precio, menú, captura…). Te aconsejo con tu tope y tu historial; no registro nada.", needsAi: true },
  ordenes: { label: "Modificar", icon: Wand2, placeholder: "Ej. pasa lo de pichanga a Deportes", intro: "Dime qué cambiar o configurar y te lo muestro antes de guardar. Puedes hablar con el micrófono. Ej.: “pasa todo lo de pichanga a Deportes”, “tope de 150 al mes en Comida”, “lo de taxi siempre va en Pasajes”, “crea la etiqueta regalo”. Nada se guarda hasta que confirmes y puedes deshacerlo.", needsAi: true },
  libre: { label: "Pregunta libre", icon: Sparkles, placeholder: "Pregunta lo que quieras sobre tus finanzas", intro: "Pregúntame sobre tus gastos, ahorros o presupuestos.", needsAi: true },
};

/** Respuestas que se calculan aquí mismo: instantáneas y sin gastar IA. */
function howMuch(state: AppState, text: string) {
  const month = state.today.slice(0, 7), prev = addMonths(month, -1);
  const key = conceptKey(text), want = tokens(text);
  const cat = state.categories.find((c) => c.type === "egreso" && conceptKey(c.name) === key)
    ?? state.categories.find((c) => c.type === "egreso" && key && conceptKey(c.name).includes(key));
  const all = A.expenses(state).filter((t) => (cat ? t.categoryId === cat.id : want.length > 0 && want.every((w) => tokens(t.concept).includes(w))));
  const label = cat ? `la categoría ${cat.name}` : `«${text.trim()}»`;
  if (!all.length) return `No encontré gastos de ${label}. Prueba con otro nombre o usa "¿Qué concepto uso?".`;
  const now = A.inMonth(all, month), before = A.inMonth(all, prev);
  const total = A.sum(now);
  const name = cat ? cat.name : text.trim().replace(/^./, (c) => c.toUpperCase());
  const lines = [`${name}: ${money(total)} este mes (${now.length} ${now.length === 1 ? "compra" : "compras"}).`];
  if (before.length) lines.push(`Mes anterior: ${money(A.sum(before))} (${before.length}).`);
  if (now.length > 1) lines.push(`Promedio por compra: ${money(Math.round(total / now.length))}.`);
  const last = [...all].sort((a, b) => b.date.localeCompare(a.date))[0];
  lines.push(`Última compra: ${last.concept} ${money(last.amount)} (${last.date.slice(8, 10)}/${last.date.slice(5, 7)}).`);
  return lines.join("\n");
}

/** «¿Puedo gastar…?»: respuesta local, sin IA. Un freno para pensarlo antes de gastar. */
function canISpend(state: AppState, text: string) {
  const m = text.match(/\d+(?:[.,]\d{1,2})?/);
  if (!m) return "Dime el monto, por ejemplo: “35 pizza”.";
  const amount = toCents(m[0].replace(",", "."));
  if (amount <= 0) return "Dime un monto mayor a cero.";
  const what = text.replace(m[0], "").replace(/\b(s\/|soles?)\b/gi, "").trim();
  const r = A.canSpend(state, amount);
  if (!r) return "Aún no tienes tope definido. Defínelo en el inicio (tarjeta «Definir tope») y te diré cómo te afecta cada gasto.";
  const lines: string[] = [];
  lines.push(r.overMonth ? `🔴 Con ${money(amount)} te pasarías del tope por ${money(-r.leftAfter)}.` : r.overToday ? `🟡 Es más de lo que te toca hoy (${money(Math.max(r.todayLeft, 0))}), pero aún entra en el mes.` : `🟢 Entra en tu presupuesto de hoy (${money(r.todayLeft)}).`);
  if (!r.overMonth) lines.push(`Después te quedarían ${money(r.leftAfter)} de tu tope${r.perDayAfter != null ? ` (≈ ${money(r.perDayAfter)} al día el resto del mes)` : ""}.`);
  const key = conceptKey(what);
  if (key) {
    const past = A.expenses(state).filter((t) => conceptKey(t.concept).includes(key));
    if (past.length) lines.push(`Ya gastaste en «${what}» ${past.length} ${past.length === 1 ? "vez" : "veces"}: en total ${money(A.sum(past))}.`);
  }
  lines.push(r.overMonth || r.overToday ? "¿De verdad lo necesitas hoy? Puedes dejarlo para otro día o buscar una opción más barata." : "Si no es necesario, cada sol que no gastas te acerca a tu meta.");
  return lines.join("\n");
}

function summary(state: AppState) {
  const month = state.today.slice(0, 7);
  const b = A.balances(state, month), spent = A.sum(A.inMonth(A.expenses(state), month)), earned = A.sum(A.inMonth(A.incomes(state), month));
  const cap = A.capStatus(state, month);
  return [`Libre para gastar: ${money(b.available)}`, `Ingresos del mes: ${money(earned)}`, `Egresos del mes: ${money(spent)}`, cap && (cap.left < 0 ? `Tope del mes: te pasaste ${money(-cap.left)} (tope ${money(cap.cap)})` : `Tope del mes: te quedan ${money(cap.left)} de ${money(cap.cap)}${cap.perDay != null ? ` (≈ ${money(cap.perDay)} al día)` : ""}`), `Saldo total: ${money(b.total)}`].filter(Boolean).join("\n");
}

function budgets(state: AppState) {
  const rows = A.budgetStatus(state, state.today.slice(0, 7)).sort((a, b) => b.ratio - a.ratio);
  const limits = limitRows(state, state.today.slice(0, 7)).filter((l) => l.scope !== "categoria");
  if (!rows.length && !limits.length) return "Aún no tienes presupuestos ni topes. Créalos en Topes y reglas (o pídemelo en «Modificar»).";
  const dot = (ratio: number) => (ratio > 1 ? "🔴" : ratio >= 0.8 ? "🟡" : "🟢");
  return [
    ...rows.map((r) => `${dot(r.ratio)} ${r.name}: ${money(r.spent)} / ${money(r.budget)} (${Math.round(r.ratio * 100)}%)`),
    ...limits.map((l) => `${dot(l.ratio)} ${l.label} (${SCOPE_LABEL[l.scope].toLowerCase()}): ${money(l.spent)} / ${money(l.amount)} (${Math.round(l.ratio * 100)}%)`),
  ].join("\n");
}

function SuggestionCard({ s, best, onUse }: { s: Suggestion; best: boolean; onUse: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-2 rounded-xl border bg-card p-3 text-card-foreground">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 font-medium">{s.concept}{s.isNew && <Badge variant="outline" className="border-warn/40 text-warn">Nuevo</Badge>}</div>
          <div className="text-xs text-muted-foreground">{s.category || "Sin categoría"}{!s.isNew && ` · ${s.count} ${s.count === 1 ? "vez" : "veces"} · último ${money(s.lastAmount)}`}</div>
        </div>
        {best && !s.isNew && <Badge className="shrink-0">Mejor opción</Badge>}
      </div>
      {s.reason && <p className="text-xs text-muted-foreground">{s.reason}</p>}
      <div className="flex gap-2">
        <Button size="sm" className="h-8 flex-1" onClick={onUse}><NotebookPen /> Registrar con este</Button>
        <Button size="sm" variant="outline" className="h-8" aria-label={`Copiar ${s.concept}`}
          onClick={async () => { await navigator.clipboard?.writeText(s.concept).catch(() => null); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}

function PlanCard({ m, onApply, onCancel }: { m: Msg; onApply: () => void; onCancel: () => void }) {
  const p = m.plan!, st = m.planState;
  const del = p.action === "delete";
  const hidden = p.count - p.sample.length;
  return (
    <div className={cn("grid gap-2 rounded-xl border p-3", del ? "border-destructive/40 bg-destructive/5" : "bg-card")}>
      <div className="text-sm font-medium">{p.count} {p.count === 1 ? "movimiento" : "movimientos"} {del ? "se eliminarían" : "cambiarían"}</div>
      <ul className="grid gap-0.5 text-xs">{p.describe.map((d) => <li key={d} className="font-medium text-primary">{d}</li>)}</ul>
      <ul className="grid divide-y rounded-lg border bg-background text-xs">
        {p.sample.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2 px-2 py-1.5">
            <span className="min-w-0 truncate"><span className="text-muted-foreground">{t.date.slice(8, 10)}/{t.date.slice(5, 7)}</span> {t.concept} <span className="text-muted-foreground">· {t.category}</span></span>
            <span className="shrink-0 tabular-nums">{money(t.amount)}</span>
          </li>
        ))}
        {hidden > 0 && <li className="px-2 py-1.5 text-muted-foreground">…y {hidden} más</li>}
      </ul>
      {p.notes.map((n) => <p key={n} className="text-xs text-muted-foreground">{n}</p>)}
      {st === "done" ? <p className="flex items-center gap-1.5 text-xs font-medium text-primary"><Check className="size-3.5" /> Hecho. Si te equivocaste, usa «Deshacer» en el aviso.</p>
        : st === "cancelled" ? <p className="text-xs text-muted-foreground">Cancelado, no se cambió nada.</p>
        : (
          <div className="flex gap-2">
            <Button size="sm" variant={del ? "destructive" : "default"} className="h-8 flex-1" disabled={st === "working"} onClick={onApply}>
              {st === "working" ? <Loader2 className="animate-spin" /> : del ? <Trash2 /> : <Check />} {del ? "Eliminar" : "Aplicar cambios"}
            </Button>
            <Button size="sm" variant="outline" className="h-8" disabled={st === "working"} onClick={onCancel}>Cancelar</Button>
          </div>
        )}
    </div>
  );
}

export function Assistant() {
  const { state, refresh } = useStore();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("concepto");
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const id = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [attached, setAttached] = useState<{ file: File; url: string } | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const discard = useRef(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const submitRef = useRef<(raw?: string, audio?: string) => unknown>(() => undefined);

  const add = useCallback((m: Omit<Msg, "id">) => { const n = ++id.current; setMsgs((list) => [...list, { ...m, id: n }]); return n; }, []);
  const patch = useCallback((n: number, m: Partial<Msg>) => setMsgs((list) => list.map((x) => (x.id === n ? { ...x, ...m } : x))), []);

  // Ctrl/Cmd + J abre y cierra el chat desde cualquier pantalla; Esc lo cierra.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // El botón «Antes de gastar» del inicio abre el chat directo en este modo.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const m = (e as CustomEvent<{ mode?: Mode }>).detail?.mode;
      setOpen(true);
      if (m && m in MODES) { setMode(m); setMsgs((list) => (list.length ? list : [{ id: ++id.current, role: "bot", text: MODES[m].intro }])); }
    };
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen);
  }, []);
  useEffect(() => { if (open) setTimeout(() => field.current?.focus(), 50); }, [open, mode]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, open]);

  const pick = (m: Mode) => {
    setMode(m);
    if (MODES[m].needsAi && !state.aiEnabled) add({ role: "bot", text: "Para esto necesito GEMINI_API_KEY configurada." });
    else add({ role: "bot", text: MODES[m].intro });
  };

  const instant = (title: string, text: string) => { add({ role: "user", text: title }); add({ role: "bot", text }); };

  const cancelRecording = useCallback(() => {
    clearInterval(timer.current); setSeconds(null); setStream(null);
    const r = recorder.current;
    if (r && r.state !== "inactive") { discard.current = true; r.stop(); }
  }, []);
  useEffect(() => { if (!open) cancelRecording(); }, [open, cancelRecording]);
  useEffect(() => cancelRecording, [cancelRecording]);

  function attach(file?: File) {
    if (!file) return;
    setAttached((a) => { if (a) URL.revokeObjectURL(a.url); return { file, url: URL.createObjectURL(file) }; });
    setTimeout(() => field.current?.focus(), 0);
  }
  const detach = () => setAttached((a) => { if (a) URL.revokeObjectURL(a.url); return null; });

  async function toggleMic() {
    if (recorder.current?.state === "recording") { clearInterval(timer.current); setSeconds(null); setStream(null); recorder.current.stop(); return; }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(media);
      const chunks: Blob[] = [];
      discard.current = false;
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        media.getTracks().forEach((t) => t.stop());
        if (discard.current || !chunks.length) return;
        try { const wav = await toWav(new Blob(chunks, { type: rec.mimeType })); submitRef.current(undefined, wav); }
        catch { add({ role: "bot", text: "No pude procesar el audio. Intenta de nuevo o escríbelo." }); }
      };
      recorder.current = rec;
      rec.start();
      setStream(media);
      let n = 0;
      setSeconds(0);
      timer.current = setInterval(() => { setSeconds(++n); if (n >= MAX_VOICE && rec.state === "recording") { clearInterval(timer.current); setSeconds(null); setStream(null); rec.stop(); } }, 1000);
    } catch {
      add({ role: "bot", text: "No pude usar el micrófono. Da permiso en el navegador (requiere HTTPS o localhost)." });
    }
  }

  async function submit(raw = input, audio?: string) {
    const text = raw.trim();
    const rich = RICH.includes(mode);
    const image = rich ? attached : null;
    if ((!text && !audio && !image) || busy) return;
    if (!rich && !text) return;
    setInput("");
    const userId = add({ role: "user", text: audio ? (text ? `🎤 ${text}` : "🎤 Nota de voz…") : text || undefined, image: image?.url });
    if (image) setAttached(null); // la URL de la vista previa se queda en el mensaje
    if (mode === "llevo") return void add({ role: "bot", text: howMuch(state, text) });
    if (mode === "puedo") return void add({ role: "bot", text: canISpend(state, text) });

    setBusy(true);
    const pending = add({ role: "bot", pending: true });
    try {
      if (mode === "ordenes") {
        const r = await api<{ preview?: Preview; config?: ConfigPreview; message?: string }>("/api/ai/command", "POST", { text });
        patch(pending, r.preview ? { pending: false, plan: r.preview, planState: "open", text: r.message || undefined } : r.config ? { pending: false, config: r.config, text: r.message || undefined } : { pending: false, text: r.message });
      } else if (mode === "concepto") {
        const r = await api<{ suggestions: Suggestion[]; note?: string }>("/api/ai/concept", "POST", { text });
        patch(pending, r.suggestions.length
          ? { pending: false, suggestions: r.suggestions, text: r.note ?? (r.suggestions[0].isNew ? `No tienes algo parecido a «${text}». Te propongo crear uno:` : undefined) }
          : { pending: false, text: `No encontré un concepto parecido a «${text}». Regístralo con el nombre que prefieras.` });
      } else {
        const history = msgs.filter((m) => m.text && !m.pending).slice(-6).map((m) => ({ role: m.role, text: m.text! }));
        const pic = image ? await prepareReceipt(image.file) : undefined;
        const r = await api<{ answer: string; transcript?: string }>("/api/ai/assistant", "POST", {
          question: text, history, advisor: mode === "consejo", audio, image: pic,
        });
        if (r.transcript) patch(userId, { text: `🎤 ${r.transcript}` });
        patch(pending, { pending: false, text: r.answer });
      }
    } catch (e) {
      patch(pending, { pending: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  submitRef.current = submit; // el audio termina después: se envía con lo último escrito o adjuntado

  function use(s: Suggestion) {
    sendPrefill({ concept: s.concept, categoryId: s.categoryId, type: "egreso" });
    if (path !== "/registrar") router.push("/registrar");
    toast.success(`Listo para registrar «${s.concept}»`);
    setOpen(false);
  }

  async function undo(before: BeforeRow[]) {
    try {
      await api("/api/transactions/restore", "POST", { rows: before });
      await refresh();
      toast.success("Cambios deshechos");
    } catch (e) { toast.error((e as Error).message); }
  }

  async function apply(msg: Msg) {
    const p = msg.plan;
    if (!p || msg.planState !== "open") return;
    patch(msg.id, { planState: "working" });
    try {
      const r = await api<{ updated: number; removed: number; before: BeforeRow[] }>("/api/transactions/bulk", "POST", { updates: p.updates, remove: p.remove, newCategory: p.newCategory });
      patch(msg.id, { planState: "done" });
      await refresh();
      const n = r.updated + r.removed;
      toast.success(`${r.removed ? "Eliminados" : "Modificados"} ${n} ${n === 1 ? "movimiento" : "movimientos"}`, { duration: 15000, action: { label: "Deshacer", onClick: () => undo(r.before) } });
    } catch (e) {
      patch(msg.id, { planState: "open" });
      toast.error((e as Error).message);
    }
  }

  const Active = MODES[mode];
  return (
    <>
      {open && (
        <section role="dialog" aria-label="Asistente rápido"
          className="fixed bottom-20 right-4 z-50 flex h-[min(600px,calc(100svh-6.5rem))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-2xl animate-in fade-in slide-in-from-bottom-3 sm:w-[400px]">
          <header className="flex items-center justify-between gap-2 border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Sparkles className="size-4" /></div>
              <div className="leading-tight"><div className="text-sm font-semibold">Asistente rápido</div><div className="text-xs text-muted-foreground">Ctrl + J para abrir o cerrar</div></div>
            </div>
            <div className="flex items-center gap-1">
              {msgs.length > 0 && <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground" onClick={() => setMsgs([])}>Limpiar</Button>}
              <Button variant="ghost" size="icon" className="size-8" onClick={() => setOpen(false)} aria-label="Cerrar asistente"><X /></Button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {!msgs.length && (
              <div className="grid gap-3">
                <p className="text-sm text-muted-foreground">Atajos para resolver dudas mientras registras:</p>
                <button type="button" onClick={() => pick("concepto")} className="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent">
                  <Tags className="mt-0.5 size-4 shrink-0 text-primary" /><span className="text-sm"><b className="font-medium">¿Qué concepto uso?</b><br /><span className="text-muted-foreground">“pan francés” → Pan, “salchichas” → Hot dog. Usa los conceptos que ya tienes.</span></span>
                </button>
                <button type="button" onClick={() => pick("consejo")} className="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent">
                  <HeartHandshake className="mt-0.5 size-4 shrink-0 text-primary" /><span className="text-sm"><b className="font-medium">Aconséjame</b><br /><span className="text-muted-foreground">Cuéntame, háblame o muéstrame una foto de lo que quieres comprar y te digo si te conviene.</span></span>
                </button>
                <button type="button" onClick={() => pick("puedo")} className="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /><span className="text-sm"><b className="font-medium">¿Puedo gastar…?</b><br /><span className="text-muted-foreground">Antes de comprar: cómo afecta ese gasto a tu tope de hoy y del mes.</span></span>
                </button>
                <button type="button" onClick={() => pick("llevo")} className="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent">
                  <Search className="mt-0.5 size-4 shrink-0 text-primary" /><span className="text-sm"><b className="font-medium">¿Cuánto llevo en…?</b><br /><span className="text-muted-foreground">Total del mes de un concepto o categoría, al instante.</span></span>
                </button>
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => instant("Resumen del mes", summary(state))} className="flex items-center gap-2 rounded-xl border p-3 text-left text-sm font-medium transition-colors hover:bg-accent"><Gauge className="size-4 text-primary" /> Resumen del mes</button>
                  <button type="button" onClick={() => instant("Presupuestos y topes", budgets(state))} className="flex items-center gap-2 rounded-xl border p-3 text-left text-sm font-medium transition-colors hover:bg-accent"><Gauge className="size-4 text-primary" /> Presupuestos y topes</button>
                </div>
                <button type="button" onClick={() => pick("ordenes")} className="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent">
                  <Wand2 className="mt-0.5 size-4 shrink-0 text-primary" /><span className="text-sm"><b className="font-medium">Modificar y configurar</b><br /><span className="text-muted-foreground">Cambiar movimientos, crear topes, reglas o etiquetas con una orden (también por voz). Confirmas antes de guardar.</span></span>
                </button>
                <button type="button" onClick={() => pick("libre")} className="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" /><span className="text-sm"><b className="font-medium">Pregunta libre</b><br /><span className="text-muted-foreground">Cualquier duda sobre tus finanzas.</span></span>
                </button>
              </div>
            )}

            {msgs.map((m) => (
              <div key={m.id} className={cn("flex", m.role === "user" && "justify-end")}>
                <div className={cn("grid max-w-[92%] gap-2 text-sm", m.role === "user" ? "rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground" : "w-full")}>
                  {m.pending && <div className="flex w-fit items-center gap-2 rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-muted-foreground" role="status"><Loader2 className="size-3.5 animate-spin" /> Pensando…</div>}
                  {m.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={m.image} alt="Imagen adjunta" className="max-h-40 w-auto rounded-lg object-cover" />}
                  {m.text && <p className={cn("whitespace-pre-wrap", m.role === "bot" && "w-fit max-w-full rounded-2xl rounded-bl-sm bg-muted px-3 py-2")}>{m.text}</p>}
                  {m.config && <ConfigCard preview={m.config} />}
                  {m.plan && <PlanCard m={m} onApply={() => apply(m)} onCancel={() => patch(m.id, { planState: "cancelled" })} />}
                  {m.suggestions?.map((s, i) => <SuggestionCard key={s.concept} s={s} best={i === 0} onUse={() => use(s)} />)}
                </div>
              </div>
            ))}
            <div ref={end} />
          </div>

          <footer className="grid gap-2 border-t p-3">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {(Object.keys(MODES) as Mode[]).map((m) => {
                const Icon = MODES[m].icon;
                return (
                  <Button key={m} type="button" size="sm" variant={mode === m ? "secondary" : "outline"} className={cn("h-7 shrink-0 gap-1 rounded-full px-2.5 text-xs", mode === m && "ring-1 ring-primary/40")} disabled={seconds !== null} onClick={() => pick(m)}>
                    <Icon className="size-3" /> {MODES[m].label}
                  </Button>
                );
              })}
            </div>
            {RICH.includes(mode) && attached && (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-1.5 text-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={attached.url} alt="" className="size-10 rounded object-cover" />
                <span className="min-w-0 flex-1 truncate">{attached.file.name}</span>
                <Button type="button" variant="ghost" size="icon" className="size-7" onClick={detach} aria-label="Quitar imagen"><X /></Button>
              </div>
            )}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
              {RICH.includes(mode) && state.aiEnabled && (
                <>
                  <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ""; }} />
                  <Button type="button" variant="outline" size="icon" disabled={busy || seconds !== null} onClick={() => fileInput.current?.click()} aria-label="Adjuntar imagen"><Paperclip /></Button>
                </>
              )}
              {seconds !== null
                ? (
                  <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border bg-muted/40 px-3 text-bad" role="status" aria-label="Grabando">
                    <span className="size-2 shrink-0 animate-pulse rounded-full bg-bad" aria-hidden />
                    <Waveform stream={stream} className="h-6 min-w-0 flex-1" />
                    <span className="shrink-0 text-xs tabular-nums text-foreground">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
                  </div>
                )
                : <Input ref={field} value={input} maxLength={600} onChange={(e) => setInput(e.target.value)} placeholder={Active.placeholder} aria-label="Mensaje al asistente" disabled={busy} />}
              {mode === "ordenes" && seconds === null && <DictateButton onText={(t) => setInput((x) => `${x ? `${x} ` : ""}${t}`.slice(0, 600))} disabled={busy} />}
              {seconds !== null && (
                <Button type="button" size="icon" variant="outline" onClick={cancelRecording} aria-label="Cancelar grabación" title="Cancelar (no se envía)"><X /></Button>
              )}
              {RICH.includes(mode) && state.aiEnabled && (
                <Button type="button" size="icon" variant={seconds !== null ? "destructive" : "outline"} disabled={busy} onClick={toggleMic} className={cn(seconds !== null && "animate-pulse")}
                  aria-label={seconds !== null ? "Detener y enviar nota de voz" : "Hablar"}>{seconds !== null ? <Square className="fill-current" /> : <Mic />}</Button>
              )}
              <Button size="icon" disabled={busy || seconds !== null || (!input.trim() && !(RICH.includes(mode) && attached))} aria-label="Enviar"><Send /></Button>
            </form>
          </footer>
        </section>
      )}

      <Button size="icon" onClick={() => setOpen((o) => !o)} aria-label={open ? "Cerrar asistente" : "Abrir asistente"} aria-expanded={open}
        className="fixed bottom-4 right-4 z-50 size-14 rounded-full shadow-lg transition-transform hover:scale-105 [&_svg]:size-6">
        {open ? <X /> : <MessageCircle />}
      </Button>
    </>
  );
}
