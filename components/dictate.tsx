"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toWav } from "@/components/media";
import { api, useStore } from "@/components/store";
import { Waveform } from "@/components/waveform";
import { cn } from "@/lib/utils";

const MAX_SECONDS = 30;

/** Micrófono para dictar en un campo de texto: graba, transcribe con IA y entrega el texto a onText. */
export function DictateButton({ onText, disabled, className }: { onText: (text: string) => void; disabled?: boolean; className?: string }) {
  const { state, toast } = useStore();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const discard = useRef(false);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const stop = useCallback((drop: boolean) => {
    clearInterval(timer.current); setSeconds(null); setStream(null);
    const r = recorder.current;
    if (r && r.state !== "inactive") { discard.current = drop; r.stop(); }
  }, []);
  useEffect(() => () => stop(true), [stop]);

  async function toggle() {
    if (recorder.current?.state === "recording") return stop(false);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(media);
      const chunks: Blob[] = [];
      discard.current = false;
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        media.getTracks().forEach((t) => t.stop());
        if (discard.current || !chunks.length) return;
        setBusy(true);
        try {
          const audio = await toWav(new Blob(chunks, { type: rec.mimeType }));
          const r = await api<{ text: string }>("/api/ai/transcribe", "POST", { audio });
          if (r.text) onTextRef.current(r.text); else toast({ text: "No entendí el audio, intenta de nuevo" });
        } catch (e) { toast({ text: (e as Error).message || "No pude transcribir el audio" }); }
        finally { setBusy(false); }
      };
      recorder.current = rec;
      rec.start();
      setStream(media);
      let n = 0;
      setSeconds(0);
      timer.current = setInterval(() => { setSeconds(++n); if (n >= MAX_SECONDS) stop(false); }, 1000);
    } catch {
      toast({ text: "No pude usar el micrófono. Da permiso en el navegador (requiere HTTPS o localhost)." });
    }
  }

  if (!state.aiEnabled) return null;
  const recording = seconds !== null;
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {recording && <Waveform stream={stream} className="h-6 w-16 text-bad" />}
      {recording && (
        <Button type="button" size="icon" variant="outline" onClick={() => stop(true)} aria-label="Cancelar dictado" title="Cancelar (se descarta)"><X /></Button>
      )}
      <Button type="button" size="icon" variant={recording ? "destructive" : "outline"} disabled={disabled || busy} onClick={toggle}
        className={cn("shrink-0", recording && "animate-pulse")} aria-label={recording ? "Detener dictado" : "Dictar con el micrófono"} title={recording ? `Grabando… ${seconds}s` : "Dictar"}>
        {busy ? <Loader2 className="animate-spin" /> : recording ? <Square className="fill-current" /> : <Mic />}
      </Button>
    </div>
  );
}
