"use client";
import { useState } from "react";
import { Loader2, Lock, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/field";

export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    const password = new FormData(e.currentTarget).get("password");
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) }).catch(() => null);
    if (res?.ok) { window.location.href = "/"; return; }
    setError((await res?.json().catch(() => null))?.error ?? "No hay conexión");
    setBusy(false);
  }
  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-b from-accent/60 to-background p-4">
      <Card className="w-full max-w-sm shadow-lg">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Wallet className="size-6" /></div>
          <CardTitle className="text-xl">Mis Finanzas</CardTitle>
          <CardDescription>Ingresa tu contraseña para continuar</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={submit}>
            <Field label="Contraseña">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input name="password" type="password" className="pl-9" autoComplete="current-password" required autoFocus />
              </div>
            </Field>
            {error && <p className="text-sm text-bad" role="alert">{error}</p>}
            <Button disabled={busy}>{busy && <Loader2 className="animate-spin" />}Entrar</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
