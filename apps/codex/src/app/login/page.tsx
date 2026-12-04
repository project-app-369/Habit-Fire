"use client";
import {
  LocaleText,
  useLocale,
  LanguageSwitcher,
} from "@/components/i18n/LocaleProvider";
import { useEffect, useState, type FormEvent } from "react";
import { TRAIT_KEYS } from "@habit-fire/core";
import { Crystal } from "@/components/ascend/Crystal";
import { api, ApiError } from "@/lib/api";
export default function LoginPage() {
  const [hydrated,setHydrated]=useState(false);
  useEffect(()=>setHydrated(true),[]);
  const { t: tx, localeTag } = useLocale();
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
        await api("/api/auth/register", {
          body: { email, password, displayName, timezone },
        });
      }
      window.location.href = "/profile";
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not reach the server",
      );
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4">
      <div className="flex justify-end">
        <LanguageSwitcher />
      </div>
      <div className="flex flex-col items-center gap-3 text-center">
        <Crystal size={72} />
        <h1 className="font-display text-3xl font-bold">
          <LocaleText text={"ASCEND"} />
        </h1>
        <p className="text-sm text-zinc-400">
          <LocaleText text={"Level up your everyday."} />
        </p>
      </div>

      <form
        onSubmit={submit}
        className="card animate-rise flex flex-col gap-3 p-5"
      >
        {mode === "register" && (
          <label className="flex flex-col gap-1 text-xs text-zinc-400">
            <LocaleText text={"Name"} />
            <input
              disabled={!hydrated}
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              maxLength={60}
              autoComplete="nickname"
            />
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          <LocaleText text={"Email"} />
          <input
              disabled={!hydrated}
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          <LocaleText text={"Password"} />
          <input
              disabled={!hydrated}
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === "register" ? 8 : 1}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
          />
        </label>
        {error && <p className="text-sm text-red-400">{tx(error)}</p>}
        <button className="btn btn-primary mt-1" disabled={busy || !hydrated}>
          {busy ? "…" : mode === "login" ? tx("Sign in") : tx("Create account")}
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
        {mode === "login"
          ? tx("New here? Create an account")
          : tx("Already have an account? Sign in")}
      </button>
    </main>
  );
}
