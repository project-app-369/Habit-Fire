"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Flame, LogOut, Repeat, Settings, Trophy } from "lucide-react";
import { AppShell, initials } from "@/components/AppShell";
import { CountUp } from "@/components/motion";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useDailyQuote } from "@/lib/quote";

/** Profile, focus edition: who you are and a handful of lifetime numbers. No levels, coins or badges. */
export default function ProfilePage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const toast = useToast();
  const { m } = useI18n();
  const quote = useDailyQuote();

  useEffect(() => {
    api<ProfileData>("/api/profile")
      .then(setData)
      .catch((e) => toast("error", e.message));
  }, [toast]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }

  const settings = (
    <Link href="/settings" className="shell-action" aria-label={m.nav.settings} title={m.nav.settings}>
      <Settings className="h-5 w-5" />
    </Link>
  );

  if (!data) {
    return (
      <AppShell actions={settings}>
        <div className="skeleton h-48" />
      </AppShell>
    );
  }

  const { profile, stats } = data;
  const streak = profile.currentStreak + ((data.heatmap.at(-1)?.ratio ?? 0) > 0 ? 1 : 0);

  return (
    <AppShell actions={settings}>
      <section className="card flex items-center gap-4 p-4 sm:p-5">
        <span className="font-display flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,white)] text-lg font-bold text-accent">
          {initials(data.user.displayName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold text-zinc-50">{data.user.displayName}</p>
          <p className="truncate text-sm text-zinc-500">{data.user.email}</p>
        </div>
      </section>

      <p className="motto px-1">{quote}</p>

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <Metric icon={<Flame className="h-5 w-5" />} color="#ff8a3d" label={m.common.streakLabel} value={streak} />
        <Metric icon={<Trophy className="h-5 w-5" />} color="#f5b014" label={m.profile.best(Math.max(profile.longestStreak, streak))} value={Math.max(profile.longestStreak, streak)} />
        <Metric icon={<Repeat className="h-5 w-5" />} color="#34c27a" label={m.profile.metrics.habitCompletions} value={stats.totalHabitCompletions} />
        <Metric icon={<CheckCircle2 className="h-5 w-5" />} color="#3d9bff" label={m.profile.metrics.tasksCompleted} value={stats.totalTasksCompleted} />
        <Metric icon={<CalendarCheck className="h-5 w-5" />} color="#a86bff" label={m.profile.metrics.completeDays} value={stats.completeDays} />
      </section>

      <button type="button" className="btn btn-ghost self-start" onClick={logout}>
        <LogOut className="h-4 w-4" /> {m.profile.signOut}
      </button>
    </AppShell>
  );
}

function Metric({ icon, color, label, value }: { icon: React.ReactNode; color: string; label: string; value: number }) {
  return (
    <div className="card flex flex-col gap-2 p-3.5" title={label}>
      <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ color, background: `color-mix(in srgb, ${color} 14%, white)` }}>
        {icon}
      </span>
      <span className="font-display text-2xl font-bold tabular-nums text-zinc-50">
        <CountUp value={value} />
      </span>
      <span className="-mt-1.5 truncate text-xs text-zinc-500">{label}</span>
    </div>
  );
}
