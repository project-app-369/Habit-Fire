"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LOCAL_DB } from "@/local/flags";
import { TRAIT_KEYS } from "@habit-fire/core";
import { OrbitDecoration } from "@/components/art/Decoration";
import { LanguagePicker } from "@/components/LanguagePicker";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export default function LoginPage() {
  const { m, locale } = useI18n();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Static (GitHub Pages) build: no accounts, the data lives on this device, so there is nothing to sign in to.
  useEffect(() => {
    if (LOCAL_DB) window.location.replace(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") {
        await api("/api/auth/login", { body: { email, password } });
      } else {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await api("/api/auth/register", {
          body: { email, password, displayName, timezone, locale },
        });
      }
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof ApiError ? err.message : m.common.couldNotReachServer);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <OrbitDecoration weights={Object.fromEntries(TRAIT_KEYS.map((k, i) => [k, 3 + ((i * 5) % 8)]))} className="h-36 w-36" />
        <h1 className="font-display text-3xl font-bold">Habit Fire</h1>
        <p className="text-sm text-zinc-400">{m.common.tagline}</p>
      </div>

      <form onSubmit={submit} className="card animate-rise flex flex-col gap-3 p-5">
        {mode === "register" && (
          <label className="flex flex-col gap-1 text-xs text-zinc-400">
            {m.login.name}
            <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={60} autoComplete="nickname" />
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          {m.login.email}
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          {m.login.password}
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
          {busy ? "…" : mode === "login" ? m.login.signIn : m.login.createAccount}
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
        {mode === "login" ? m.login.toRegister : m.login.toLogin}
      </button>

      <LanguagePicker label={false} className="mx-auto w-full max-w-xs" />
    </main>
  );
}
