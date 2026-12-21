import { and, eq, inArray } from "drizzle-orm";
import { coldStone, resolveLogicalDate, type ColdStone } from "@habit-fire/core";
import type { Db } from "../client.js";
import { tasks } from "../schema.js";
import { loadUser, logicalToday } from "./day.js";

/** Procrastination score for the user's open tasks (days in the user's own time zone). */
export async function getColdStone(db: Db, userId: string, now = new Date()): Promise<ColdStone> {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const day = (d: Date) => resolveLogicalDate(d, user.timezone, user.dayResetHour);
  const rows = await db.query.tasks.findMany({
    where: and(eq(tasks.userId, userId), inArray(tasks.status, ["inbox", "today", "scheduled"])),
  });
  return coldStone(
    rows.map((t) => ({
      id: t.id,
      title: t.title,
      icon: t.icon,
      priority: t.priority,
      dueDay: t.dueAt ? day(t.dueAt) : null,
      touchedDay: day(t.lastTouchedAt),
      postponedCount: t.postponedCount,
    })),
    today,
  );
}
