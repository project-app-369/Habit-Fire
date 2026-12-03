"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CheckCircle2, Flame, Repeat, Trophy } from "lucide-react";
import { AppShell, initials } from "@/components/AppShell";
import { CountUp } from "@/components/motion";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useI18n } from "@/lib/i18n";
import { TraitRadarCard } from "@/components/traits/TraitRadarCard";
import { AccountCard } from "@/components/settings/AccountCard";
import { SyncCard } from "@/components/settings/SyncCard";
import { LOCAL_DB } from "@/local/flags";

/** Profile, focus edition: who you are, a handful of lifetime numbers and the trait radar. No levels, coins or badges. */
export default function ProfilePage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const toast = useToast();
  const { m } = useI18n();

  usePeek<ProfileData>("/api/profile", setData);
  useEffect(() => {
    api<ProfileData>("/api/profile")
      .then(setData)
      .catch((e) => toast("error", e.message));
  }, [toast]);

  if (!data) {
    return (
      <AppShell>
        <div className="skeleton h-48" />
      </AppShell>
    );
  }

  const { profile, stats } = data;
  const streak = profile.currentStreak + ((data.heatmap.at(-1)?.ratio ?? 0) > 0 ? 1 : 0);

  return (
    <AppShell>
      <section className="card flex items-center gap-4 p-4 sm:p-5">
        <span className="font-display flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,var(--paper))] text-lg font-bold text-accent">
          {initials(data.user.displayName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold text-zinc-50">{data.user.displayName}</p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <Metric icon={<Flame className="h-5 w-5" />} color="#ff8a3d" label={m.common.streakLabel} value={streak} />
        <Metric icon={<Trophy className="h-5 w-5" />} color="#f5b014" label={m.profile.best(Math.max(profile.longestStreak, streak))} value={Math.max(profile.longestStreak, streak)} />
        <Metric icon={<Repeat className="h-5 w-5" />} color="#34c27a" label={m.profile.metrics.habitCompletions} value={stats.totalHabitCompletions} />
        <Metric icon={<CheckCircle2 className="h-5 w-5" />} color="#3d9bff" label={m.profile.metrics.tasksCompleted} value={stats.totalTasksCompleted} />
        <Metric icon={<CalendarCheck className="h-5 w-5" />} color="#a86bff" label={m.profile.metrics.completeDays} value={stats.completeDays} />
      </section>

      <TraitRadarCard />

      {/* Account and cloud sync live here: the header avatar is the one place for "me". */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <AccountCard user={data.user} onSaved={(user) => setData((d) => (d ? { ...d, user } : d))} />
        {LOCAL_DB && (
          <div id="sync" className="scroll-mt-24">
            <SyncCard />
          </div>
        )}
      </div>
    </AppShell>
  );
}

function Metric({ icon, color, label, value }: { icon: React.ReactNode; color: string; label: string; value: number }) {
  return (
    <div className="card flex flex-col gap-2 p-3.5" title={label}>
      <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ color, background: `color-mix(in srgb, ${color} 14%, var(--paper))` }}>
        {icon}
      </span>
      <span className="font-display text-2xl font-bold tabular-nums text-zinc-50">
        <CountUp value={value} />
      </span>
      <span className="-mt-1.5 line-clamp-2 text-xs leading-snug text-zinc-500">{label}</span>
    </div>
  );
}
