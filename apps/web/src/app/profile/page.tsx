"use client";

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { TRAITS, badgeText, messagesFor, tierName, traitShort, type Locale } from "@habit-fire/core";
import { ChevronRight, Flag, LogOut, Shield } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { Emblem, RANK_COLORS, TraitEmblem } from "@/components/art/TraitIcon";
import { ProfileSilhouette } from "@/components/art/Decoration";
import { CoinIcon } from "@/components/art/Coin";
import { CountUp } from "@/components/motion";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { HEAT, RHYTHM_COLOR } from "@/lib/palette";
import { LanguagePicker } from "@/components/LanguagePicker";
import { setAccountUser, useI18n } from "@/lib/i18n";

const DAY_HOURS = numberOptions(numberRange(0, 23), (h) => `${String(h).padStart(2, "0")}:00`);

export default function ProfilePage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const toast = useToast();
  const { m } = useI18n();

  useEffect(() => {
    api<ProfileData>("/api/profile")
      .then(setData)
      .catch((e) => toast("error", e.message));
  }, [toast]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }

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
  const globalBadges = data.badges.filter((b) => b.group !== "trait");
  const traitBadges = data.badges.filter((b) => b.group === "trait");
  const earned = data.badges.filter((b) => b.unlockedAt).length;

  return (
    <AppShell>
      <section className="card relative overflow-hidden p-4 sm:p-5">
        <ProfileSilhouette values={data.traits.map((t) => t.level / maxLevel)} className="absolute -right-6 -top-4 h-44 w-44 sm:h-52 sm:w-52" />
        <div className="relative flex min-w-0 flex-col gap-2">
          <p className="truncate text-sm font-semibold text-zinc-200">{data.user.displayName}</p>
          <p className="font-display -mt-1 text-2xl font-semibold">{m.common.level(profile.level.level)}</p>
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

      <section className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="card flex flex-col gap-3 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="eyebrow">{m.profile.traits}</h2>
            <Link href="/traits" className="text-xs text-zinc-400 hover:text-zinc-200">
              {m.profile.trends}
            </Link>
          </div>
          <ul className="grid grid-cols-4 gap-x-2 gap-y-3">
            {data.traits.map((t) => (
              <li key={t.key} className="flex flex-col items-center gap-1 text-center">
                <TraitEmblem trait={t.key} tier={t.tier} size={52} locked={t.xp === 0} />
                <span className="text-[11px] font-medium text-zinc-200">{traitShort(m, t.key)}</span>
                <span className="-mt-1 text-[10px] text-zinc-500">
                  {m.common.lv(t.level)} · {tierName(m, t.tier)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card grid grid-cols-2 content-start gap-3 p-4 text-sm">
          <h2 className="col-span-2 eyebrow">{m.profile.lifetime}</h2>
          <Metric label={m.profile.metrics.habitCompletions} value={stats.totalHabitCompletions} />
          <Metric label={m.profile.metrics.tasksCompleted} value={stats.totalTasksCompleted} />
          <Metric label={m.profile.metrics.completeDays} value={stats.completeDays} />
          <Metric label={m.profile.metrics.questsCompleted} value={stats.questsCompleted} />
          <Metric label={m.profile.metrics.traitsDeveloped} value={stats.traitsDeveloped} />
          <Metric label={m.profile.metrics.highestTier} value={stats.highestTier} suffix={tierName(m, stats.highestTier)} />
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="flex items-center justify-between eyebrow">
          {m.profile.history}
          <Link href="/streaks" className="normal-case tracking-normal text-accent hover:underline">
            {m.profile.exploreStreaks}
          </Link>
        </h2>
        <Heatmap days={data.heatmap} />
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

      <section className="card flex flex-col gap-4 p-4">
        <h2 className="eyebrow">{m.profile.badges(earned, data.badges.length)}</h2>
        <ul className="stagger grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {globalBadges.map((b) => {
            const text = badgeText(m, b);
            return (
              <li key={b.key} className={`flex items-center gap-3 rounded-lg border border-line p-2.5 ${b.unlockedAt ? "" : "opacity-60"}`}>
                <Emblem glyph={b.glyph} tier={b.rank} color={RANK_COLORS[b.rank] ?? RANK_COLORS[0]} size={44} locked={!b.unlockedAt} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{text.name}</span>
                  <span className="block text-xs text-zinc-500">{m.profile.badgeReward(text.description, b.rewardCoins)}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col gap-2">
          <h3 className="meta">{m.profile.evolutionBadges}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {TRAITS.map((def) => {
              const mine = traitBadges.filter((b) => b.trait === def.key).sort((a, b) => a.rank - b.rank);
              return (
                <li
                  key={def.key}
                  className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2"
                  style={{ "--trait": def.color } as CSSProperties}
                >
                  <span className="w-20 shrink-0 text-xs text-zinc-300">{traitShort(m, def.key)}</span>
                  <span className="flex flex-1 items-center justify-between gap-1">
                    {mine.map((b) => (
                      <span key={b.key} title={`${badgeText(m, b).name}${b.unlockedAt ? "" : m.profile.locked}`}>
                        <Emblem glyph={def.key} tier={b.rank} color={def.color} size={30} locked={!b.unlockedAt} />
                      </span>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <Link href="/shop" className="card lift flex items-center gap-3 p-4">
        <CoinIcon size={22} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{m.profile.rewardsTitle}</span>
          <span className="block text-xs text-zinc-500">{m.profile.rewardsBody}</span>
        </span>
        <ChevronRight className="h-4 w-4 text-zinc-500" />
      </Link>

      <Settings
        data={data}
        onSaved={(user) => {
          setData({ ...data, user });
          setAccountUser(user);
        }}
      />

      <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-200">{data.user.displayName}</p>
          <p className="truncate text-xs text-zinc-500">{data.user.email}</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={logout}>
          <LogOut className="h-4 w-4" /> {m.profile.signOut}
        </button>
      </section>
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

function Heatmap({ days }: { days: ProfileData["heatmap"] }) {
  const { m, fmt } = useI18n();
  // Pad the start so columns are calendar weeks (Mon..Sun).
  const first = new Date(`${days[0]!.date}T00:00:00Z`).getUTCDay();
  const pad = (first + 6) % 7;
  const cells = [...Array.from({ length: pad }, () => null), ...days];
  const weeks: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return (
    <div className="grid w-full max-w-md gap-1" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
      {weeks.map((week, wi) => (
        <div key={wi} className="grid gap-1">
          {week.map((d, di) =>
            d ? (
              <span
                key={d.date}
                style={{
                  background: d.rhythm ? RHYTHM_COLOR[d.rhythm] : HEAT[0],
                  animationDelay: `${wi * 25 + di * 6}ms`,
                }}
                title={`${fmt.weekdayDate(d.date)}: ${d.rhythm ? m.rhythm.legend[d.rhythm as keyof typeof m.rhythm.legend] : m.profile.noData}${d.outcome === "shielded" ? m.profile.shieldUsedSuffix : ""}`}
                className={`animate-dot-in aspect-square w-full rounded-sm ${d.outcome === "shielded" ? "border border-info" : ""}`}
              />
            ) : (
              <span key={`pad-${di}`} className="aspect-square w-full" />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

function Settings({ data, onSaved }: { data: ProfileData; onSaved: (u: ProfileData["user"]) => void }) {
  const [displayName, setDisplayName] = useState(data.user.displayName);
  const [timezone, setTimezone] = useState(data.user.timezone);
  const [dayResetHour, setDayResetHour] = useState(data.user.dayResetHour);
  const toast = useToast();
  const { m } = useI18n();

  async function saveLocale(locale: Locale) {
    try {
      const res = await api<{ user: ProfileData["user"] }>("/api/settings", {
        method: "PATCH",
        body: { locale },
      });
      onSaved(res.user);
      toast("info", messagesFor(locale).profile.languageSaved);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ user: ProfileData["user"] }>("/api/settings", { method: "PATCH", body: { displayName, timezone, dayResetHour } });
      onSaved(res.user);
      toast("info", m.common.settingsSaved);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-3">
      <h2 className="eyebrow sm:col-span-3">{m.profile.settings}</h2>
      <div className="flex flex-col gap-1 sm:col-span-3">
        <LanguagePicker onChange={saveLocale} className="sm:max-w-sm" />
        <span className="text-[11px] text-zinc-500">{m.profile.languageHint}</span>
      </div>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.profile.name}
        <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.profile.timezone}
        <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Saigon" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.profile.dayStarts}
        <WheelPicker rows={3} ariaLabel={m.profile.dayStarts} value={dayResetHour} options={DAY_HOURS} onChange={setDayResetHour} />
      </label>
      <button className="btn btn-primary self-start sm:col-span-3 sm:justify-self-start">{m.profile.saveSettings}</button>
    </form>
  );
}
