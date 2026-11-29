import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import type { Db } from "../client.js";
import { moodCheckins } from "../schema.js";
import { loadUser, logicalToday } from "./day.js";

/** Saves how the user feels today (one per logical day; a second tap replaces the first). */
export async function setMood(db: Db, userId: string, mood: number, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  await db
    .insert(moodCheckins)
    .values({ userId, logicalDate: today, mood, updatedAt: now })
    .onConflictDoUpdate({ target: [moodCheckins.userId, moodCheckins.logicalDate], set: { mood, updatedAt: sql`excluded.updated_at` } });
  return { date: today, mood };
}

/** Today's mood, or null before the first check-in. */
export async function getTodayMood(db: Db, userId: string, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const row = await db.query.moodCheckins.findFirst({ where: and(eq(moodCheckins.userId, userId), eq(moodCheckins.logicalDate, today)) });
  return { date: today, mood: row?.mood ?? null };
}

export async function getMoods(db: Db, userId: string, from: string, to: string) {
  return db
    .select({ date: moodCheckins.logicalDate, mood: moodCheckins.mood })
    .from(moodCheckins)
    .where(and(eq(moodCheckins.userId, userId), gte(moodCheckins.logicalDate, from), lte(moodCheckins.logicalDate, to)))
    .orderBy(asc(moodCheckins.logicalDate));
}
