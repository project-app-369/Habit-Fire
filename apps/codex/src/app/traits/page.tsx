"use client";
import { PageLoadState } from "@/components/ui/PageLoadState";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useTraitCatalog } from "@/components/traits/TraitCatalog";
import { Check, ChevronDown, Flame, Lock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented } from "@/components/ui/Segmented";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitEmblem } from "@/components/art/TraitIcon";
import { CoinIcon } from "@/components/art/Coin";
import { TraitRadar } from "@/components/traits/TraitRadar";
import { CharacterProfile } from "@/components/ascend/CharacterProfile";
import { MonthBars, monthShort } from "@/components/traits/MonthBars";
import { TrendBadge } from "@/components/traits/TrendBadge";
import { useToast } from "@/components/Toasts";
import { api, type TraitInfo, type TraitOverview } from "@/lib/api";
type RadarMode = "months" | "recent" | "3m" | "6m" | "1y" | "levels";
const SPAN_MONTHS: Partial<Record<RadarMode, number>> = {
  "3m": 3,
  "6m": 6,
  "1y": 12,
};
/** XP per trait over the last `span` months (current month included) and the `span` months before. */
function spanTotals(traits: TraitInfo[], span: number) {
  return traits.map((t) => {
    const xp = t.history.map((m) => m.xp);
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    return {
      key: t.key,
      current: sum(xp.slice(-span)),
      previous: sum(xp.slice(-2 * span, -span)),
    };
  });
}
export default function TraitsPage() {
  const { t: tx, localeTag } = useLocale();
  const { getTrait } = useTraitCatalog();
  const [loadError, setLoadError] = useState("");
  const [data, setData] = useState<TraitOverview | null>(null);
  const [mode, setMode] = useState<RadarMode>("months");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [comparedMonth, setComparedMonth] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();
  const month = selectedMonth ?? data?.months.at(-1) ?? "";
  const previousMonth = comparedMonth ?? data?.months.at(-2) ?? "";
  const monthLabel = (value: string) =>
    new Date(`${value}-01T12:00:00`).toLocaleDateString(localeTag, {
      month: "short",
      year: "numeric",
    });
  useEffect(() => {
    api<TraitOverview>("/api/traits")
      .then(setData)
      .catch((e: Error) => {
        setLoadError(e.message);
        toast("error", e.message);
      });
  }, [toast]);
  const radar = useMemo(() => {
    if (!data) return null;
    if (mode === "levels") {
      const max = Math.max(5, ...data.traits.map((t) => t.level.level));
      return {
        current: data.traits.map((t) => t.level.level / max),
        previous: undefined,
      };
    }
    const span = SPAN_MONTHS[mode];
    if (span) {
      const totals = spanTotals(data.traits, span);
      const max = Math.max(
        1,
        ...totals.flatMap((t) => [t.current, t.previous]),
      );
      return {
        current: totals.map((t) => t.current / max),
        previous: totals.map((t) => t.previous / max),
      };
    }
    if (mode === "months") {
      const current = data.traits.map(
        (t) => t.months.find((m) => m.month === month)?.xp ?? 0,
      );
      const previous = data.traits.map(
        (t) => t.months.find((m) => m.month === previousMonth)?.xp ?? 0,
      );
      const max = Math.max(1, ...current, ...previous);
      return {
        current: current.map((v) => v / max),
        previous: previous.map((v) => v / max),
      };
    }
    const max = Math.max(
      1,
      ...data.traits.flatMap((t) => [t.trend.last30, t.trend.prev30]),
    );
    return {
      current: data.traits.map((t) => t.trend.last30 / max),
      previous: data.traits.map((t) => t.trend.prev30 / max),
    };
  }, [data, mode, month, previousMonth]);
  if (!data || !radar) {
    return (
      <AppShell>
        <PageLoadState error={loadError} variant="traits" />
      </AppShell>
    );
  }
  const sorted = [...data.traits].sort(
    (a, b) => b.trend.last30 - a.trend.last30 || b.xp - a.xp,
  );
  const span = SPAN_MONTHS[mode];
  const totals = span ? spanTotals(data.traits, span) : [];
  const rising = span
    ? totals
        .filter((t) => t.current > t.previous * 1.1 && t.current > 0)
        .map((t) => getTrait(t.key)!.short)
    : data.traits
        .filter(
          (t) => t.trend.direction === "up" || t.trend.direction === "new",
        )
        .map((t) => getTrait(t.key)!.short);
  const easing = span
    ? totals
        .filter((t) => t.current < t.previous * 0.9)
        .map((t) => getTrait(t.key)!.short)
    : data.traits
        .filter((t) => t.trend.direction === "down")
        .map((t) => getTrait(t.key)!.short);
  return (
    <AppShell>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <section className="card ascend-trait-profile flex flex-col items-center gap-3 p-4 lg:sticky lg:top-4">
          <CharacterProfile dominantTrait={data.appearance.stops[0]?.trait} />
          <div className="trait-profile-intro flex w-full items-start justify-between gap-2">
            <div>
              <h2 className="eyebrow">
                <LocaleText text={"Trait profile"} />
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                {data.appearance.stops.length
                  ? `${tx("Shaped by")} ${data.appearance.stops
                      .slice(0, 2)
                      .map((s) => tx(getTrait(s.trait)!.short))
                      .join(tx(" and "))}`
                  : tx("Complete habits to colour your space")}
              </p>
            </div>
            {mode === "recent" && <TrendBadge trend={data.overall} />}
          </div>
          <TraitRadar
            definitions={data.traits.map((t) => getTrait(t.key)!)}
            current={radar.current}
            previous={radar.previous}
            highlight={open}
            onSelect={(k) => setOpen(k)}
          />
          {open && (
            <div
              className="w-full rounded-xl border border-line p-3 text-xs"
              aria-live="polite"
            >
              <p className="font-medium text-zinc-100">
                {getTrait(open)?.name}
              </p>
              <p className="mt-1 text-zinc-400">
                {monthLabel(month)}:{" "}
                {data.traits
                  .find((t) => t.key === open)
                  ?.months.find((m) => m.month === month)?.xp ?? 0}{" "}
                <LocaleText text={"XP \u00B7 "} />
                {monthLabel(previousMonth)}:{" "}
                {data.traits
                  .find((t) => t.key === open)
                  ?.months.find((m) => m.month === previousMonth)?.xp ?? 0}{" "}
                <LocaleText text={"XP"} />
              </p>
              <a
                href={`#trait-${open}`}
                className="mt-2 inline-flex min-h-11 items-center text-accent"
              >
                <LocaleText
                  text={
                    "Xem b\u1EB1ng ch\u1EE9ng h\u00E0nh \u0111\u1ED9ng \u2192"
                  }
                />
              </a>
            </div>
          )}
          <Segmented
            ariaLabel={tx("Radar view")}
            size="sm"
            className="w-full"
            value={mode}
            options={[
              { value: "months", label: "Theo tháng" },
              { value: "recent", label: "Last 30 days" },
              { value: "3m", label: "3 months" },
              { value: "6m", label: "6 months" },
              { value: "1y", label: "1 year" },
              { value: "levels", label: "Levels" },
            ]}
            onChange={setMode}
          />
          {mode === "months" && (
            <div className="grid w-full grid-cols-2 gap-3">
              <label className="journey-field">
                <LocaleText text={"Th\u00E1ng hi\u1EC7n t\u1EA1i"} />
                <select
                  className="input"
                  value={month}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                >
                  {data.months.map((m) => (
                    <option key={m} value={m}>
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="journey-field">
                <LocaleText text={"So s\u00E1nh v\u1EDBi"} />
                <select
                  className="input"
                  value={previousMonth}
                  onChange={(e) => setComparedMonth(e.target.value)}
                >
                  {data.months.map((m) => (
                    <option key={m} value={m}>
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <p className="text-center text-[11px] text-zinc-500">
            {mode === "months"
              ? tx(
                  "Filled: {current}. Dashed: {previous}. Same XP scale; the current month is partial.",
                  {
                    current: monthLabel(month),
                    previous: monthLabel(previousMonth),
                  },
                )
              : mode === "recent"
                ? tx(
                    "Filled: XP in the last 30 days. Dashed: the 30 days before.",
                  )
                : span
                  ? tx(
                      "Filled: XP in the last {count} months (this month so far). Dashed: the {count} months before.",
                      { count: String(span) },
                    )
                  : tx("Each trait's level, scaled to your highest.")}
          </p>
          {(mode === "recent" || !!span) &&
            (rising.length > 0 || easing.length > 0) && (
              <div className="grid w-full gap-1 border-t border-line pt-3 text-xs">
                {rising.length > 0 && (
                  <p className="text-zinc-300">
                    <span className="trend trend-up mr-1">
                      <LocaleText text={"Rising"} />
                    </span>
                    {rising.map((name) => tx(name)).join(", ")}
                  </p>
                )}
                {easing.length > 0 && (
                  <p className="text-zinc-300">
                    <span className="trend trend-down mr-1">
                      <LocaleText text={"Easing"} />
                    </span>
                    {easing.map((name) => tx(name)).join(", ")}
                  </p>
                )}
              </div>
            )}
          <Link href="/streaks" className="traits-streaks-link">
            <Flame size={16} aria-hidden />
            <span className="flex-1">
              <LocaleText text={"Streaks & day history"} />
            </span>
            <span aria-hidden>→</span>
          </Link>
        </section>

        <section className="flex flex-col gap-2">
          <section className="card p-4">
            <h2 className="eyebrow">
              <LocaleText
                text={"So s\u00E1nh c\u00E1c th\u00E1ng g\u1EA7n nh\u1EA5t"}
              />
            </h2>
            <p className="my-3 text-xs text-zinc-400">
              <LocaleText
                text={
                  "XP th\u1EF1c nh\u1EADn theo th\u00E1ng. Th\u00E1ng hi\u1EC7n t\u1EA1i ch\u1EC9 t\u00EDnh \u0111\u1EBFn h\u00F4m nay."
                }
              />
            </p>
            <MonthBars
              months={data.months.map((m) => ({
                month: m,
                xp: data.traits.reduce(
                  (sum, t) =>
                    sum + (t.months.find((p) => p.month === m)?.xp ?? 0),
                  0,
                ),
              }))}
              color="var(--accent)"
              height={80}
            />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">
                  <LocaleText
                    text={
                      "XP t\u1EEBng trait trong hai th\u00E1ng \u0111\u01B0\u1EE3c ch\u1ECDn"
                    }
                  />
                </caption>
                <thead>
                  <tr className="border-b border-line text-zinc-400">
                    <th className="py-2">
                      <LocaleText text={"Trait"} />
                    </th>
                    <th className="px-1 text-right">{monthLabel(month)}</th>
                    <th className="px-1 text-right">
                      {monthLabel(previousMonth)}
                    </th>
                    <th className="text-right">
                      <LocaleText text={"\u0394 XP"} />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.traits.map((t) => {
                    const current =
                      t.months.find((m) => m.month === month)?.xp ?? 0;
                    const before =
                      t.months.find((m) => m.month === previousMonth)?.xp ?? 0;
                    return (
                      <tr key={t.key} className="border-b border-line/50">
                        <th scope="row" className="py-2 font-normal">
                          {<LocaleText text={tx(getTrait(t.key)!.short)} />}
                        </th>
                        <td className="px-1 text-right tabular-nums">
                          {current}
                        </td>
                        <td className="px-1 text-right tabular-nums text-zinc-400">
                          {before}
                        </td>
                        <td className="text-right tabular-nums">
                          {current - before > 0 ? "+" : ""}
                          {current - before}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <div className="flex items-baseline justify-between">
            <h2 className="eyebrow">
              <LocaleText text={"All traits"} />
            </h2>
            <span className="text-[11px] text-zinc-500">
              {tx(monthShort(data.months[0]!))}
              <LocaleText text={" to "} />
              {tx(monthShort(data.months.at(-1)!))}
            </span>
          </div>
          <ul className="stagger flex flex-col gap-2">
            {sorted.map((t) => (
              <TraitCard
                key={t.key}
                trait={t}
                open={open === t.key}
                onToggle={() => setOpen(open === t.key ? null : t.key)}
              />
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
function TraitCard({
  trait: t,
  open,
  onToggle,
}: {
  trait: TraitInfo;
  open: boolean;
  onToggle: () => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const { getTrait } = useTraitCatalog();
  const def = getTrait(t.key)!;
  const style = {
    "--meter-color": def.color,
    "--trait": def.color,
  } as CSSProperties;
  const thisMonth = t.months.at(-1)!;
  const lastMonth = t.months.at(-2);
  return (
    <li id={`trait-${t.key}`} className="card overflow-hidden" style={style}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-3 text-left sm:p-4"
      >
        <TraitEmblem
          trait={t.key}
          tier={t.tier}
          size={48}
          locked={t.xp === 0}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-medium text-zinc-100">
              {<LocaleText text={def.name} />}
            </span>
            <TrendBadge trend={t.trend} compact />
          </div>
          <p className="text-[11px] text-zinc-500">
            <LocaleText text={"Level "} />
            {t.level.level} · {tx(t.tierName)}
            {t.gated && (
              <span className="text-coin">
                <LocaleText text={" \u00B7 at evolution gate"} />
              </span>
            )}
          </p>
          <div className="meter mt-1.5">
            <div
              className="bar-fill meter-fill"
              style={{ width: `${Math.round(t.level.progress * 100)}%` }}
            />
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="animate-fade grid gap-4 border-t border-line p-3 sm:grid-cols-2 sm:p-4">
          <p className="text-xs text-zinc-400 sm:col-span-2">
            {<LocaleText text={def.description} />}
          </p>
          <div className="sm:col-span-2">
            <h3 className="meta">
              <LocaleText text={"Action evidence \u00B7 recent completions"} />
            </h3>
            {t.evidence.length ? (
              <ul className="mt-2 space-y-2">
                {t.evidence.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap justify-between gap-2 text-xs"
                  >
                    <span className="text-zinc-300">{e.title}</span>
                    <span className="text-zinc-500">
                      {e.date} · +{e.xp}
                      <LocaleText text={" XP"} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-zinc-500">
                <LocaleText
                  text={
                    "No recent evidence in the latest 500 completions over 30 days. Complete a linked action to see it here."
                  }
                />
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="meta">
              <LocaleText text={"Month by month"} />
            </h3>
            <MonthBars months={t.months} color={def.color} />
            <p className="text-[11px] text-zinc-500">
              {thisMonth.xp}
              <LocaleText text={" XP this month"} />
              {thisMonth.projected != null &&
                thisMonth.projected > thisMonth.xp &&
                ` (on pace for ${thisMonth.projected})`}
              {lastMonth && ` · ${lastMonth.xp} last month`}
            </p>
            <p className="text-[11px] text-zinc-500">
              <LocaleText text={"Last 30 days: "} />
              {t.trend.last30}
              <LocaleText text={" XP \u00B7 before: "} />
              {t.trend.prev30}
              <LocaleText text={" XP"} />
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <h3 className="meta">
                <LocaleText text={"Weekly streak"} />
              </h3>
              <p className="mt-1 text-sm text-zinc-200">
                <span className="stat-value">
                  {t.consistency.consistentWeeks}
                </span>{" "}
                <LocaleText text={"week"} />
                {t.consistency.consistentWeeks === 1 ? "" : tx("s")}
                <LocaleText text={" in a row"} />
                <span className="text-xs text-zinc-500">
                  {" "}
                  <LocaleText text={"\u00B7 best "} />
                  {t.consistency.longestConsistentWeeks}
                </span>
              </p>
              <p className="text-[11px] text-zinc-500">
                {t.consistency.thisWeekDays}/2 active days this week ·{" "}
                {t.consistency.activeDays28}
                <LocaleText text={" of the last 28 days"} />
              </p>
            </div>

            {t.nextGate ? (
              <div className="rounded-lg border border-line p-2.5">
                <p className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-200">
                    <LocaleText text={"Next: "} />
                    {t.nextGate.name}
                  </span>
                  <span className="flex items-center gap-1 text-coin">
                    <CoinIcon size={12} /> {t.nextGate.rewardCoins}
                  </span>
                </p>
                <div className="mt-2 grid gap-1">
                  <GateStep
                    met={t.nextGate.level.met}
                    text={`Level ${t.nextGate.level.need}`}
                    have={`${t.nextGate.level.have}`}
                  />
                  <GateStep
                    met={t.nextGate.activeDays28.met}
                    text={`${t.nextGate.activeDays28.need} active days in 28`}
                    have={`${t.nextGate.activeDays28.have}`}
                  />
                  <GateStep
                    met={t.nextGate.consistentWeeks.met}
                    text={`${t.nextGate.consistentWeeks.need} steady week${t.nextGate.consistentWeeks.need === 1 ? "" : "s"} in a row`}
                    have={`${t.nextGate.consistentWeeks.have}`}
                  />
                </div>
                {t.gated && (
                  <p className="mt-2 text-[11px] text-zinc-500">
                    <LocaleText
                      text={
                        "Your XP keeps counting. The level unlocks as soon as the gate is met."
                      }
                    />
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-coin">
                <LocaleText text={"Fully evolved. Master tier reached."} />
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <h3 className="meta">
              <LocaleText text={"Trained by"} />
            </h3>
            {t.trainedBy.length === 0 ? (
              <p className="mt-1 text-xs text-zinc-500">
                <LocaleText text={"Nothing yet."} />{" "}
                <Link href="/habits" className="text-accent hover:underline">
                  <LocaleText text={"Link a habit"} />
                </Link>{" "}
                <LocaleText text={"to start training "} />
                {<LocaleText text={def.short} />}.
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
function GateStep({
  met,
  text,
  have,
}: {
  met: boolean;
  text: string;
  have: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const { getTrait } = useTraitCatalog();
  return (
    <span className="gate-step" data-met={met}>
      {met ? (
        <Check className="h-3.5 w-3.5 text-[color:var(--trait)]" />
      ) : (
        <Lock className="h-3.5 w-3.5 text-zinc-600" />
      )}
      <span className="flex-1">{text}</span>
      <span className="tabular-nums text-zinc-500">{have}</span>
    </span>
  );
}
