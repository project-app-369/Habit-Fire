import { and, eq, gte, inArray, or, sql } from "drizzle-orm";
import { addDays } from "@habit-fire/core";
import type { Db } from "../client.js";
import { focusSessions, users } from "../schema.js";
import { loadUser, logicalToday } from "./day.js";

export const LEADERBOARD_PERIODS = ["week", "month", "all"] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];
export const isLeaderboardPeriod = (v: unknown): v is LeaderboardPeriod => LEADERBOARD_PERIODS.includes(v as LeaderboardPeriod);

/** How many places the board shows. */
export const LEADERBOARD_SIZE = 50;

/**
 * Focus-time ranking of the accounts on this server that joined the leaderboard ("week" = the
 * last 7 days, "month" = the last 30, both counted from the viewer's today). The viewer is always
 * listed, marked `isMe`, so they can see where they would stand before joining.
 */
export async function getLeaderboard(db: Db, userId: string, period: LeaderboardPeriod = "week", now = new Date()) {
  const me = await loadUser(db, userId);
  const today = logicalToday(me, now);
  const from = period === "week" ? addDays(today, -6) : period === "month" ? addDays(today, -29) : null;

  const people = await db
    .select({ id: users.id, name: users.displayName, avatarUrl: users.avatarUrl })
    .from(users)
    .where(or(eq(users.onLeaderboard, true), eq(users.id, userId)));
  const ids = people.map((p) => p.id);
  const sums = ids.length
    ? await db
        .select({
          userId: focusSessions.userId,
          seconds: sql<number>`coalesce(sum(${focusSessions.durationSec}), 0)::int`,
          pomodoros: sql<number>`count(*) filter (where ${focusSessions.completed})::int`,
          days: sql<number>`count(distinct ${focusSessions.logicalDate})::int`,
        })
        .from(focusSessions)
        .where(and(inArray(focusSessions.userId, ids), from ? gte(focusSessions.logicalDate, from) : undefined))
        .groupBy(focusSessions.userId)
    : [];
  const byUser = new Map(sums.map((s) => [s.userId, s]));

  const ranked = people
    .map((p) => {
      const s = byUser.get(p.id);
      return {
        userId: p.id,
        name: p.name,
        avatarUrl: p.avatarUrl ?? null,
        seconds: Number(s?.seconds ?? 0),
        pomodoros: Number(s?.pomodoros ?? 0),
        days: Number(s?.days ?? 0),
        isMe: p.id === userId,
      };
    })
    .sort((a, b) => b.seconds - a.seconds || b.pomodoros - a.pomodoros || a.name.localeCompare(b.name));
  // Equal focus time shares a place.
  let place = 0;
  const entries = ranked.map((e, i) => {
    if (i === 0 || e.seconds !== ranked[i - 1]!.seconds) place = i + 1;
    return { ...e, rank: place };
  });
  const mine = entries.find((e) => e.isMe) ?? null;
  const top = entries.slice(0, LEADERBOARD_SIZE);
  if (mine && !top.includes(mine)) top.push(mine);

  return { period, from, to: today, joined: me.onLeaderboard, players: entries.filter((e) => !e.isMe || me.onLeaderboard).length, entries: top };
}
