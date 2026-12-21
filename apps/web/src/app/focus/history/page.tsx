"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUp01, CalendarCheck, Clock, Flame, ListChecks, Target, Timer } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Segmented } from "@/components/ui/Segmented";
import { ItemIcon } from "@/components/ui/IconPicker";
import { PomodoroIcon } from "@/components/ui/PomodoroIcon";
import { useToast } from "@/components/Toasts";
import { FOCUS_LOGGED_EVENT } from "@/components/focus/FocusProvider";
import { api, type FocusHistory, type FocusHistorySession } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged, useDataRev } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";
import "@/components/focus/focus-extras.css";

const RANGES = [7, 30, 90, 365] as const;
type Range = (typeof RANGES)[number];
const PAGE = 40;

/** Focus history: totals, minutes per day and every session (Pomodoro and count-up) in the chosen range. */
export default function FocusHistoryPage() {
  const { m, fmt } = useI18n();
  const t = m.focusHistory;
  const toast = useToast();
  const [range, setRange] = useState<Range>(30);
  const [data, setData] = useState<FocusHistory | null>(null);
  const [shown, setShown] = useState(PAGE);
  const path = `/api/focus/history?days=${range}`;

  const rev = useDataRev();
  usePeek<FocusHistory>(path, setData);
  useEffect(() => {
    let live = true;
    const load = () =>
      api<FocusHistory>(path)
        .then((d) => live && setData(d))
        .catch((e: Error) => toast("error", e.message));
    void load();
    window.addEventListener(FOCUS_LOGGED_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(FOCUS_LOGGED_EVENT, load);
    };
  }, [path, toast, rev]);
  useEffect(() => setShown(PAGE), [range]);

  const min = (sec: number) => Math.round(sec / 60);

  return (
    <AppShell title={t.title}>
      <Segmented
        value={range}
        onChange={setRange}
        ariaLabel={t.title}
        options={RANGES.map((r) => ({ value: r, label: t.ranges[r] }))}
      />

      {!data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="skeleton h-20" />
            ))}
          </div>
          <div className="skeleton h-40" />
        </>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat icon={<Clock className="h-4 w-4 text-accent" />} label={t.total} value={m.common.duration(min(data.totals.seconds))} />
            <Stat icon={<ListChecks className="h-4 w-4 text-accent" />} label={t.sessions} value={fmt.number(data.totals.sessions)} />
            <Stat icon={<PomodoroIcon size={16} />} label={t.pomodoros} value={fmt.number(data.totals.pomodoros)} />
            <Stat icon={<CalendarCheck className="h-4 w-4 text-accent" />} label={t.activeDays} value={fmt.number(data.totals.activeDays)} />
            <Stat
              icon={<Target className="h-4 w-4 text-coin" />}
              label={t.dailyAvg}
              value={m.common.duration(data.totals.activeDays ? Math.round(data.totals.seconds / 60 / data.totals.activeDays) : 0)}
            />
            <Stat
              icon={<Flame className="h-4 w-4 text-coin" />}
              label={t.bestDay}
              value={data.totals.bestDay ? m.common.duration(min(data.totals.bestDay.seconds)) : "–"}
              note={data.totals.bestDay ? fmt.dayMonth(data.totals.bestDay.date) : undefined}
            />
          </section>

          <DayBars days={data.days} today={data.to} />

          <SessionLog sessions={data.sessions.slice(0, shown)} />
          {data.sessions.length > shown && (
            <button type="button" className="btn btn-ghost self-center px-4 py-2 text-sm" onClick={() => setShown((n) => n + PAGE * 2)}>
              {t.more(Math.min(PAGE * 2, data.sessions.length - shown))}
            </button>
          )}
        </>
      )}
    </AppShell>
  );
}

function Stat({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note?: string }) {
  return (
    <div className="card flex min-w-0 flex-col gap-1 p-3">
      <span className="flex items-center gap-1.5 text-xs text-zinc-500">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="stat-value font-display truncate text-xl font-bold text-zinc-50">{value}</span>
      {note && <span className="truncate text-[11px] text-zinc-500">{note}</span>}
    </div>
  );
}

