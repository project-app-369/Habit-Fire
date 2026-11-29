"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { getTrait } from "@habit-fire/core";
import { Check, ChevronDown, Lock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented } from "@/components/ui/Segmented";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitEmblem } from "@/components/art/TraitIcon";
import { CoinIcon } from "@/components/art/Coin";
import { TraitRadar } from "@/components/traits/TraitRadar";
import { MonthBars, monthShort } from "@/components/traits/MonthBars";
import { TrendBadge } from "@/components/traits/TrendBadge";
import { useToast } from "@/components/Toasts";
import { api, type TraitInfo, type TraitOverview } from "@/lib/api";

type RadarMode = "recent" | "levels";

export default function TraitsPage() {
  const [data, setData] = useState<TraitOverview | null>(null);
  const [mode, setMode] = useState<RadarMode>("recent");
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    api<TraitOverview>("/api/traits")
      .then(setData)
      .catch((err: Error) => toast("error", err.message));
  }, [toast]);

  const radar = useMemo(() => {
    if (!data) return null;
    if (mode === "levels") {
      const max = Math.max(5, ...data.traits.map((t) => t.level.level));
      return { current: data.traits.map((t) => t.level.level / max), previous: undefined };
    }
    const max = Math.max(1, ...data.traits.flatMap((t) => [t.trend.last30, t.trend.prev30]));
    return { current: data.traits.map((t) => t.trend.last30 / max), previous: data.traits.map((t) => t.trend.prev30 / max) };
  }, [data, mode]);

  if (!data || !radar) {
    return (
      <AppShell>
        <div className="skeleton h-72" />
        <div className="skeleton h-40" />
      </AppShell>
    );
  }

  const started = data.traits.filter((t) => t.xp > 0);
  const sorted = [...data.traits].sort((a, b) => b.trend.last30 - a.trend.last30 || b.xp - a.xp);
  const rising = data.traits.filter((t) => t.trend.direction === "up" || t.trend.direction === "new").map((t) => getTrait(t.key)!.short);
  const easing = data.traits.filter((t) => t.trend.direction === "down").map((t) => getTrait(t.key)!.short);

  return (
    <AppShell>
      {started.length === 0 ? (
        <EmptyState glyph="radar" title="Your traits start here" action={<Link href="/habits" className="btn btn-primary">Add a habit</Link>}>
          Link habits and tasks to traits like Fitness, Focus or Knowledge. Every completion adds XP to them, and this page shows how each one grows month by month.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
          <section className="card flex flex-col items-center gap-3 p-4 lg:sticky lg:top-4">
            <div className="flex w-full items-start justify-between gap-2">
              <div>
                <h2 className="eyebrow">Trait profile</h2>
                <p className="mt-1 text-xs text-zinc-400">{data.appearance.caption}</p>
                {data.chapter && (
                  <Link href="/journey" className="mt-1 block text-xs text-accent hover:underline">
                    Chapter: {data.chapter.title}
                  </Link>
                )}
              </div>
              <TrendBadge trend={data.overall} />
            </div>
            <TraitRadar current={radar.current} previous={radar.previous} highlight={open} onSelect={(k) => setOpen(k)} />
            <Segmented
              ariaLabel="Radar view"
              size="sm"
              className="w-full"
              value={mode}
              options={[
                { value: "recent", label: "Last 30 days" },
                { value: "levels", label: "Levels" },
              ]}
              onChange={setMode}
            />
            <p className="text-center text-[11px] text-zinc-500">
              {mode === "recent" ? "Filled: XP in the last 30 days. Dashed: the 30 days before." : "Each trait's level, scaled to your highest."}
            </p>
            {(rising.length > 0 || easing.length > 0) && (
              <div className="grid w-full gap-1 border-t border-line pt-3 text-xs">
                {rising.length > 0 && (
                  <p className="text-zinc-300">
                    <span className="trend trend-up mr-1">Rising</span>
                    {rising.join(", ")}
                  </p>
                )}
                {easing.length > 0 && (
                  <p className="text-zinc-300">
                    <span className="trend trend-down mr-1">Easing</span>
                    {easing.join(", ")}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h2 className="eyebrow">All traits</h2>
              <span className="text-[11px] text-zinc-500">
                {monthShort(data.months[0]!)} to {monthShort(data.months.at(-1)!)}
              </span>
            </div>
            <ul className="stagger flex flex-col gap-2">
              {sorted.map((t) => (
                <TraitCard key={t.key} trait={t} open={open === t.key} onToggle={() => setOpen(open === t.key ? null : t.key)} />
              ))}
            </ul>
          </section>
        </div>
      )}
    </AppShell>
  );
}

function TraitCard({ trait: t, open, onToggle }: { trait: TraitInfo; open: boolean; onToggle: () => void }) {
  const def = getTrait(t.key)!;
  const style = { "--meter-color": def.color, "--trait": def.color } as CSSProperties;
  const thisMonth = t.months.at(-1)!;
  const lastMonth = t.months.at(-2);
  return (
    <li className="card overflow-hidden" style={style}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left sm:p-4">
        <TraitEmblem trait={t.key} tier={t.tier} size={48} locked={t.xp === 0} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-medium text-zinc-100">
              {def.name}
              {t.inChapter && <span className="ml-1.5 align-middle text-[10px] font-semibold uppercase tracking-wide text-accent">Chapter focus</span>}
            </span>
            <TrendBadge trend={t.trend} compact />
          </div>
          <p className="text-[11px] text-zinc-500">
            Level {t.level.level} · {t.tierName}
            {t.gated && <span className="text-coin"> · at evolution gate</span>}
          </p>
          <div className="meter mt-1.5">
            <div className="bar-fill meter-fill" style={{ width: `${Math.round(t.level.progress * 100)}%` }} />
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="animate-fade grid gap-4 border-t border-line p-3 sm:grid-cols-2 sm:p-4">
          <p className="text-xs text-zinc-400 sm:col-span-2">{def.description}</p>

          <div className="flex flex-col gap-2">
            <h3 className="meta">Month by month</h3>
            <MonthBars months={t.months} color={def.color} />
            <p className="text-[11px] text-zinc-500">
              {thisMonth.xp} XP this month
              {thisMonth.projected != null && thisMonth.projected > thisMonth.xp && ` (on pace for ${thisMonth.projected})`}
              {lastMonth && ` · ${lastMonth.xp} last month`}
            </p>
            <p className="text-[11px] text-zinc-500">
              Last 30 days: {t.trend.last30} XP · before: {t.trend.prev30} XP
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <h3 className="meta">Weekly streak</h3>
              <p className="mt-1 text-sm text-zinc-200">
                <span className="stat-value">{t.consistency.consistentWeeks}</span> week{t.consistency.consistentWeeks === 1 ? "" : "s"} in a row
                <span className="text-xs text-zinc-500"> · best {t.consistency.longestConsistentWeeks}</span>
              </p>
              <p className="text-[11px] text-zinc-500">
                {t.consistency.thisWeekDays}/2 active days this week · {t.consistency.activeDays28} of the last 28 days
              </p>
            </div>

            {t.nextGate ? (
              <div className="rounded-lg border border-line p-2.5">
                <p className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-200">Next: {t.nextGate.name}</span>
                  <span className="flex items-center gap-1 text-coin">
                    <CoinIcon size={12} /> {t.nextGate.rewardCoins}
                  </span>
                </p>
                <div className="mt-2 grid gap-1">
                  <GateStep met={t.nextGate.level.met} text={`Level ${t.nextGate.level.need}`} have={`${t.nextGate.level.have}`} />
                  <GateStep met={t.nextGate.activeDays28.met} text={`${t.nextGate.activeDays28.need} active days in 28`} have={`${t.nextGate.activeDays28.have}`} />
                  <GateStep met={t.nextGate.consistentWeeks.met} text={`${t.nextGate.consistentWeeks.need} steady week${t.nextGate.consistentWeeks.need === 1 ? "" : "s"} in a row`} have={`${t.nextGate.consistentWeeks.have}`} />
                </div>
                {t.gated && <p className="mt-2 text-[11px] text-zinc-500">Your XP keeps counting. The level unlocks as soon as the gate is met.</p>}
              </div>
            ) : (
              <p className="text-xs text-coin">Fully evolved. Master tier reached.</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <h3 className="meta">Evidence</h3>
            {t.evidence.completions === 0 ? (
              <p className="mt-1 text-xs text-zinc-500">No actions yet. Your first completion that trains {def.short} will show here.</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-zinc-200">
                  <span className="stat-value">{t.evidence.completions}</span> actions on <span className="stat-value">{t.evidence.activeDays}</span> days
                  {t.evidence.returns > 0 && (
                    <span className="text-xs text-zinc-500">
                      {" "}
                      · came back {t.evidence.returns} time{t.evidence.returns === 1 ? "" : "s"} after a week away
                    </span>
                  )}
                  {t.evidence.minimumCompletions > 0 && <span className="text-xs text-zinc-500"> · {t.evidence.minimumCompletions} minimum days kept it alive</span>}
                </p>
                <ul className="mt-1.5 grid gap-1">
                  {t.evidence.recent.map((r, i) => (
                    <li key={`${r.date}-${i}`} className="flex items-center gap-2 text-xs text-zinc-400">
                      <span className="w-12 shrink-0 tabular-nums text-zinc-500">{r.date.slice(5)}</span>
                      {r.icon && <ItemIcon icon={r.icon} className="text-sm" />}
                      <span className="min-w-0 flex-1 truncate text-zinc-300">{r.title}</span>
                      {r.isMinimum && <span className="text-zinc-500">minimum</span>}
                      <span className="shrink-0 tabular-nums text-[color:var(--trait)]">+{r.xp}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="sm:col-span-2">
            <h3 className="meta">Trained by</h3>
            {t.trainedBy.length === 0 ? (
              <p className="mt-1 text-xs text-zinc-500">
                Nothing yet. <Link href="/habits" className="text-accent hover:underline">Link a habit</Link> to start training {def.short}.
              </p>
            ) : (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {t.trainedBy.map((x) => (
                  <li key={`${x.kind}:${x.id}`}>
                    <Link href={x.kind === "habit" ? "/habits" : "/tasks"} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500">
                      {x.icon && <ItemIcon icon={x.icon} className="text-sm" />}
                      {x.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function GateStep({ met, text, have }: { met: boolean; text: string; have: string }) {
  return (
    <span className="gate-step" data-met={met}>
      {met ? <Check className="h-3.5 w-3.5 text-[color:var(--trait)]" /> : <Lock className="h-3.5 w-3.5 text-zinc-600" />}
      <span className="flex-1">{text}</span>
      <span className="tabular-nums text-zinc-500">{have}</span>
    </span>
  );
}
