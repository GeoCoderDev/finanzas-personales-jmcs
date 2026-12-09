"use client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface Option<T extends string | number> { value: T; label: string; disabled?: boolean }

/** Selector de shadcn que acepta valores string o number. */
export function Pick<T extends string | number>({ value, onChange, options, placeholder, label, className }: {
  value: T; onChange: (v: T) => void; options: Option<T>[]; placeholder?: string; label: string; className?: string;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <Select value={current ? String(value) : ""} onValueChange={(v) => onChange((typeof value === "number" ? Number(v) : v) as T)}>
      <SelectTrigger aria-label={label} className={cn("w-full min-w-0", className)}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {options.map((o) => <SelectItem key={String(o.value)} value={String(o.value)} disabled={o.disabled}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
