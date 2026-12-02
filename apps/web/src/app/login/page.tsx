"use client";

import { useState, type FormEvent } from "react";
import { GameArt } from "@/components/GameArt";
import { api, ApiError } from "@/lib/api";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") {
        await api("/api/auth/login", { body: { email, password } });
      } else {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await api("/api/auth/register", { body: { email, password, displayName, timezone } });
      }
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex items-end justify-center -space-x-3">
          <GameArt name="forgewright" size={64} priority />
          <GameArt name="ember_ranger" size={72} priority />
          <GameArt name="cinder" size={96} priority className="relative z-10" />
          <GameArt name="ironheart" size={72} priority />
          <GameArt name="ash_sage" size={64} priority />
        </div>
        <h1 className="font-display text-3xl font-bold">Habit Fire</h1>
        <p className="text-sm text-zinc-400">Every completion feeds the flame.</p>
      </div>

      <form onSubmit={submit} className="card animate-rise flex flex-col gap-3 p-5">
        {mode === "register" && (
          <label className="flex flex-col gap-1 text-xs text-zinc-400">
            Name
            <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={60} autoComplete="nickname" />
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          Email
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          Password
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === "register" ? 8 : 1}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="btn btn-primary mt-1" disabled={busy}>
          {busy ? "…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>

      <button
        type="button"
        className="text-sm text-zinc-400 hover:text-zinc-200"
        onClick={() => {
          setMode(mode === "login" ? "register" : "login");
          setError(null);
        }}
      >
        {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </main>
  );
}
