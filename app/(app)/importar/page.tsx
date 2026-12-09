"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/page";
import readXlsxFile from "read-excel-file/browser";
import { api, useStore } from "@/components/store";
import { dayLabel, money } from "@/lib/format";
import { parseRows, type ImportRow } from "@/lib/import";

export default function Importar() {
  const { state, run } = useStore();
  const before = state.transactions.filter((t) => t.source === "excel").length;
  const [replace, setReplace] = useState(before > 0);
  const [preview, setPreview] = useState<{ sheet: string; rows: ImportRow[]; errors: string[]; ignored: ImportRow[] } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function read(file: File) {
    setPreview(null); setMessage("Leyendo…");
    try {
      const sheets = await readXlsxFile(file);
      // Usa la hoja con más filas que tenga las columnas Fecha, Concepto y Monto
      const found = sheets.map((s) => ({ sheet: s.sheet, ...parseRows(s.data as unknown[][]) }))
        .filter((s) => s.rows?.length).sort((a, b) => b.rows!.length - a.rows!.length)[0];
      if (!found) { setMessage("No encontré una hoja con las columnas Fecha, Tipo, Categoria, Concepto y Monto."); return; }
      setPreview({ sheet: found.sheet, rows: found.rows!, errors: found.errors!, ignored: found.ignored! });
      setMessage("");
    } catch {
      setMessage("No pude leer el archivo. Debe ser un .xlsx.");
    }
  }

  async function save() {
    setBusy(true);
    let result = { inserted: 0, skipped: 0, removed: 0 };
    if (await run(async () => { result = await api("/api/import", "POST", { rows: preview!.rows, replace }); })) {
      setMessage(`✅ ${result.inserted} movimientos importados${result.removed ? ` (reemplazando ${result.removed} anteriores)` : ""}${result.skipped ? `, ${result.skipped} ya existían y se omitieron` : ""}.`);
      setPreview(null);
    }
    setBusy(false);
  }

  const ok = message.startsWith("✅");
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader title="Importar tu Excel" description="Trae todo tu historial desde una hoja de cálculo" />
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"><FileSpreadsheet className="size-5" /></div>
            <p className="text-sm text-muted-foreground">Sube tu archivo .xlsx tal como lo usas. Se leen las columnas <b className="text-foreground">Fecha, Tipo, Categoria, Concepto, Monto</b> (y <b className="text-foreground">Nota</b> si existe). Puedes volver a subirlo: las filas repetidas se omiten.</p>
          </div>
          <Input type="file" accept=".xlsx" aria-label="Archivo Excel" className="cursor-pointer" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) read(f); }} />
          {message && (
            <Alert role="status" className={ok ? "border-good/40" : undefined}>
              {ok ? <CheckCircle2 className="text-good" /> : message === "Leyendo…" ? <Loader2 className="animate-spin" /> : <AlertTriangle className="text-warn" />}
              <AlertDescription className="text-foreground">{message.replace("✅ ", "")}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
      {preview && (
        <Card>
          <CardHeader><CardTitle className="text-base">Hoja “{preview.sheet}”: {preview.rows.length} movimientos</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {preview.ignored.length > 0 && <p className="text-sm text-muted-foreground">Se ignoran {preview.ignored.length} filas de arrastre de saldo ({[...new Set(preview.ignored.map((r) => r.concept.replace(/ de .*/, "")))].join(", ")}…): la app acumula sola.</p>}
            {before > 0 && (
              <Label className="items-start gap-3 font-normal leading-snug">
                <Checkbox checked={replace} onCheckedChange={(v) => setReplace(v === true)} className="mt-0.5" />
                Reemplazar los {before} movimientos importados antes (no toca lo que registraste a mano, por voz o con boletas)
              </Label>
            )}
            {preview.errors.length > 0 && (
              <details className="text-sm"><summary className="cursor-pointer text-warn">{preview.errors.length} fila(s) no se importarán</summary>
                <ul className="mt-2 list-disc pl-5 text-muted-foreground">{preview.errors.slice(0, 50).map((e) => <li key={e}>{e}</li>)}</ul></details>
            )}
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Fecha</TableHead><TableHead>Tipo</TableHead><TableHead>Categoría</TableHead><TableHead>Concepto</TableHead><TableHead className="text-right">Monto</TableHead></TableRow></TableHeader>
                <TableBody>{preview.rows.slice(-10).map((r, i) => <TableRow key={i}><TableCell className="tabular">{dayLabel(r.date)}</TableCell><TableCell>{r.type}</TableCell><TableCell>{r.category}</TableCell><TableCell>{r.concept}</TableCell><TableCell className="text-right tabular">{money(r.amount)}</TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground">Vista de las últimas 10 filas.</p>
            <Button onClick={save} disabled={busy} className="w-fit">{busy && <Loader2 className="animate-spin" />}{busy ? "Importando…" : `Importar ${preview.rows.length}`}</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
