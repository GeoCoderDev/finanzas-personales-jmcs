"use client";
import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { similarity, type KnownConcept } from "@/lib/concepts";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/**
 * Campo editable con la lista de tus conceptos. Al abrirlo muestra primero los más parecidos a lo que ya hay
 * escrito (aunque venga relleno por la IA) y luego todos los demás; al escribir, filtra.
 */
export function ConceptCombobox({ value, onChange, onPick, known, placeholder, required, onCommit }: {
  onCommit?: () => void;
  value: string; onChange: (v: string) => void; onPick: (k: KnownConcept) => void; known: KnownConcept[]; placeholder?: string; required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false); // ¿ya tecleó algo desde que lo abrió?
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const { similar, others, canCreate } = useMemo(() => {
    const q = plain(value);
    const scored = known.map((k) => ({ k, s: similarity(value, k.concept), has: !!q && plain(k.concept).includes(q) }));
    const byRelevance = (a: (typeof scored)[number], b: (typeof scored)[number]) => b.s - a.s || b.k.count - a.k.count;
    const exact = known.some((k) => plain(k.concept) === q);
    if (!dirty || !q) {
      const similar = scored.filter((r) => r.s > 0).sort(byRelevance).slice(0, 5).map((r) => r.k);
      const rest = scored.filter((r) => !similar.includes(r.k)).sort((a, b) => b.k.count - a.k.count).map((r) => r.k);
      return { similar, others: rest, canCreate: false };
    }
    const hits = scored.filter((r) => r.s > 0 || r.has).sort((a, b) => Number(b.has) - Number(a.has) || byRelevance(a, b)).map((r) => r.k);
    return { similar: [] as KnownConcept[], others: hits, canCreate: !exact };
  }, [value, known, dirty]);

  const options = [...similar, ...others];
  // "Usar lo que escribí" va primero: así Enter conserva tu texto y nunca lo cambia por algo más específico.
  const offset = canCreate ? 1 : 0;
  const total = options.length + offset;

  const close = () => { setOpen(false); setDirty(false); setActive(0); };
  const choose = (i: number) => {
    if (canCreate && i === 0) onChange(value.trim()); else onPick(options[i - offset]);
    close();
  };

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      setActive((a) => (total ? (a + (e.key === "ArrowDown" ? 1 : -1) + total) % total : 0));
    } else if (e.key === "Enter" && open && total && (dirty || active > 0)) {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape" && open) close();
  }

  const row = (k: KnownConcept, i: number) => (
    <li key={k.concept} id={`${listId}-${i}`} role="option" aria-selected={plain(k.concept) === plain(value)}
      onMouseDown={(e) => { e.preventDefault(); choose(i); }} onMouseEnter={() => setActive(i)}
      className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-sm", i === active && "bg-accent text-accent-foreground")}>
      <span className="flex min-w-0 items-center gap-2">
        <Check className={cn("size-3.5 shrink-0", plain(k.concept) === plain(value) ? "opacity-100" : "opacity-0")} />
        <span className="truncate">{k.concept}</span>
      </span>
      <span className="shrink-0 text-xs text-muted-foreground tabular">{k.count}× · {money(k.lastAmount)}</span>
    </li>
  );

  return (
    <div className="relative">
      <Input ref={input} role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className="pr-9" value={value} maxLength={120} placeholder={placeholder} required={required} autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setDirty(true); setActive(0); setOpen(true); }}
        onKeyDown={onKeyDown} onBlur={() => { close(); onCommit?.(); }} />
      <button type="button" tabIndex={-1} aria-label="Ver conceptos" className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
        onMouseDown={(e) => { e.preventDefault(); input.current?.focus(); setOpen((o) => !o); }}><ChevronsUpDown className="size-4" /></button>
      {open && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95">
          {canCreate && (
            <li role="option" aria-selected={false} id={`${listId}-0`} onMouseDown={(e) => { e.preventDefault(); choose(0); }} onMouseEnter={() => setActive(0)}
              className={cn("flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm", active === 0 && "bg-accent text-accent-foreground")}>
              <Plus className="size-3.5" /> Usar «{value.trim()}» como concepto nuevo
            </li>
          )}
          {similar.length > 0 && <li role="presentation" className="px-2 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">Parecidos</li>}
          {similar.map((k, i) => row(k, i + offset))}
          {similar.length > 0 && others.length > 0 && <li role="presentation" className="px-2 pb-1 pt-2 text-xs font-medium text-muted-foreground">Todos tus conceptos</li>}
          {others.map((k, i) => row(k, offset + similar.length + i))}
          {!options.length && !canCreate && <li role="presentation" className="px-2 py-3 text-center text-sm text-muted-foreground">Aún no tienes conceptos.</li>}
        </ul>
      )}
    </div>
  );
}
