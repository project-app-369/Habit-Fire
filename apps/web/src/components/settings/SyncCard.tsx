"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Cloud, CloudOff, LogOut, RefreshCw } from "lucide-react";
import { useToast } from "@/components/Toasts";
import { useI18n } from "@/lib/i18n";
import { loadSync } from "@/local/flags";

type SyncMod = typeof import("@/local/sync");

/** Loads the sync module on demand and follows its state. */
function useSync() {
  const [mod, setMod] = useState<SyncMod | null>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    let off = () => {};
    let live = true;
    void loadSync().then((s) => {
      if (!live) return;
      s.startSync();
      off = s.subscribeSync(() => bump((n) => n + 1));
      setMod(s);
    });
    return () => {
      live = false;
      off();
    };
  }, []);
  return mod;
}

/** Sign in with Google or email and keep a copy of the data in the cloud (Firebase). */
export function SyncCard() {
  const { m, locale } = useI18n();
  const t = m.settings.sync;
  const toast = useToast();
  const sync = useSync();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState(false);

  const st = sync?.getSyncState();
  const fmt = (iso: string) => new Date(iso).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  const errText = (code: string) => {
    const map: Record<string, string> = {
      "auth/invalid-credential": t.errBadLogin,
      "auth/wrong-password": t.errBadLogin,
      "auth/user-not-found": t.errBadLogin,
      "auth/email-already-in-use": t.errInUse,
      "auth/weak-password": t.errWeak,
      "auth/invalid-email": t.errEmail,
      "auth/popup-closed-by-user": "",
      "auth/cancelled-popup-request": "",
      "auth/network-request-failed": t.errNetwork,
      "auth/unauthorized-domain": t.errDomain,
      "auth/operation-not-allowed": t.errDisabled,
      "permission-denied": t.errRules,
      "not-found": t.errNoDb,
      unavailable: t.errNetwork,
      TOO_BIG: t.errTooBig,
    };
    return map[code] ?? `${t.errOther} (${code})`;
  };

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      const text = errText((err as { code?: string }).code ?? (err as Error).message);
      if (text) toast("error", text);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (sync) void run(() => sync.signInEmail(email.trim(), password, create));
  }

  if (!sync || !st) return <section className="card p-4 text-xs text-zinc-500">…</section>;

  const signedIn = !!st.email;
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="eyebrow">{t.title}</h2>

      {!signedIn && (st.phase === "off" || st.phase === "signedOut" || st.phase === "error") && (
        <>
          <button type="button" className="btn btn-primary px-3 py-2 text-sm" disabled={busy} onClick={() => run(sync.signInGoogle)}>
            <Cloud className="h-4 w-4" /> {t.google}
          </button>
          <form className="flex flex-col gap-2" onSubmit={submit}>
            <input className="input" type="email" autoComplete="email" required placeholder={t.email} value={email} onChange={(e) => setEmail(e.target.value)} />
            <input
              className="input"
              type="password"
              autoComplete={create ? "new-password" : "current-password"}
              required
              minLength={6}
              placeholder={t.password}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy}>
                {create ? t.createAccount : t.signIn}
              </button>
              <button type="button" className="text-xs text-zinc-500 underline" onClick={() => setCreate(!create)}>
                {create ? t.haveAccount : t.noAccount}
              </button>
              {!create && (
                <button
                  type="button"
                  className="text-xs text-zinc-500 underline"
                  onClick={() => {
                    if (!email.trim()) return toast("error", t.errEmail);
                    void run(async () => {
                      await sync.resetPassword(email.trim());
                      toast("info", t.resetSent);
                    });
                  }}
                >
                  {t.forgot}
                </button>
              )}
            </div>
          </form>
        </>
      )}

      {st.phase === "starting" && !signedIn && <p className="text-xs text-zinc-500">{t.connecting}</p>}

      {signedIn && (
        <>
          <p className="flex items-center gap-2 text-sm text-zinc-200">
            {st.phase === "error" ? <CloudOff className="h-4 w-4 text-red-500" /> : <Cloud className="h-4 w-4 text-accent" />}
            <span className="min-w-0 truncate">{st.email}</span>
          </p>
          <p className="text-xs text-zinc-500">
            {st.phase === "syncing" && t.syncing}
            {st.phase === "idle" && (st.lastSync ? t.synced(fmt(st.lastSync)) : t.synced(""))}
            {st.phase === "error" && st.error && errText(st.error)}
          </p>
          {st.phase === "error" && st.error === "permission-denied" && (
            <a className="text-xs text-accent underline" href={sync.rulesConsoleUrl} target="_blank" rel="noreferrer">
              {t.openRules}
            </a>
          )}

          {st.phase === "conflict" && st.conflict && (
            <div className="flex flex-col gap-2 rounded-xl border border-amber-500/40 p-3">
              <p className="text-sm font-semibold text-zinc-100">{t.conflictTitle}</p>
              <p className="text-xs text-zinc-500">{t.conflictBody(fmt(st.conflict.local), fmt(st.conflict.cloud))}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" onClick={() => run(() => sync.resolveConflict("local"))}>
                  {t.keepLocal}
                </button>
                <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => run(() => sync.resolveConflict("cloud"))}>
                  {t.keepCloud}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={() => run(sync.syncNow)}>
              <RefreshCw className="h-4 w-4" /> {t.syncNow}
            </button>
            <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={() => run(sync.signOutSync)}>
              <LogOut className="h-4 w-4" /> {t.signOut}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
