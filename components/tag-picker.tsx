"use client";
import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pick } from "@/components/pick";
import { api, useStore } from "@/components/store";
import { allTags, normalizeTag, tagLabel, validTag } from "@/lib/tags";

const NEW = "__nueva__";

/** Selector de etiqueta con opción «＋ Nueva etiqueta…» (igual que los conceptos). */
export function TagPicker({ value, onChange }: { value: string; onChange: (tag: string) => void }) {
  const { state, run } = useStore();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const tags = allTags(state.settings, []);
  if (value && !tags.includes(value)) tags.push(value);
  const name = normalizeTag(text);
  const exists = tags.includes(name);
  const ok = validTag(name);

  async function add() {
    if (!ok) return;
    if (!exists && !(await run(() => api("/api/settings", "PUT", { tags: [...(state.settings.tags ?? []), name] }), `Etiqueta «${name}» creada`))) return;
    onChange(name); setAdding(false); setText("");
  }

  if (adding) {
    return (
      <div className="flex gap-1.5">
        <Input autoFocus value={text} maxLength={24} placeholder="Nueva etiqueta" aria-label="Nombre de la etiqueta" onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } else if (e.key === "Escape") { e.stopPropagation(); setAdding(false); } }} />
        <Button type="button" size="icon" disabled={!ok} onClick={add} aria-label="Guardar etiqueta"><Check /></Button>
        <Button type="button" size="icon" variant="outline" onClick={() => setAdding(false)} aria-label="Cancelar"><X /></Button>
      </div>
    );
  }
  return (
    <Pick<string> label="Etiqueta" value={value} onChange={(v) => (v === NEW ? (setText(""), setAdding(true)) : onChange(v))}
      options={[...tags.map((t) => ({ value: t, label: tagLabel(t) })), { value: NEW, label: "＋ Nueva etiqueta…" }]} />
  );
}
