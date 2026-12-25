"use client";

import Link from "next/link";
import { Archive, Bell, ChevronRight, Database, Languages, Monitor, Palette, Timer } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useEffect, useState } from "react";
import { desktopBridge } from "@/lib/desktop";
import { useI18n } from "@/lib/i18n";
import { LOCAL_DB } from "@/local/flags";

const SECTIONS = [
  { href: "/settings/account", key: "account", icon: Languages },
  { href: "/settings/focus", key: "focus", icon: Timer },
  { href: "/settings/notifications", key: "notifications", icon: Bell },
  { href: "/settings/colours", key: "colours", icon: Palette },
  { href: "/settings/archived", key: "archived", icon: Archive },
  { href: "/settings/data", key: "data", icon: Database, localOnly: true },
] as const;

/**
 * Settings menu: one row per section, each opening its own page. The gear in the top bar opens this.
 * Sign-in and sync are not here: they live on Profile, the one place for the account.
 */
export default function SettingsPage() {
  const { m, locale } = useI18n();
  // The Windows app (apps/desktop) adds its own section.
  const [desktop, setDesktop] = useState(false);
  useEffect(() => setDesktop(!!desktopBridge()), []);
  return (
    <AppShell>
      <ul className="card grid w-full gap-x-2 p-1.5 lg:grid-cols-2">
        {SECTIONS.filter((s) => !("localOnly" in s) || LOCAL_DB).map(({ href, key, icon: Icon }) => (
          <li key={key}>
            <Link href={href} className="flex min-h-14 items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.04]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                <Icon className="h-[1.125rem] w-[1.125rem]" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-100">{m.settings.sections[key].title}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden />
            </Link>
          </li>
        ))}
        {desktop && (
          <li>
            <Link href="/settings/desktop" className="flex min-h-14 items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.04]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                <Monitor className="h-[1.125rem] w-[1.125rem]" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-100">{locale === "vi" ? "Ứng dụng Windows" : "Windows app"}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden />
            </Link>
          </li>
        )}
      </ul>
    </AppShell>
  );
}
