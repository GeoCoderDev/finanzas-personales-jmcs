"use client";
import { useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, useStore } from "@/components/store";
import { ConfigCard } from "@/components/config-card";
import { DictateButton } from "@/components/dictate";
import type { ConfigPreview } from "@/lib/config";

/** Escribe o dicta una orden ("tope de 150 en Comida", "lo de pichanga siempre va en Deportes") y revisa antes de aplicar. */
export function AiOrder({ placeholder, examples }: { placeholder: string; examples: string[] }) {
  const { state } = useStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ config?: ConfigPreview; message?: string; key: number } | null>(null);
  if (!state.aiEnabled) return null;

  async function send() {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setResult(null);
    try {
      const r = await api<{ config?: ConfigPreview; preview?: unknown; message?: string }>("/api/ai/command", "POST", { text: t });
      if (r.preview) setResult({ message: "Eso cambia movimientos ya registrados: pídeselo al chat flotante (Ctrl + J → Modificar).", key: Date.now() });
      else { setResult({ config: r.config, message: r.config ? undefined : r.message, key: Date.now() }); if (r.config) setText(""); }
    } catch (e) { setResult({ message: (e as Error).message, key: Date.now() }); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid gap-2 rounded-xl border bg-muted/30 p-3">
      <div className="flex items-center gap-2 text-sm font-medium"><Sparkles className="size-4 text-primary" /> Pídeselo a la IA</div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Input value={text} maxLength={600} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label="Orden para la IA" disabled={busy} />
        <DictateButton onText={(t) => setText((x) => `${x ? `${x} ` : ""}${t}`.slice(0, 600))} disabled={busy} />
        <Button size="icon" disabled={busy || !text.trim()} aria-label="Enviar orden">{busy ? <Loader2 className="animate-spin" /> : <Send />}</Button>
      </form>
      {!result && <p className="text-xs text-muted-foreground">Ej. {examples.map((e) => `“${e}”`).join(" · ")}</p>}
      {result?.message && <p className="text-sm text-muted-foreground" role="status">{result.message}</p>}
      {result?.config && <ConfigCard key={result.key} preview={result.config} />}
    </div>
  );
}
