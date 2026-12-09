import { cookies } from "next/headers";
import { COOKIE, validSession } from "@/lib/auth";
import { categories, transactions } from "@/lib/data";
import { dayLabel, MONTHS } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await validSession((await cookies()).get(COOKIE)?.value))) return new Response("Sesión expirada", { status: 401 });
  const [cats, txs] = await Promise.all([categories(), transactions()]);
  const names = new Map(cats.map((c) => [c.id, c.name]));
  // Evita que Excel interprete texto como fórmula
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const lines = ["Fecha,Mes,Tipo,Categoria,Concepto,Monto,Nota,Etiqueta"];
  for (const t of [...txs].reverse())
    lines.push([dayLabel(t.date), MONTHS[Number(t.date.slice(5, 7)) - 1], t.type === "ingreso" ? "Ingreso" : "Egreso",
      cell(names.get(t.categoryId) ?? ""), cell(t.concept), (t.amount / 100).toFixed(2), cell(t.note), t.tag].join(","));
  return new Response("﻿" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="movimientos.csv"' },
  });
}
