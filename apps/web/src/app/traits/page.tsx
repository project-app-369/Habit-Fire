"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { TRAIT_WEEK_TARGET, appearanceCaption, getTrait, tierName, traitName, traitShort } from "@habit-fire/core";
import { CalendarDays, Check, ChevronDown, Lock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented } from "@/components/ui/Segmented";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitEmblem } from "@/components/art/TraitIcon";
import { CoinIcon } from "@/components/art/Coin";
import { TraitRadar, COMPARE_STYLES, type RadarSeries } from "@/components/traits/TraitRadar";
import { MonthChips, MonthLegend, RadarLegend, TraitDeltas } from "@/components/traits/MonthCompare";
import { MonthBars } from "@/components/traits/MonthBars";
import { TrendBadge } from "@/components/traits/TrendBadge";
import { useToast } from "@/components/Toasts";
import { api, type TraitInfo, type TraitOverview } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useI18n } from "@/lib/i18n";
import { traitColor } from "@/lib/palette";

type RadarMode = "months" | "period" | "levels";
type Period = "30d" | "3m" | "6m" | "12m";
const PERIODS: Period[] = ["30d", "3m", "6m", "12m"];
const PERIOD_MONTHS: Record<Exclude<Period, "30d">, number> = { "3m": 3, "6m": 6, "12m": 12 };
/** Month chips show the most recent half year; older months feed the 1-year comparison. */
const CHIP_MONTHS = 6;

/** XP a trait earned in a month; the running month counts at its projected pace so it compares fairly. */
function monthXp(p: { xp: number; projected?: number }) {
  return Math.max(p.xp, p.projected ?? 0);
}

