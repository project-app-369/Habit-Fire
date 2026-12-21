"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, CheckCircle2, Flame, Repeat, Trophy, UserRoundCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProfileIdentity } from "@/components/ProfileIdentity";
import { LOCAL_DB, loadSync } from "@/local/flags";
import { CountUp } from "@/components/motion";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataRev } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";
import { ColdStoneCard } from "@/components/ColdStoneCard";
import { TraitRadarCard } from "@/components/traits/TraitRadarCard";
import { SyncCard } from "@/components/settings/SyncCard";
import { DevCard } from "@/components/settings/DevCard";
import { BadgeWall } from "@/components/rewards/BadgeWall";

/**
 * Profile, focus edition: who you are (name, picture, sign-in and sync), a handful of lifetime numbers
 * the trait radar, the badges and how XP is earned. No coins.
 */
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

  // Old Settings → Sync links arrive as /profile#sync: scroll there once the page has drawn.
  const ready = !!data;
  useEffect(() => {
    if (ready && window.location.hash === "#sync") document.getElementById("sync")?.scrollIntoView({ block: "start" });
  }, [ready]);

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
      <ProfileIdentity user={data.user} onSaved={(u) => setData((d) => (d ? { ...d, user: { ...d.user, ...u } } : d))}>
        <UseAccountButton />
      </ProfileIdentity>

      {/* Sign-in and sync live here and only here; syncing runs by itself once signed in. */}
      {LOCAL_DB && (
        <div id="sync" className="scroll-mt-20">
          <SyncCard />
        </div>
      )}

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <Metric icon={<Flame className="h-5 w-5" />} color="#ff8a3d" label={m.common.streakLabel} value={streak} />
        <Metric icon={<Trophy className="h-5 w-5" />} color="#f5b014" label={m.profile.best(Math.max(profile.longestStreak, streak))} value={Math.max(profile.longestStreak, streak)} />
        <Metric icon={<Repeat className="h-5 w-5" />} color="#34c27a" label={m.profile.metrics.habitCompletions} value={stats.totalHabitCompletions} />
        <Metric icon={<CheckCircle2 className="h-5 w-5" />} color="#3d9bff" label={m.profile.metrics.tasksCompleted} value={stats.totalTasksCompleted} />
        <Metric icon={<CalendarCheck className="h-5 w-5" />} color="#a86bff" label={m.profile.metrics.completeDays} value={stats.completeDays} />
      </section>

      <ColdStoneCard />
      <TraitRadarCard />
      <BadgeWall badges={data.badges} />
      <DevCard />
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

/**
 * Signed in to cloud sync: copies the account's name and picture into the profile again (they are
 * copied once on sign-in; edits made here win after that).
 */
function UseAccountButton() {
  const { m } = useI18n();
  const toast = useToast();
  const [sync, setSync] = useState<typeof import("@/local/sync") | null>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    if (!LOCAL_DB) return;
    let off = () => {};
    try {
      if (localStorage.getItem("hf.sync.on") !== "1") return;
    } catch {
      return;
    }
    void loadSync().then((s) => {
      setSync(s);
      off = s.subscribeSync(() => bump((n) => n + 1));
    });
    return () => off();
  }, []);
  if (!sync?.getSyncState().email) return null;
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={m.profile.useAccount}
      title={m.profile.useAccount}
      onClick={() => sync.applyAccountIdentity(true).catch((e: Error) => toast("error", e.message))}
    >
      <UserRoundCheck className="h-4 w-4" />
    </button>
  );
}
