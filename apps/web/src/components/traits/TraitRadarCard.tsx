"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TraitRadar, COMPARE_STYLES, type RadarSeries } from "./TraitRadar";
import { MonthChips, MonthLegend, RadarLegend, TraitDeltas } from "./MonthCompare";
import { TrendBadge } from "./TrendBadge";
import { TraitStatsSheet } from "./TraitStatsSheet";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/Toasts";
import { api, type TraitOverview } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataRev } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";

type RadarMode = "months" | "period";
type Period = "30d" | "3m" | "6m" | "12m";
const PERIODS: Period[] = ["30d", "3m", "6m", "12m"];
const PERIOD_MONTHS: Record<Exclude<Period, "30d">, number> = { "3m": 3, "6m": 6, "12m": 12 };
/** Month chips show the most recent half year; older months feed the 1-year comparison. */
const CHIP_MONTHS = 6;

/** XP a trait earned in a month; the running month counts at its projected pace so it compares fairly. */
function monthXp(p: { xp: number; projected?: number }) {
  return Math.max(p.xp, p.projected ?? 0);
}

/**
 * Trait radar for the Minimalism profile. Same maths and drawing as the full edition's Traits
 * page (month-by-month and period comparison, square-root scale), without levels or coins.
 */
export function TraitRadarCard() {
  const [data, setData] = useState<TraitOverview | null>(null);
  const [mode, setMode] = useState<RadarMode>("months");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [period, setPeriod] = useState<Period>("3m");
  const [statsFor, setStatsFor] = useState<string | null>(null);
  const toast = useToast();
  const { m, fmt } = useI18n();

  const rev = useDataRev();
  usePeek<TraitOverview>("/api/traits", setData);
  useEffect(() => {
    api<TraitOverview>("/api/traits")
      .then(setData)
      .catch((err: Error) => toast("error", err.message));
  }, [toast, rev]);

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

  if (!data || !radar) return <div className="skeleton h-72" />;

  const started = data.traits.some((t) => t.xp > 0);

  return (
    <section className="card flex flex-col items-center gap-3 p-4">
      <div className="flex w-full items-start justify-between gap-2">
        <h2 className="eyebrow">{m.traitsPage.profile}</h2>
        {started && <TrendBadge trend={data.overall} />}
      </div>
      {!started ? (
        <>
          <TraitRadar series={radar} />
          <Link href="/habits" className="btn btn-primary">
            {m.traitsPage.addHabit}
          </Link>
        </>
      ) : (
        <>
          <TraitRadar series={radar} highlight={statsFor} onSelect={setStatsFor} />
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
          <p className="mx-auto max-w-xl text-center text-[11px] text-zinc-500">{mode === "months" ? m.traitsPage.monthsNote : m.traitsPage.periodNote}</p>
          {mode === "months" && againstMonth && (
            <TraitDeltas
              title={m.traitsPage.versus(fmt.month(`${focusMonth}-01`), fmt.month(`${againstMonth}-01`))}
              values={Object.fromEntries(Object.entries(monthValues).map(([k, v]) => [k, { a: v[focusMonth] ?? 0, b: v[againstMonth] ?? 0 }]))}
            />
          )}
          {mode === "period" && Object.values(periodValues).every((v) => v.b === 0) && (
            <p className="text-center text-[11px] text-zinc-400">{m.traitsPage.noEarlierData(m.traitsPage.periods[period].before.toLowerCase())}</p>
          )}
          {mode === "period" && (
            <TraitDeltas title={m.traitsPage.versus(m.traitsPage.periods[period].now, m.traitsPage.periods[period].before.toLowerCase())} values={periodValues} />
          )}
        </>
      )}
      <TraitStatsSheet trait={data.traits.find((t) => t.key === statsFor) ?? null} onClose={() => setStatsFor(null)} />
    </section>
  );
}