/** Minutes per day as bars; a long range is folded into weeks so each bar stays readable. */
function DayBars({ days, today }: { days: FocusHistory["days"]; today: string }) {
  const { m, fmt } = useI18n();
  const bars = useMemo(() => {
    if (days.length <= 90) return days.map((d) => ({ key: d.date, label: fmt.dayMonth(d.date), seconds: d.seconds, today: d.date === today }));
    const out: { key: string; label: string; seconds: number; today: boolean }[] = [];
    for (let i = 0; i < days.length; i += 7) {
      const week = days.slice(i, i + 7);
      out.push({
        key: week[0]!.date,
        label: `${fmt.dayMonth(week[0]!.date)} – ${fmt.dayMonth(week.at(-1)!.date)}`,
        seconds: week.reduce((s, d) => s + d.seconds, 0),
        today: week.some((d) => d.date === today),
      });
    }
    return out;
  }, [days, today, fmt]);
  const max = Math.max(60, ...bars.map((b) => b.seconds));
  const first = bars[0];
  const last = bars.at(-1);
  return (
    <section className="card flex flex-col gap-2 p-4">
      <p className="eyebrow">{m.focusHistory.chart}</p>
      <div className="fh-bars" role="img" aria-label={m.focusHistory.chart}>
        {bars.map((b) => (
          <div
            key={b.key}
            className="fh-bar"
            data-on={b.seconds > 0}
            data-today={b.today}
            title={`${b.label}: ${m.common.duration(Math.round(b.seconds / 60))}`}
          >
            <span style={{ height: `${Math.max(2, (b.seconds / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      {first && last && (
        <div className="flex justify-between text-[11px] text-zinc-500">
          <span>{first.label.split(" – ")[0]}</span>
          <span>↑ {m.common.duration(Math.round(max / 60))}</span>
          <span>{last.label.split(" – ").at(-1)}</span>
        </div>
      )}
    </section>
  );
}

/** Sessions grouped by day, newest first. */
function SessionLog({ sessions }: { sessions: FocusHistorySession[] }) {
  const { m, fmt } = useI18n();
  const t = m.focusHistory;
  const groups = useMemo(() => {
    const out: { date: string; seconds: number; items: FocusHistorySession[] }[] = [];
    for (const s of sessions) {
      let g = out.at(-1);
      if (!g || g.date !== s.logicalDate) out.push((g = { date: s.logicalDate, seconds: 0, items: [] }));
      g.seconds += s.durationSec;
      g.items.push(s);
    }
    return out;
  }, [sessions]);

  if (!sessions.length) {
    return (
      <section className="card flex flex-col items-center gap-2 p-6 text-center">
        <Timer className="h-8 w-8 text-zinc-500" aria-hidden />
        <p className="max-w-sm text-sm text-zinc-400">{t.empty}</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3" aria-label={t.log}>
      {groups.map((g) => (
        <div key={g.date} className="card flex flex-col p-2">
          <div className="flex items-baseline justify-between gap-2 px-2 pb-1 pt-1">
            <span className="text-sm font-semibold text-zinc-200">{fmt.weekdayDate(g.date)}</span>
            <span className="text-xs text-zinc-500">
              {t.sessionCount(g.items.length)} · {m.common.duration(Math.round(g.seconds / 60))}
            </span>
          </div>
          <ul className="flex flex-col">
            {g.items.map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                <span className="w-[5.5rem] shrink-0 text-xs tabular-nums text-zinc-500">
                  {fmt.time(s.startedAt)}–{fmt.time(s.endedAt)}
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {s.icon ? <ItemIcon icon={s.icon} className="h-4 w-4 shrink-0" /> : null}
                  <span className={`truncate text-sm ${s.title ? "text-zinc-100" : "text-zinc-400"}`}>{s.title ?? t.free}</span>
                  {s.mode === "countup" && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-line px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300" title={t.countUp}>
                      <ArrowUp01 className="h-3 w-3" aria-hidden />
                      <span className="hidden sm:inline">{t.countUp}</span>
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className="font-display text-sm font-semibold tabular-nums text-zinc-100">{m.common.duration(Math.max(1, Math.round(s.durationSec / 60)))}</span>
                  <span
                    className={`h-2 w-2 rounded-full ${s.completed ? "bg-accent" : "bg-zinc-500/50"}`}
                    title={s.completed ? t.full : t.partial}
                    aria-label={s.completed ? t.full : t.partial}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
