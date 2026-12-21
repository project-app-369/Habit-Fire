"use client";

import { useCallback, useEffect, useState } from "react";
import { Cloud, CloudOff, Crown, Server } from "lucide-react";
import { addDays } from "@habit-fire/core";
import { AppShell } from "@/components/AppShell";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/Toasts";
import { api, type FocusHistory, type Leaderboard } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";
import { LOCAL_DB, loadSync } from "@/local/flags";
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

/** Where the board comes from: this server's accounts, this device only, or the online board (Pages build signed in). */
type Source = "server" | "device" | "cloud" | "cloudError";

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
 * Leaderboard by focus time. Server builds rank the accounts on that server that joined. The
 * Pages build keeps data in the browser, so it ranks through the cloud (Supabase): a signed-in person who joins
 * publishes their focus totals (per day for 30 days, plus all time) and reads everyone else's.
 */
export default function LeaderboardPage() {
  const { m, fmt } = useI18n();
  const t = m.leaderboard;
  const toast = useToast();
  const [period, setPeriod] = useState<Period>("week");
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [source, setSource] = useState<Source>(LOCAL_DB ? "device" : "server");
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
    if (!LOCAL_DB) setRows(fromBoard(b));
  });

  const load = useCallback(async () => {
    const b = await api<Leaderboard>(path);
    setBoard(b);
    if (!LOCAL_DB) {
      setRows(fromBoard(b));
      setSource("server");
      return;
    }
    const me = b.entries.find((e) => e.isMe);
    try {
      const sync = await loadSync();
      // This device's totals: per day for the last 30 days, and all time.
      const [hist, all] = await Promise.all([api<FocusHistory>("/api/focus/history?days=30"), period === "all" ? Promise.resolve(b) : api<Leaderboard>("/api/leaderboard?period=all")]);
      const mineAll = all.entries.find((e) => e.isMe);
      const days: Record<string, number> = {};
      const poms: Record<string, number> = {};
      for (const d of hist.days) {
        if (d.seconds > 0) days[d.date] = d.seconds;
        if (d.pomodoros > 0) poms[d.date] = d.pomodoros;
      }
      const photo = me?.avatarUrl && me.avatarUrl.startsWith("https://") && me.avatarUrl.length <= 2048 ? me.avatarUrl : null;
      const cloud = await sync.cloudLeaderboard(
        b.joined ? { name: (me?.name ?? "").slice(0, 60) || "Habit Fire", photo, days, poms, totalSec: mineAll?.seconds ?? 0, totalPoms: mineAll?.pomodoros ?? 0 } : null,
      );
      if (!cloud) {
        setRows(fromBoard(b));
        setSource("device");
        return;
      }
      const span = period === "week" ? 7 : period === "month" ? 30 : 0;
      const win = span ? Array.from({ length: span }, (_, i) => addDays(hist.to, -i)) : [];
      const list: Omit<Row, "rank">[] = cloud.entries.map((e) => ({
        key: e.uid,
        name: e.name,
        avatarUrl: e.photo,
        seconds: span ? win.reduce((s, d) => s + (Number(e.days[d]) || 0), 0) : e.totalSec,
        pomodoros: span ? win.reduce((s, d) => s + (Number(e.poms[d]) || 0), 0) : e.totalPoms,
        days: span ? win.filter((d) => Number(e.days[d]) > 0).length : null,
        isMe: e.uid === cloud.uid,
        listed: true,
      }));
      if (!b.joined && me) {
        list.push({ key: "me", name: me.name, avatarUrl: me.avatarUrl, seconds: me.seconds, pomodoros: me.pomodoros, days: span ? me.days : null, isMe: true, listed: false });
      }
      setRows(rank(list));
      setSource("cloud");
    } catch {
      setRows(fromBoard(b));
      setSource("cloudError");
    }
  }, [path, period, fromBoard]);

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
  const note =
    source === "server" ? (
      <>
        <Server className="h-4 w-4 shrink-0" aria-hidden /> {t.serverNote}
      </>
    ) : source === "cloud" ? (
      <>
        <Cloud className="h-4 w-4 shrink-0" aria-hidden /> {t.cloudOn}
      </>
    ) : (
      <>
        <CloudOff className="h-4 w-4 shrink-0" aria-hidden /> {source === "cloudError" ? t.cloudError : t.cloudOff}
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
