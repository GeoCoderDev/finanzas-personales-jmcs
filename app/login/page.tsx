"use client";
import { useState } from "react";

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
    <form className="login card stack" onSubmit={submit}>
      <h1>Mis Finanzas</h1>
      <label className="field">Contraseña<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
      {error && <p className="bad" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>Entrar</button>
    </form>
  );
}
