"use client";
import { useState } from "react";
import { Check, Loader2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, useStore } from "@/components/store";
import type { ConfigPreview, ConfigState } from "@/lib/config";
import { cn } from "@/lib/utils";

/** Vista previa de lo que pidió una orden (topes, reglas, etiquetas). Nada se guarda hasta pulsar «Aplicar». */
export function ConfigCard({ preview, className, onDone }: { preview: ConfigPreview; className?: string; onDone?: () => void }) {
  const { refresh } = useStore();
  const [state, setState] = useState<"open" | "working" | "done" | "cancelled">("open");

  async function apply() {
    setState("working");
    try {
      const r = await api<{ before: ConfigState }>("/api/config", "POST", { items: preview.items });
      setState("done");
      await refresh();
      onDone?.();
      toast.success("Configuración guardada", {
        duration: 15000,
        action: { label: "Deshacer", onClick: async () => { try { await api("/api/config", "PUT", { before: r.before }); await refresh(); toast.success("Cambios deshechos"); } catch (e) { toast.error((e as Error).message); } } },
      });
    } catch (e) {
      setState("open");
      toast.error((e as Error).message);
    }
  }

  return (
    <div className={cn("grid gap-2 rounded-xl border bg-card p-3 text-sm text-card-foreground", className)}>
      <div className="flex items-center gap-2 font-medium"><Settings2 className="size-4 text-primary" /> Esto es lo que voy a configurar</div>
      <ul className="grid gap-1 text-xs">{preview.describe.map((d) => <li key={d} className="font-medium text-primary">• {d}</li>)}</ul>
      {preview.notes.map((n) => <p key={n} className="text-xs text-muted-foreground">{n}</p>)}
      {state === "done" ? <p className="flex items-center gap-1.5 text-xs font-medium text-primary"><Check className="size-3.5" /> Hecho. Puedes deshacerlo desde el aviso.</p>
        : state === "cancelled" ? <p className="text-xs text-muted-foreground">Cancelado, no se guardó nada.</p>
        : (
          <div className="flex gap-2">
            <Button size="sm" className="h-8 flex-1" disabled={state === "working"} onClick={apply}>{state === "working" ? <Loader2 className="animate-spin" /> : <Check />} Aplicar</Button>
            <Button size="sm" variant="outline" className="h-8" disabled={state === "working"} onClick={() => setState("cancelled")}>Cancelar</Button>
          </div>
        )}
    </div>
  );
}
