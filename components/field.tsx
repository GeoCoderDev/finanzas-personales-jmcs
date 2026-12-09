import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Etiqueta + control. La etiqueta envuelve al control para que al tocarla se enfoque. */
export function Field({ label, children, className, hint }: { label: string; children: React.ReactNode; className?: string; hint?: string }) {
  return (
    <Label className={cn("grid min-w-0 items-start gap-1.5 font-normal", className)}>
      <span className="text-sm text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </Label>
  );
}
