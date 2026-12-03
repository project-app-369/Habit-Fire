"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { setAccountUser, useI18n } from "@/lib/i18n";

export type SettingsUser = ProfileData["user"];

/** The signed-in user for a settings page: cached copy first, then the fresh one. */
export function useSettingsUser() {
  const [user, setUser] = useState<SettingsUser | null>(null);
  const toast = useToast();
  usePeek<{ user: SettingsUser }>("/api/me", (r) => setUser((cur) => cur ?? r.user));
  useEffect(() => {
    api<{ user: SettingsUser }>("/api/me")
      .then((r) => setUser(r.user))
      .catch((e: Error) => toast("error", e.message));
  }, [toast]);
  const saved = (u: SettingsUser) => {
    setUser(u);
    setAccountUser(u);
  };
  return { user, saved };
}

/** A settings sub-page: back link to the menu, the section's title, then its cards. */
export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const { m } = useI18n();
  return (
    <AppShell>
      <div className="-mt-1 flex flex-col gap-1">
        <Link href="/settings" className="flex w-fit items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200">
          <ChevronLeft className="h-4 w-4" /> {m.settings.back}
        </Link>
        <h2 className="font-display text-xl font-semibold">{title}</h2>
      </div>
      {/* Settings read as a form: keep cards at a comfortable width on laptop and desktop screens. */}
      <div className="flex w-full max-w-3xl flex-col gap-4 sm:gap-5">{children}</div>
    </AppShell>
  );
}
