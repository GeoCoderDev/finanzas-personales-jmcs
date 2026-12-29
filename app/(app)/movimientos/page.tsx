"use client";
import { useMemo, useState } from "react";
import { Download, Pencil, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Confirm } from "@/components/confirm";
import { EntryFields, toPayload, valid, type Form } from "@/components/entry";
import { Empty, PageHeader } from "@/components/page";
import { Pick } from "@/components/pick";
import { api, useStore } from "@/components/store";
import { dayLabel, money, monthLabel } from "@/lib/format";
import { allTags, tagColor, tagLabel } from "@/lib/tags";
import type { Tx } from "@/lib/types";
import { cn } from "@/lib/utils";

const ALL = "all";

export default function Movimientos() {
  const { state, run } = useStore();
  const [month, setMonth] = useState(state.today.slice(0, 7));
  const [category, setCategory] = useState(0);
  const [tag, setTag] = useState(ALL);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(100);
  const [editing, setEditing] = useState<{ id: number; form: Form } | null>(null);
  const names = new Map(state.categories.map((c) => [c.id, c.name]));
  const months = useMemo(() => [...new Set([state.today.slice(0, 7), ...state.transactions.map((t) => t.date.slice(0, 7))])].sort().reverse(), [state]);

  const rows = state.transactions.filter((t) =>
    (month === ALL || t.date.startsWith(month)) && (!category || t.categoryId === category) && (tag === ALL || t.tag === tag) &&
    (!search || `${t.concept} ${t.note}`.toLowerCase().includes(search.toLowerCase())));
  const total = (type: string) => rows.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);

  const edit = (t: Tx) => setEditing({ id: t.id, form: { date: t.date, type: t.type, categoryId: t.categoryId, concept: t.concept, amount: (t.amount / 100).toFixed(2), note: t.note, tag: t.tag } });
  const remove = async () => { if (editing && await run(() => api(`/api/transactions/${editing.id}`, "DELETE"), "Eliminado")) setEditing(null); };

  return (
    <div className="grid gap-5">
      <PageHeader title="Movimientos" description="Busca, filtra y corrige tus ingresos y egresos">
        <Button variant="outline" asChild><a href="/api/export"><Download /> Exportar CSV</a></Button>
      </PageHeader>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Pick<string> label="Mes" value={month} onChange={setMonth} options={[{ value: ALL, label: "Todos los meses" }, ...months.map((m) => ({ value: m, label: monthLabel(m) }))]} />
        <Pick<number> label="Categoría" value={category} onChange={setCategory} options={[{ value: 0, label: "Todas las categorías" }, ...state.categories.map((c) => ({ value: c.id, label: `${c.name} (${c.type})` }))]} />
        <Pick<string> label="Etiqueta" value={tag} onChange={setTag} options={[{ value: ALL, label: "Todas las etiquetas" }, ...allTags(state.settings, state.transactions).map((t) => ({ value: t, label: tagLabel(t) }))]} />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar concepto o nota" aria-label="Buscar" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="secondary">{rows.length} registros</Badge>
        <Badge variant="outline" className="border-good/40 text-good tabular">Ingresos {money(total("ingreso"))}</Badge>
        <Badge variant="outline" className="border-bad/40 text-bad tabular">Egresos {money(total("egreso"))}</Badge>
      </div>

      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="pl-4">Fecha</TableHead><TableHead>Concepto</TableHead><TableHead className="hidden md:table-cell">Categoría</TableHead>
              <TableHead className="hidden sm:table-cell">Etiqueta</TableHead><TableHead className="text-right">Monto</TableHead><TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, limit).map((t) => (
              <TableRow key={t.id} className="cursor-pointer" onClick={() => edit(t)}>
                <TableCell className="pl-4 text-xs text-muted-foreground tabular">{dayLabel(t.date)}</TableCell>
                <TableCell className="max-w-[220px]">
                  <div className="truncate font-medium">{t.concept}</div>
                  <div className="truncate text-xs text-muted-foreground md:hidden">{names.get(t.categoryId)}</div>
                  {t.note && <div className="truncate text-xs text-muted-foreground">{t.note}</div>}
                </TableCell>
                <TableCell className="hidden md:table-cell"><Badge variant="secondary" className="font-normal">{names.get(t.categoryId)}</Badge></TableCell>
                <TableCell className="hidden sm:table-cell">{t.tag !== "planificado" && <Badge variant="outline" className="gap-1.5 font-normal"><i className="size-2 rounded-full" style={{ background: tagColor(state.settings, t.tag) }} />{t.tag}</Badge>}</TableCell>
                <TableCell className={cn("text-right font-medium tabular", t.type === "ingreso" && "text-good")}>{t.type === "ingreso" ? "+" : ""}{money(t.amount)}</TableCell>
                <TableCell><Button variant="ghost" size="icon" className="size-8" aria-label="Editar" onClick={(e) => { e.stopPropagation(); edit(t); }}><Pencil /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!rows.length && <Empty>No hay movimientos con estos filtros.</Empty>}
        {rows.length > limit && <div className="border-t p-3 text-center"><Button variant="ghost" onClick={() => setLimit(limit + 200)}>Ver más ({rows.length - limit} restantes)</Button></div>}
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-xl">
          {editing && (
            <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api(`/api/transactions/${editing.id}`, "PUT", toPayload(editing.form)), "Actualizado")) setEditing(null); }}>
              <DialogHeader><DialogTitle>Editar movimiento</DialogTitle><DialogDescription>Los cambios se aplican a tus saldos y gráficos.</DialogDescription></DialogHeader>
              <div className="grid gap-4 sm:grid-cols-2"><EntryFields value={editing.form} onChange={(form) => setEditing({ ...editing, form })} /></div>
              <DialogFooter className="sm:justify-between">
                <Confirm title="¿Eliminar este movimiento?" description="Esta acción no se puede deshacer." onConfirm={remove}>
                  <Button type="button" variant="ghost" className="text-destructive hover:text-destructive"><Trash2 /> Eliminar</Button>
                </Confirm>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
                  <Button disabled={!valid(editing.form)}>Guardar</Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