export default function TraitsPage() {
  const [data, setData] = useState<TraitOverview | null>(null);
  const [mode, setMode] = useState<RadarMode>("months");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [period, setPeriod] = useState<Period>("3m");
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();
  const { m, fmt } = useI18n();

  usePeek<TraitOverview>("/api/traits", setData);
  useEffect(() => {
    api<TraitOverview>("/api/traits")
      .then(setData)
      .catch((err: Error) => toast("error", err.message));
  }, [toast]);

  const allMonths = data?.months ?? [];
  const months = useMemo(() => allMonths.slice(-CHIP_MONTHS), [allMonths]);
  const currentMonth = months.at(-1) ?? "";
  // Default comparison: this month against the two before it.
  const selected = useMemo(() => picked ?? months.slice(-3), [picked, months]);
  const focusMonth = [...selected].sort().at(-1) ?? currentMonth;
  const againstMonth = [...selected].sort().at(-2) ?? null;

  /** trait -> month -> XP, with the running month at its projected pace. */
  const monthValues = useMemo(() => {
    const out: Record<string, Record<string, number>> = {};
    for (const t of data?.traits ?? []) out[t.key] = Object.fromEntries(t.months.map((p) => [p.month, monthXp(p)]));
    return out;
  }, [data]);

  /** trait -> XP in the chosen period (a) and the same-length period before it (b). */
  const periodValues = useMemo(() => {
    const out: Record<string, { a: number; b: number }> = {};
    for (const t of data?.traits ?? []) {
      if (period === "30d") {
        out[t.key] = { a: t.trend.last30, b: t.trend.prev30 };
        continue;
      }
      const n = PERIOD_MONTHS[period];
      const sum = (list: string[]) => list.reduce((acc, mo) => acc + (monthValues[t.key]?.[mo] ?? 0), 0);
      out[t.key] = { a: sum(allMonths.slice(-n)), b: sum(allMonths.slice(-2 * n, -n)) };
    }
    return out;
  }, [data, period, allMonths, monthValues]);

  const radar = useMemo((): RadarSeries[] | null => {
    if (!data) return null;
    if (mode === "levels") {
      const max = Math.max(5, ...data.traits.map((t) => t.level.level));
      return [{ key: "levels", values: data.traits.map((t) => t.level.level / max), main: true }];
    }
    if (mode === "period") {
      const max = Math.max(1, ...Object.values(periodValues).flatMap((v) => [v.a, v.b]));
      const scale = (v: number) => Math.sqrt(v / max);
      return [
        { key: "before", values: data.traits.map((t) => scale(periodValues[t.key]?.b ?? 0)), ...COMPARE_STYLES[0] },
        { key: "now", values: data.traits.map((t) => scale(periodValues[t.key]?.a ?? 0)), main: true },
      ];
    }
    // Square-root scale: one big trait no longer squashes the others into the centre.
    const max = Math.max(1, ...data.traits.flatMap((t) => selected.map((mo) => monthValues[t.key]?.[mo] ?? 0)));
    const scale = (v: number) => Math.sqrt(v / max);
    const newestFirst = [...selected].sort().reverse();
    return newestFirst
      .map((mo, i): RadarSeries => ({
        key: mo,
        values: data.traits.map((t) => scale(monthValues[t.key]?.[mo] ?? 0)),
        ...(i === 0 ? { main: true } : COMPARE_STYLES[Math.min(i - 1, COMPARE_STYLES.length - 1)]),
      }))
      .reverse();
  }, [data, mode, selected, monthValues, periodValues]);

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
  const rising = data.traits.filter((t) => t.trend.direction === "up" || t.trend.direction === "new").map((t) => traitShort(m, t.key));
  const easing = data.traits.filter((t) => t.trend.direction === "down").map((t) => traitShort(m, t.key));

  return (
    <AppShell
      actions={
        // Phones have no Streaks tab; it opens from here instead.
        <Link href="/streaks" className="shell-action sm:hidden" aria-label={m.nav.streaks} title={m.nav.streaks}>
          <CalendarDays className="h-5 w-5" />
        </Link>
      }
    >
      {started.length === 0 ? (
        <EmptyState
          glyph="radar"
          title={m.traitsPage.emptyTitle}
          action={
            <Link href="/habits" className="btn btn-primary">
              {m.traitsPage.addHabit}
            </Link>
          }
        >
          {m.traitsPage.emptyBody}
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
          <section className="card flex flex-col items-center gap-3 p-4 lg:sticky lg:top-4">
            <div className="flex w-full items-start justify-between gap-2">
              <div>
                <h2 className="eyebrow">{m.traitsPage.profile}</h2>
                <p className="mt-1 text-xs text-zinc-400">{appearanceCaption(m, data.appearance.stops)}</p>
                {data.chapter && (
                  <Link href="/journey" className="mt-1 block text-xs text-accent hover:underline">
                    {m.traitsPage.chapter(data.chapter.title)}
                  </Link>
                )}
              </div>
              <TrendBadge trend={data.overall} />
            </div>
            <TraitRadar series={radar} highlight={open} onSelect={(k) => setOpen(k)} />
            {mode === "months" && <MonthLegend selected={selected} current={currentMonth} />}
            {mode === "period" && (
              <RadarLegend
                items={[
                  { key: "now", label: m.traitsPage.periods[period].now, tag: period === "30d" ? undefined : m.traitsPage.paceTag },
                  { key: "before", label: m.traitsPage.periods[period].before, styleIndex: 0 },
                ]}
              />
            )}
            <Segmented
              ariaLabel={m.traitsPage.radarView}
              size="sm"
              className="w-full"
              value={mode}
              options={[
                { value: "months", label: m.traitsPage.byMonth },
                { value: "period", label: m.traitsPage.byPeriod },
                { value: "levels", label: m.traitsPage.levels },
              ]}
              onChange={setMode}
            />
            {mode === "months" && <MonthChips months={months} selected={selected} current={currentMonth} onChange={setPicked} />}
            {mode === "period" && (
              <Segmented
                label={<span className="text-[11px] text-zinc-500">{m.traitsPage.periodLabel}</span>}
                ariaLabel={m.traitsPage.periodLabel}
                size="sm"
                className="w-full"
                value={period}
                options={PERIODS.map((p) => ({ value: p, label: m.traitsPage.periods[p].short }))}
                onChange={setPeriod}
              />
            )}
            <p className="text-center text-[11px] text-zinc-500">
              {mode === "months" ? m.traitsPage.monthsNote : mode === "period" ? m.traitsPage.periodNote : m.traitsPage.levelsNote}
            </p>
            {mode === "months" && againstMonth && (
              <TraitDeltas
                title={m.traitsPage.versus(fmt.month(`${focusMonth}-01`), fmt.month(`${againstMonth}-01`))}
                values={Object.fromEntries(
                  Object.entries(monthValues).map(([k, v]) => [k, { a: v[focusMonth] ?? 0, b: v[againstMonth] ?? 0 }]),
                )}
              />
            )}
            {mode === "period" && Object.values(periodValues).every((v) => v.b === 0) && (
              <p className="text-center text-[11px] text-zinc-400">{m.traitsPage.noEarlierData(m.traitsPage.periods[period].before.toLowerCase())}</p>
            )}
            {mode === "period" && (
              <TraitDeltas title={m.traitsPage.versus(m.traitsPage.periods[period].now, m.traitsPage.periods[period].before.toLowerCase())} values={periodValues} />
            )}
            {mode === "levels" && (rising.length > 0 || easing.length > 0) && (
              <div className="grid w-full gap-1 border-t border-line pt-3 text-xs">
                {rising.length > 0 && (
                  <p className="text-zinc-300">
                    <span className="trend trend-up mr-1">{m.traitsPage.rising}</span>
                    {rising.join(", ")}
                  </p>
                )}
                {easing.length > 0 && (
                  <p className="text-zinc-300">
                    <span className="trend trend-down mr-1">{m.traitsPage.easing}</span>
                    {easing.join(", ")}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h2 className="eyebrow">{m.traitsPage.allTraits}</h2>
              <span className="text-[11px] text-zinc-500">{m.traitsPage.range(fmt.month(months[0]!), fmt.month(months.at(-1)!))}</span>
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
  const { m, fmt } = useI18n();
  const short = traitShort(m, t.key);
  const style = {
    "--meter-color": traitColor(def.key),
    "--trait": traitColor(def.key),
  } as CSSProperties;
  const thisMonth = t.months.at(-1)!;
  const lastMonth = t.months.at(-2);
  return (
    <li className="card overflow-hidden" style={style}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left sm:p-4">
        <TraitEmblem trait={t.key} tier={t.tier} size={48} locked={t.xp === 0} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-medium" style={{ color: "var(--trait)" }}>
              {traitName(m, t.key)}
              {t.inChapter && (
                <span className="ml-1.5 align-middle text-[10px] font-semibold uppercase tracking-wide text-accent">{m.traitsPage.chapterFocus}</span>
              )}
            </span>
            <TrendBadge trend={t.trend} compact />
          </div>
          <p className="text-[11px] text-zinc-500">
            {m.common.level(t.level.level)} · {tierName(m, t.tier)}
            {t.gated && <span className="text-coin"> · {m.traitsPage.atGate}</span>}
          </p>
          <div className="meter mt-1.5">
            <div className="bar-fill meter-fill" style={{ width: `${Math.round(t.level.progress * 100)}%` }} />
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="animate-fade grid gap-4 border-t border-line p-3 sm:grid-cols-2 sm:p-4">
          <p className="text-xs text-zinc-400 sm:col-span-2">{m.traits[t.key as keyof typeof m.traits]?.description}</p>

          <div className="flex flex-col gap-2">
            <h3 className="meta">{m.traitsPage.monthByMonth}</h3>
            <MonthBars months={t.months.slice(-CHIP_MONTHS)} color={traitColor(def.key)} />
            <p className="text-[11px] text-zinc-500">
              {m.traitsPage.thisMonth(thisMonth.xp)}
              {thisMonth.projected != null && thisMonth.projected > thisMonth.xp && m.traitsPage.onPace(thisMonth.projected)}
              {lastMonth && m.traitsPage.lastMonth(lastMonth.xp)}
            </p>
            <p className="text-[11px] text-zinc-500">{m.traitsPage.last30Line(t.trend.last30, t.trend.prev30)}</p>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <h3 className="meta">{m.traitsPage.weeklyStreak}</h3>
              <p className="mt-1 text-sm text-zinc-200">
                <span className="stat-value">{t.consistency.consistentWeeks}</span> {m.traitsPage.weeksInRow(t.consistency.consistentWeeks)}
                <span className="text-xs text-zinc-500">{m.traitsPage.best(t.consistency.longestConsistentWeeks)}</span>
              </p>
              <p className="text-[11px] text-zinc-500">
                {m.traitsPage.activeThisWeek(t.consistency.thisWeekDays, TRAIT_WEEK_TARGET, t.consistency.activeDays28)}
              </p>
            </div>

            {t.nextGate ? (
              <div className="rounded-lg border border-line p-2.5">
                <p className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-200">{m.traitsPage.next(tierName(m, t.nextGate.tier))}</span>
                  <span className="flex items-center gap-1 text-coin">
                    <CoinIcon size={12} /> {t.nextGate.rewardCoins}
                  </span>
                </p>
                <div className="mt-2 grid gap-1">
                  <GateStep met={t.nextGate.level.met} text={m.traitsPage.gateLevel(t.nextGate.level.need)} have={`${t.nextGate.level.have}`} />
                  <GateStep
                    met={t.nextGate.activeDays28.met}
                    text={m.traitsPage.gateDays(t.nextGate.activeDays28.need)}
                    have={`${t.nextGate.activeDays28.have}`}
                  />
                  <GateStep
                    met={t.nextGate.consistentWeeks.met}
                    text={m.traitsPage.gateWeeks(t.nextGate.consistentWeeks.need)}
                    have={`${t.nextGate.consistentWeeks.have}`}
                  />
                </div>
                {t.gated && <p className="mt-2 text-[11px] text-zinc-500">{m.traitsPage.gatedNote}</p>}
              </div>
            ) : (
              <p className="text-xs text-coin">{m.traitsPage.maxed}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <h3 className="meta">{m.traitsPage.evidence}</h3>
            {t.evidence.completions === 0 ? (
              <p className="mt-1 text-xs text-zinc-500">{m.traitsPage.noEvidence(short)}</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-zinc-200">
                  <span className="stat-value">{t.evidence.completions}</span> {m.traitsPage.actionsOn}{" "}
                  <span className="stat-value">{t.evidence.activeDays}</span> {m.traitsPage.daysWord}
                  {t.evidence.returns > 0 && <span className="text-xs text-zinc-500">{m.traitsPage.cameBack(t.evidence.returns)}</span>}
                  {t.evidence.minimumCompletions > 0 && (
                    <span className="text-xs text-zinc-500">{m.traitsPage.minimumKept(t.evidence.minimumCompletions)}</span>
                  )}
                </p>
                <ul className="mt-1.5 grid gap-1">
                  {t.evidence.recent.map((r, i) => (
                    <li key={`${r.date}-${i}`} className="flex items-center gap-2 text-xs text-zinc-400">
                      <span className="w-16 shrink-0 tabular-nums text-zinc-500">{fmt.dayMonth(r.date)}</span>
                      {r.icon && <ItemIcon icon={r.icon} className="text-sm" />}
                      <span className="min-w-0 flex-1 truncate text-zinc-300">{r.title}</span>
                      {r.isMinimum && <span className="text-zinc-500">{m.traitsPage.minimum}</span>}
                      <span className="shrink-0 tabular-nums text-[color:var(--trait)]">+{r.xp}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="sm:col-span-2">
            <h3 className="meta">{m.traitsPage.trainedBy}</h3>
            {t.trainedBy.length === 0 ? (
              <p className="mt-1 text-xs text-zinc-500">
                {m.traitsPage.nothingYet}{" "}
                <Link href="/habits" className="text-accent hover:underline">
                  {m.traitsPage.linkHabit}
                </Link>{" "}
                {m.traitsPage.toStart(short)}
              </p>
            ) : (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {t.trainedBy.map((x) => (
                  <li key={`${x.kind}:${x.id}`}>
                    <Link
                      href={x.kind === "habit" ? "/habits" : "/tasks"}
                      className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500"
                    >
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
