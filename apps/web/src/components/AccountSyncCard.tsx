"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudOff, LogOut } from "lucide-react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

/**
 * Profile → Account & sync: the one place for the signed-in account. Shows the email, whether this
 * device is in sync (every change goes straight to the account; offline it shows the cached copy),
 * and Sign out. Sync is automatic, so there is no button for it.
 */
export function AccountSyncCard({ email }: { email: string }) {
  const m = useT();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }

  return (
    <section id="account" className="card flex scroll-mt-20 flex-col gap-3 p-4">
      <h2 className="eyebrow">{m.profile.accountSync}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`sync-dot flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${online ? "bg-accent/15 text-accent" : "bg-amber-500/15 text-amber-500"}`}>
          {online ? <Cloud className="h-[1.125rem] w-[1.125rem]" /> : <CloudOff className="h-[1.125rem] w-[1.125rem]" />}
        </span>
        <div className="min-w-[12rem] flex-1">
          <p className="truncate text-sm font-semibold text-zinc-200">{email}</p>
          <p className="text-xs leading-snug text-zinc-500">{online ? m.profile.syncedLive : m.profile.syncOffline}</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={logout}>
          <LogOut className="h-4 w-4" /> {m.profile.signOut}
        </button>
      </div>
    </section>
  );
}
