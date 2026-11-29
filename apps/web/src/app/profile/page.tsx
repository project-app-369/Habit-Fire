"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Flame as FlameIcon, Lock, LogOut } from "lucide-react";
import type { FlameStage } from "@habit-fire/core";
import { AppShell, ShellAction } from "@/components/AppShell";
import { Flame } from "@/components/Flame";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { GameArt, HERO_FOR, artEntry, attrKey, cinderKey, topAttribute } from "@/components/GameArt";
import { CountUp } from "@/components/motion";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";

const DAY_HOURS = numberOptions(numberRange(0, 23), (h) => `${String(h).padStart(2, "0")}:00`);

const STAGE_COLOR: Record<string, string> = {
  cold_ash: "#26272f",
  spark: "#7c2d12",
  ember: "#c2410c",
  blaze: "#ff6b2c",
  inferno: "#38bdf8",
};

export default function ProfilePage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const toast = useToast();

  useEffect(() => {
    api<ProfileData>("/api/profile").then(setData).catch((e) => toast("error", e.message));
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
  const lastStage = (data.heatmap.at(-1)?.stage ?? "cold_ash") as FlameStage;
  // Today already has a completion → the streak includes today (same as the Today screen).
  const streak = profile.currentStreak + ((data.heatmap.at(-1)?.ratio ?? 0) > 0 ? 1 : 0);
  const mainAttr = topAttribute(profile.attributeXp);
  const hero = artEntry(HERO_FOR[mainAttr]);

  return (
    <AppShell
      actions={
        <ShellAction onClick={logout}>
          <LogOut /> Sign out
        </ShellAction>
      }
    >
      <section className="card grid grid-cols-[auto_1fr] items-center gap-4 p-4 sm:gap-5 sm:p-5">
        <div className="relative h-[120px] w-[120px]">
          <div className="absolute inset-x-3 bottom-1 h-6 rounded-full bg-ember/20 blur-lg" aria-hidden />
          <GameArt name={HERO_FOR[mainAttr]} size={120} className="relative" priority alt={hero?.name} />
          <div className="absolute -bottom-1 -right-3 h-14 w-14">
            <GameArt name={cinderKey(profile.flameSkin.key)} size={56} />
          </div>
          <div className="absolute -left-2 -top-1 rounded-full border border-slag bg-zinc-800/90 p-0.5">
            <Flame stage={lastStage} skin={profile.flameSkin.key} size={32} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="truncate text-sm font-semibold text-zinc-200">{data.user.displayName}</p>
          <p className="font-display -mt-1 flex items-center gap-1.5 text-xl font-bold">
            <GameArt name="item_xp_crystal" size={24} /> Level {profile.level.level}
          </p>
          <p className="-mt-1 text-xs text-zinc-400">
            <span className="font-semibold text-ember">{hero?.name}</span> · {hero?.description}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-obsidian">
            <div className="bar-fill h-full bg-gradient-to-r from-ember to-gold" style={{ width: `${Math.round(profile.level.progress * 100)}%` }} />
          </div>
          <p className="text-xs text-zinc-400">
            {profile.totalXp} XP total · {profile.level.nextLevelXp - profile.level.currentLevelXp} XP to next level
          </p>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="flex items-center gap-1">
              <FlameIcon className="h-4 w-4 text-ember" /> {streak}d <span className="text-xs text-zinc-500">(best {Math.max(profile.longestStreak, streak)}d)</span>
            </span>
            <span className="flex items-center gap-1" title="Sparks">
              <GameArt name="item_spark" size={22} /> {profile.sparksBalance}
            </span>
            <span className="flex items-center gap-1" title="Streak shields">
              <GameArt name="item_streak_shield" size={22} /> {profile.streakShields}
            </span>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2">
        <div className="card flex flex-col items-center gap-2 p-4">
          <h2 className="self-start text-xs font-semibold uppercase tracking-wider text-zinc-400">Attributes</h2>
          <Radar values={profile.attributeXp} />
          <ul className="grid w-full grid-cols-4 gap-1 text-center text-[10px] uppercase tracking-wider text-zinc-500">
            {(["vitality", "focus", "craft", "mind"] as const).map((k) => (
              <li key={k} className={`flex flex-col items-center gap-0.5 rounded-lg py-1 ${k === mainAttr ? "bg-ember/10 text-ember" : ""}`}>
                <GameArt name={HERO_FOR[k]} size={44} />
                <span className="flex items-center gap-0.5">
                  <GameArt name={attrKey(k)} size={14} />
                  {k}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card grid grid-cols-2 gap-3 p-4 text-sm">
          <h2 className="col-span-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">Lifetime</h2>
          <Metric label="Habit completions" value={stats.totalHabitCompletions} />
          <Metric label="Tasks completed" value={stats.totalTasksCompleted} />
          <Metric label="Perfect days" value={stats.infernoDays} />
          <Metric label="Quests completed" value={stats.questsCompleted} />
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Flame history · last 12 weeks
          <a href="/streaks" className="normal-case tracking-normal text-ember hover:underline">Explore streaks →</a>
        </h2>
        <Heatmap days={data.heatmap} />
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
          {Object.entries(STAGE_COLOR).map(([stage, color]) => (
            <span key={stage} className="flex items-center gap-1 capitalize">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} /> {stage.replace("_", " ")}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-inferno" /> shield used
          </span>
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          <GameArt name="item_trophy" size={20} /> Achievements · {data.achievements.filter((a) => a.unlockedAt).length}/{data.achievements.length}
        </h2>
        <ul className="stagger grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {data.achievements.map((a) => (
            <li key={a.key} className={`lift flex items-center gap-3 rounded-lg border border-slag p-3 ${a.unlockedAt ? "" : "opacity-45"}`}>
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${a.unlockedAt ? "bg-gold/10" : "bg-obsidian text-zinc-600"}`}>
                {a.unlockedAt ? <GameArt name="item_trophy" size={40} /> : <Lock className="h-4 w-4" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{a.name}</span>
                <span className="block text-xs text-zinc-500">
                  {a.description} · +{a.rewardSparks} ✦
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <Settings data={data} onSaved={(user) => setData({ ...data, user })} />
    </AppShell>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="font-display text-2xl font-bold"><CountUp value={value} /></p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function Radar({ values }: { values: Record<"vitality" | "focus" | "craft" | "mind", number> }) {
  const keys = ["vitality", "focus", "craft", "mind"] as const;
  const max = Math.max(100, ...keys.map((k) => values[k]));
  const c = 80;
  const r = 60;
  const point = (i: number, scale: number) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 2;
    return [c + Math.cos(angle) * r * scale, c + Math.sin(angle) * r * scale] as const;
  };
  const poly = keys.map((k, i) => point(i, values[k] / max).join(",")).join(" ");
  return (
    <svg viewBox="-30 -10 220 180" className="h-48 w-56" role="img" aria-label="Attribute radar">
      {[0.33, 0.66, 1].map((s) => (
        <polygon key={s} points={keys.map((_, i) => point(i, s).join(",")).join(" ")} fill="none" stroke="#262936" />
      ))}
      <polygon points={poly} fill="#ff6b2c33" stroke="#ff6b2c" strokeWidth={2} className="animate-dot-in" style={{ transformOrigin: "80px 80px" }} />
      {keys.map((k, i) => {
        const [x, y] = point(i, 1.28);
        return (
          <text key={k} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill="#a1a1aa" className="capitalize">
            {k} {values[k]}
          </text>
        );
      })}
    </svg>
  );
}

function Heatmap({ days }: { days: ProfileData["heatmap"] }) {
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
                style={{ background: d.stage ? STAGE_COLOR[d.stage] : "#16171d", animationDelay: `${wi * 25 + di * 6}ms` }}
                title={`${d.date}: ${d.stage ? d.stage.replace("_", " ") : "no data"}${d.outcome === "shielded" ? " (shield used)" : ""}`}
                className={`animate-dot-in aspect-square w-full rounded-sm ${d.outcome === "shielded" ? "border border-inferno" : ""}`}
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

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ user: ProfileData["user"] }>("/api/settings", { method: "PATCH", body: { displayName, timezone, dayResetHour } });
      onSaved(res.user);
      toast("info", "Settings saved");
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 sm:col-span-3">Settings</h2>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        Name
        <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        Timezone
        <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Saigon" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        New day starts at
        <WheelPicker rows={3} ariaLabel="New day starts at" value={dayResetHour} options={DAY_HOURS} onChange={setDayResetHour} />
      </label>
      <button className="btn btn-primary self-start sm:col-span-3 sm:justify-self-start">Save settings</button>
    </form>
  );
}
