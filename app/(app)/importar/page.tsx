"use client";
import { useState } from "react";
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

  return (
    <div className="stack">
      <h1>Importar tu Excel</h1>
      <div className="card stack">
        <p style={{ margin: 0 }}>Sube tu archivo .xlsx tal como lo usas. Se leen las columnas <b>Fecha, Tipo, Categoria, Concepto, Monto</b> (y <b>Nota</b> si existe). Puedes volver a subirlo: las filas repetidas se omiten.</p>
        <input type="file" accept=".xlsx" aria-label="Archivo Excel" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) read(f); }} />
        {message && <p role="status">{message}</p>}
      </div>
      {preview && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Hoja “{preview.sheet}”: {preview.rows.length} movimientos</h2>
          {preview.ignored.length > 0 && <p className="muted small" style={{ margin: 0 }}>Se ignoran {preview.ignored.length} filas de arrastre de saldo ({[...new Set(preview.ignored.map((r) => r.concept.replace(/ de .*/, "")))].join(", ")}…): la app acumula sola.</p>}
          {before > 0 && <label className="row"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />Reemplazar los {before} movimientos importados antes (no toca lo que registraste a mano, por voz o con boletas)</label>}
          {preview.errors.length > 0 && <details><summary className="warn">{preview.errors.length} fila(s) no se importarán</summary><ul>{preview.errors.slice(0, 50).map((e) => <li key={e}>{e}</li>)}</ul></details>}
          <div className="scroll"><table>
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Concepto</th><th className="num">Monto</th></tr></thead>
            <tbody>{preview.rows.slice(-10).map((r, i) => <tr key={i}><td>{dayLabel(r.date)}</td><td>{r.type}</td><td>{r.category}</td><td>{r.concept}</td><td className="num">{money(r.amount)}</td></tr>)}</tbody>
          </table></div>
          <p className="muted small">Vista de las últimas 10 filas.</p>
          <button className="primary" onClick={save} disabled={busy}>{busy ? "Importando…" : `Importar ${preview.rows.length}`}</button>
        </div>
      )}
    </div>
  );
}
