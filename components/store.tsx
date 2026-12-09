"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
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
  const [note, setNote] = useState<Toast | null>(null);

  const refresh = useCallback(async () => { setState(await api<AppState>("/api/state")); setError(""); }, []);
  useEffect(() => { refresh().catch((e) => setError(e.message)); }, [refresh]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), note.undo ? 12000 : 4000);
    return () => clearTimeout(id);
  }, [note]);

  const run = useCallback(async (action: () => Promise<unknown>, message?: string) => {
    try {
      await action();
      await refresh();
      if (message) setNote({ text: message });
      return true;
    } catch (e) {
      setNote({ text: (e as Error).message });
      return false;
    }
  }, [refresh]);

  if (!state) return <main>{error ? <p className="bad">{error} <button onClick={() => refresh().catch((e) => setError(e.message))}>Reintentar</button></p> : <p className="muted">Cargando…</p>}</main>;
  return (
    <Context.Provider value={{ state, refresh, run, toast: setNote }}>
      {children}
      {note && (
        <div className="toast" role="status">
          {note.text}
          {note.undo && <button className="link" style={{ color: "inherit" }} onClick={() => { const undo = note.undo!; setNote(null); run(undo, "Deshecho"); }}>Deshacer</button>}
        </div>
      )}
    </Context.Provider>
  );
}
