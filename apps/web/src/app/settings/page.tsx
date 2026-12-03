"use client";

import Link from "next/link";
import { Archive, ChevronRight, Cloud, Database, Palette, Timer, UserRound } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { LOCAL_DB } from "@/local/flags";

const SECTIONS = [
  { href: "/settings/account", key: "account", icon: UserRound },
  { href: "/settings/focus", key: "focus", icon: Timer },
  { href: "/settings/colours", key: "colours", icon: Palette },
  { href: "/settings/archived", key: "archived", icon: Archive },
  { href: "/settings/sync", key: "sync", icon: Cloud, localOnly: true },
  { href: "/settings/data", key: "data", icon: Database, localOnly: true },
] as const;

/** Settings menu: one row per section, each opening its own page. The gear in the top bar opens this. */
export default function SettingsPage() {
  const { m } = useI18n();
  return (
    <AppShell>
      <ul className="card flex w-full max-w-3xl flex-col p-1.5">
        {SECTIONS.filter((s) => !("localOnly" in s) || LOCAL_DB).map(({ href, key, icon: Icon }) => (
          <li key={key}>
            <Link href={href} className="flex min-h-14 items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.04]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                <Icon className="h-[1.125rem] w-[1.125rem]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-100">{m.settings.sections[key].title}</span>
                <span className="block text-xs text-zinc-500">{m.settings.sections[key].hint}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </AppShell>
  );
}
