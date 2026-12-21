"use client";

import { useCallback, useEffect, useState } from "react";
import { Crown, Server } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/Toasts";
import { api, type Leaderboard } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged, useDataRev } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";
import "@/components/focus/focus-extras.css";

const PERIODS = ["week", "month", "all"] as const;
type Period = (typeof PERIODS)[number];

interface Row {
  key: string;
  name: string;
  avatarUrl: string | null;
  seconds: number;
  pomodoros: number;
  days: number | null;
  isMe: boolean;
  listed: boolean;
  rank: number;
}


/** Sorts by focus time; equal time shares a place. A row that is not listed (you, before joining) shows where you would stand but takes no place. */
function rank(rows: Omit<Row, "rank">[]): Row[] {
  const sorted = [...rows].sort((a, b) => b.seconds - a.seconds || b.pomodoros - a.pomodoros || a.name.localeCompare(b.name));
  let place = 0;
  let n = 0;
  let prev = -1;
  return sorted.map((r) => {
    if (!r.listed) return { ...r, rank: 0 };
    n += 1;
    if (r.seconds !== prev) place = n;
    prev = r.seconds;
    return { ...r, rank: place };
  });
}

/**
 * Leaderboard by focus time: the accounts on this server that joined (opt-in on this page), over the
 * last 7 days, 30 days or all time. You always see your own row, marked when you have not joined.
 */
export default function LeaderboardPage() {
  const { m, fmt } = useI18n();
  const t = m.leaderboard;
  const toast = useToast();
  const [period, setPeriod] = useState<Period>("week");
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const path = `/api/leaderboard?period=${period}`;

  const fromBoard = useCallback(
    (b: Leaderboard): Row[] =>
      rank(
        b.entries.map((e) => ({
        key: e.userId,
        name: e.name,
        avatarUrl: e.avatarUrl,
        seconds: e.seconds,
        pomodoros: e.pomodoros,
        days: period === "all" ? null : e.days,
        isMe: e.isMe,
        listed: !e.isMe || b.joined,
      })),
      ),
    [period],
  );

  usePeek<Leaderboard>(path, (b) => {
    setBoard(b);
    setRows(fromBoard(b));
  });

  const load = useCallback(async () => {
    const b = await api<Leaderboard>(path);
    setBoard(b);
    setRows(fromBoard(b));
  }, [path, fromBoard]);

  useEffect(() => {
    load().catch((e: Error) => toast("error", e.message));
  }, [load, toast]);
  useDataChanged(() => void load().catch(() => {}));

  async function setJoined(on: boolean) {
    setBusy(true);
    try {
      await api("/api/settings", { method: "PATCH", body: { onLeaderboard: on } });
      await load();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const listed = rows?.filter((r) => r.listed).length ?? 0;
  const note = (
    <>
      <Server className="h-4 w-4 shrink-0" aria-hidden /> {t.serverNote}
    </>
  );

  return (
    <AppShell title={t.title}>
      <Segmented value={period} onChange={setPeriod} ariaLabel={t.rankBy} options={PERIODS.map((p) => ({ value: p, label: t.periods[p] }))} />

      <section className="card flex flex-col gap-3 p-4">
        <Switch on={!!board?.joined} onChange={(on) => void setJoined(on)} disabled={!board || busy} label={t.join} note={t.joinNote} />
        <p className="flex items-start gap-2 text-xs leading-snug text-zinc-500">{note}</p>
      </section>

      <section className="card flex flex-col gap-1 p-2" aria-label={t.title}>
        <div className="flex items-baseline justify-between gap-2 px-2 pb-1 pt-1">
          <span className="eyebrow">{t.rankBy}</span>
          {rows && <span className="shrink-0 whitespace-nowrap text-xs text-zinc-500">{t.players(listed)}</span>}
        </div>
        {!rows ? (
          <div className="flex flex-col gap-2 p-2">
            <div className="skeleton h-12" />
            <div className="skeleton h-12" />
            <div className="skeleton h-12" />
          </div>
        ) : listed === 0 && !rows.some((r) => r.isMe) ? (
          <p className="p-4 text-center text-sm text-zinc-500">{t.empty}</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {rows.map((r) => (
              <li key={r.key} className="lb-row" data-me={r.isMe}>
                <span className="lb-rank" data-top={r.listed && r.rank <= 3 ? r.rank : undefined}>
                  {r.listed ? r.rank <= 3 ? <Crown className="mx-auto h-5 w-5" aria-label={`#${r.rank}`} /> : r.rank : "–"}
                </span>
                {r.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img loading="lazy" decoding="async" src={r.avatarUrl} alt="" className="lb-avatar" referrerPolicy="no-referrer" />
                ) : (
                  <span className="lb-avatar" aria-hidden>
                    {(r.name.trim()[0] ?? "?").toUpperCase()}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-zinc-100">
                    {r.name}
                    {r.isMe && <span className="ml-1.5 text-xs font-medium text-accent">({t.you})</span>}
                  </span>
                  <span className="block truncate text-[11px] text-zinc-500">
                    {r.listed ? [t.pomodoros(r.pomodoros), r.days != null ? t.days(r.days) : null].filter(Boolean).join(" · ") : t.notListed}
                  </span>
                </span>
                <span className="font-display text-base font-bold tabular-nums text-zinc-50">{m.common.duration(Math.round(r.seconds / 60))}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {board && <p className="text-center text-[11px] text-zinc-500">{board.from ? `${fmt.dayMonth(board.from)} – ${fmt.dayMonth(board.to)}` : t.periods.all}</p>}
    </AppShell>
  );
}
