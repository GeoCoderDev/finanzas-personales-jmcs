"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { toast as notify } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { AppState } from "@/lib/types";

export async function api<T = unknown>(url: string, method = "GET", data?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: data ? { "Content-Type": "application/json" } : undefined, body: data ? JSON.stringify(data) : undefined })
    .catch(() => { throw new Error("No hay conexión"); });
  if (res.status === 401) window.location.href = "/login";
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? `Error ${res.status}`);
  return json as T;
}

interface Toast { text: string; undo?: () => Promise<void> }
interface Store {
  state: AppState;
  refresh: () => Promise<void>;
  /** Ejecuta una acción, recarga los datos y avisa si falla. Devuelve true si salió bien. */
  run: (action: () => Promise<unknown>, message?: string) => Promise<boolean>;
  toast: (t: Toast) => void;
}
const Context = createContext<Store | null>(null);
export const useStore = () => useContext(Context)!;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => { setState(await api<AppState>("/api/state")); setError(""); }, []);
  useEffect(() => { refresh().catch((e) => setError(e.message)); }, [refresh]);

  const run = useCallback(async (action: () => Promise<unknown>, message?: string) => {
    try {
      await action();
      await refresh();
      if (message) notify.success(message);
      return true;
    } catch (e) {
      notify.error((e as Error).message);
      return false;
    }
  }, [refresh]);

  const toast = useCallback(({ text, undo }: Toast) => {
    if (!undo) return void notify(text);
    notify.success(text, {
      duration: 12000,
      action: { label: "Deshacer", onClick: () => { void run(undo, "Deshecho"); } },
    });
  }, [run]);

  if (!state) {
    if (error) return (
      <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-24 text-center">
        <p className="text-sm text-bad">{error}</p>
        <Button variant="outline" onClick={() => refresh().catch((e) => setError(e.message))}>Reintentar</Button>
      </div>
    );
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-56" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      </div>
    );
  }
  return <Context.Provider value={{ state, refresh, run, toast }}>{children}</Context.Provider>;
}
