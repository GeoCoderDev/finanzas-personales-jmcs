"use client";
import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Pick } from "@/components/pick";
import { api, useStore } from "@/components/store";
import { money } from "@/lib/format";
import { allTags, normalizeTag, TAG_PALETTE, tagColor, tagLabel, validTag } from "@/lib/tags";
import { TAGS } from "@/lib/types";

const BASE = TAGS as readonly string[];

/** Crear, renombrar (o unir), recolorear y eliminar etiquetas. Las base solo cambian de color. */
export function TagsManager() {
  const { state, run } = useStore();
  const tags = allTags(state.settings, state.transactions);
  const [newTag, setNewTag] = useState("");
  const [editing, setEditing] = useState<{ tag: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState<{ tag: string; moveTo: string } | null>(null);
  const stats = (t: string) => {
    const rows = state.transactions.filter((x) => x.tag === t);
    return { count: rows.length, total: rows.filter((x) => x.type === "egreso").reduce((s, x) => s + x.amount, 0) };
  };
  const rename = async () => {
    if (!editing) return;
    const to = normalizeTag(editing.text);
    if (!validTag(to) || to === editing.tag) return setEditing(null);
    const merging = tags.includes(to);
    if (await run(() => api("/api/tags", "PUT", { tag: editing.tag, rename: to }), merging ? `Unida con «${to}»` : "Etiqueta renombrada")) setEditing(null);
  };

  return (
    <div className="grid gap-4">
      <ul className="grid divide-y rounded-lg border text-sm">
        {tags.map((t) => {
          const s = stats(t), base = BASE.includes(t), color = tagColor(state.settings, t);
          return (
            <li key={t} className="flex items-center gap-2 px-3 py-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label={`Color de ${t}`} className="size-5 shrink-0 rounded-full border border-black/10 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring" style={{ background: color }} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="grid grid-cols-4 gap-1 p-2">
                  {TAG_PALETTE.map((c, i) => (
                    <DropdownMenuItem key={c} aria-label={`Color ${i + 1}`} className="size-7 justify-center rounded-full p-0" style={{ background: c }}
                      onSelect={() => run(() => api("/api/tags", "PUT", { tag: t, color: i }))}>{c === color && <Check className="size-3.5 text-white" />}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {editing?.tag === t ? (
                <>
                  <Input autoFocus value={editing.text} maxLength={24} className="h-8" aria-label="Nuevo nombre de la etiqueta" onChange={(e) => setEditing({ tag: t, text: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); rename(); } else if (e.key === "Escape") setEditing(null); }} />
                  <Button type="button" size="icon" className="size-8" onClick={rename} aria-label="Guardar nombre"><Check /></Button>
                  <Button type="button" size="icon" variant="outline" className="size-8" onClick={() => setEditing(null)} aria-label="Cancelar"><X /></Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate font-medium">{tagLabel(t)}{base && <span className="ml-2 text-xs font-normal text-muted-foreground">base</span>}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular">{s.count} · {money(s.total)}</span>
                  {!base && (
                    <>
                      <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Renombrar ${t}`} onClick={() => setEditing({ tag: t, text: t })}><Pencil /></Button>
                      <Button type="button" size="icon" variant="ghost" className="size-8 text-bad" aria-label={`Eliminar ${t}`} onClick={() => setDeleting({ tag: t, moveTo: "planificado" })}><Trash2 /></Button>
                    </>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const n = normalizeTag(newTag); if (validTag(n) && await run(() => api("/api/settings", "PUT", { tags: [...new Set([...(state.settings.tags ?? []), n])] }), "Etiqueta creada")) setNewTag(""); }}>
        <Input value={newTag} maxLength={24} onChange={(e) => setNewTag(e.target.value)} placeholder="Nueva etiqueta" aria-label="Nueva etiqueta" />
        <Button disabled={!validTag(normalizeTag(newTag))}><Plus /> Agregar</Button>
      </form>
      <p className="text-xs text-muted-foreground">Si renombras una etiqueta a una que ya existe, se unen. En «Elegir gráficos» del inicio puedes activar los gráficos por etiqueta.</p>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          {deleting && (() => {
            const n = stats(deleting.tag).count;
            return (
              <>
                <DialogHeader><DialogTitle>Eliminar «{tagLabel(deleting.tag)}»</DialogTitle>
                  <DialogDescription>{n ? `${n} ${n === 1 ? "movimiento usa" : "movimientos usan"} esta etiqueta. Elige a cuál pasarán.` : "No hay movimientos con esta etiqueta."}</DialogDescription></DialogHeader>
                {n > 0 && <Pick<string> label="Pasar a" value={deleting.moveTo} onChange={(moveTo) => setDeleting({ ...deleting, moveTo })} options={tags.filter((t) => t !== deleting.tag).map((t) => ({ value: t, label: tagLabel(t) }))} />}
                <DialogFooter>
                  <Button variant="outline" onClick={() => setDeleting(null)}>Cancelar</Button>
                  <Button variant="destructive" onClick={async () => { if (await run(() => api("/api/tags", "DELETE", { tag: deleting.tag, moveTo: deleting.moveTo }), "Etiqueta eliminada")) setDeleting(null); }}>Eliminar</Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
