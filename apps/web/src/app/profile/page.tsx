"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { tierName, traitShort } from "@habit-fire/core";
import { ChevronRight, Flag, Shield } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProfileIdentity } from "@/components/ProfileIdentity";
import { ColdStoneCard } from "@/components/ColdStoneCard";
import { LOCAL_DB } from "@/local/flags";
import { InstallApp } from "@/components/InstallApp";
import { LocalDataCard } from "@/components/LocalDataCard";
import { SyncCard } from "@/components/settings/SyncCard";
import { AccountSyncCard } from "@/components/AccountSyncCard";
import { TraitsOverview } from "@/components/traits/TraitsOverview";
import { BadgeWall } from "@/components/rewards/BadgeWall";
import { XpRulesCard } from "@/components/rewards/XpRulesCard";
import { ProfileSilhouette } from "@/components/art/Decoration";
import { CoinIcon } from "@/components/art/Coin";
import { CountUp } from "@/components/motion";
import { useToast } from "@/components/Toasts";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged, useDataRev } from "@/lib/dataEvents";
import { api, type ProfileData } from "@/lib/api";
import { RHYTHM_COLOR } from "@/lib/palette";
import { DayHistory } from "@/components/DayHistory";
import { useI18n } from "@/lib/i18n";
import { DevCard } from "@/components/settings/DevCard";

export default function ProfilePage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const toast = useToast();
  const { m } = useI18n();

  const rev = useDataRev();
  usePeek<ProfileData>("/api/profile", setData);
  useEffect(() => {
    api<ProfileData>("/api/profile")
      .then(setData)
      .catch((e) => toast("error", e.message));
  }, [toast, rev]);

  if (!data) {
    return (
      <AppShell>
        <div className="skeleton h-48" />
      </AppShell>
    );
  }

  const { profile, stats } = data;
  // Today already has a completion → the streak includes today (same as the Today screen).
  const streak = profile.currentStreak + ((data.heatmap.at(-1)?.ratio ?? 0) > 0 ? 1 : 0);
  const maxLevel = Math.max(5, ...data.traits.map((t) => t.level));
  const strongest = [...data.traits]
    .filter((t) => t.xp > 0)
    .sort((a, b) => b.xp - a.xp)
    .slice(0, 2);

  return (
    <AppShell>
      <ProfileIdentity user={data.user} onSaved={(u) => setData((d) => (d ? { ...d, user: { ...d.user, ...u } } : d))} />
      {LOCAL_DB ? (
        <>
          <InstallApp />
          <SyncCard />
          <LocalDataCard />
        </>
      ) : (
        <AccountSyncCard email={data.user.email} />
      )}

      <section className="card relative overflow-hidden p-4 sm:p-5">
        <ProfileSilhouette values={data.traits.map((t) => t.level / maxLevel)} className="absolute -right-6 -top-4 h-44 w-44 sm:h-52 sm:w-52" />
        <div className="relative flex min-w-0 flex-col gap-2">
          <p className="font-display text-2xl font-semibold">{m.common.level(profile.level.level)}</p>
          <p className="-mt-1 text-xs text-zinc-400">
            {strongest.length > 0 ? m.profile.strongestIn(m.common.list(strongest.map((t) => traitShort(m, t.key)))) : m.profile.growHint}
          </p>
          <div className="meter meter-lg max-w-sm">
            <div className="bar-fill meter-fill" style={{ width: `${Math.round(profile.level.progress * 100)}%` }} />
          </div>
          <p className="text-xs text-zinc-400">{m.profile.xpLine(profile.totalXp, profile.level.nextLevelXp - profile.level.currentLevelXp)}</p>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="flex items-center gap-1.5">
              <Flag className="h-4 w-4 text-accent" /> {m.common.daysShort(streak)}{" "}
              <span className="text-xs text-zinc-500">{m.profile.best(Math.max(profile.longestStreak, streak))}</span>
            </span>
            <span className="flex items-center gap-1.5" title={m.common.coinsLabel}>
              <CoinIcon size={16} /> {profile.coins}
            </span>
            <span className="flex items-center gap-1.5" title={m.common.streakShields}>
              <Shield className="h-4 w-4 text-info" /> {profile.streakShields}
            </span>
          </div>
        </div>
      </section>

      <ColdStoneCard />

      <section id="traits" className="flex scroll-mt-24 flex-col gap-3">
        <h2 className="eyebrow">{m.profile.traits}</h2>
        <TraitsOverview />
      </section>

      <section className="card grid grid-cols-2 gap-x-3 gap-y-4 p-4 text-sm sm:grid-cols-3">
        <h2 className="col-span-full eyebrow">{m.profile.lifetime}</h2>
        <Metric label={m.profile.metrics.habitCompletions} value={stats.totalHabitCompletions} />
        <Metric label={m.profile.metrics.tasksCompleted} value={stats.totalTasksCompleted} />
        <Metric label={m.profile.metrics.completeDays} value={stats.completeDays} />
        <Metric label={m.profile.metrics.questsCompleted} value={stats.questsCompleted} />
        <Metric label={m.profile.metrics.traitsDeveloped} value={stats.traitsDeveloped} />
        <Metric label={m.profile.metrics.highestTier} value={stats.highestTier} suffix={tierName(m, stats.highestTier)} />
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="flex items-center justify-between eyebrow">
          {m.profile.history}
          <Link href="/streaks" className="normal-case tracking-normal text-accent hover:underline">
            {m.profile.exploreStreaks}
          </Link>
        </h2>
        <DayHistory days={data.heatmap} />
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
          {Object.entries(RHYTHM_COLOR).map(([rhythm, color]) => (
            <span key={rhythm} className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} /> {m.rhythm.legend[rhythm as keyof typeof m.rhythm.legend]}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-info" /> {m.profile.shieldUsed}
          </span>
        </div>
      </section>

      <BadgeWall badges={data.badges} />
      <XpRulesCard />

      <Link href="/shop" className="card lift flex items-center gap-3 p-4">
        <CoinIcon size={22} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{m.profile.rewardsTitle}</span>
          <span className="block text-xs text-zinc-500">{m.profile.rewardsBody}</span>
        </span>
        <ChevronRight className="h-4 w-4 text-zinc-500" />
      </Link>

      <DevCard />
    </AppShell>
  );
}

function Metric({ label, value, suffix }: { label: string; value: number; suffix?: string }) {
  return (
    <div>
      <p className="stat-value text-2xl">
        <CountUp value={value} />
        {suffix && <span className="ml-1 text-xs font-medium text-zinc-500">{suffix}</span>}
      </p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}
