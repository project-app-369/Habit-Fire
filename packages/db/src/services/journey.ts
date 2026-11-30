import { assertTraitOwnership } from "./trait-catalog.js";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import {
  addDays,
  newJourney,
  normalizeJourneyDocument,
  transitionJourney,
  type JourneyCommand,
} from "@habit-fire/core";
import type { Db, Executor } from "../client.js";
import { completionLogs, growthJourneys, habits, tasks } from "../schema.js";
import { logicalToday, loadUser } from "./day.js";
import { ServiceError } from "./errors.js";

async function snapshot(db: Executor, userId: string, now: Date) {
  await db
    .insert(growthJourneys)
    .values({ userId, document: { chapter: newJourney(now), history: [] } })
    .onConflictDoNothing();
  const row = (
    await db
      .select()
      .from(growthJourneys)
      .where(eq(growthJourneys.userId, userId))
  )[0]!;
  const document = normalizeJourneyDocument(row.document);
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const logs = await db
    .select({
      id: completionLogs.id,
      createdAt: completionLogs.createdAt,
      date: completionLogs.logicalDate,
      traits: completionLogs.traits,
      xp: completionLogs.traitXp,
      taskTitle: tasks.title,
      habitTitle: habits.title,
    })
    .from(completionLogs)
    .leftJoin(
      tasks,
      and(
        eq(completionLogs.entityType, "task"),
        eq(tasks.id, completionLogs.entityId),
        eq(tasks.userId, userId),
      ),
    )
    .leftJoin(
      habits,
      and(
        eq(completionLogs.entityType, "habit"),
        eq(habits.id, completionLogs.entityId),
        eq(habits.userId, userId),
      ),
    )
    .where(
      and(
        eq(completionLogs.userId, userId),
        gte(completionLogs.createdAt, new Date(document.chapter.startedAt)),
        lte(
          completionLogs.createdAt,
          document.chapter.achievedAt
            ? new Date(document.chapter.achievedAt)
            : now,
        ),
      ),
    )
    .orderBy(desc(completionLogs.createdAt));
  const linked = logs.filter((l) =>
    l.traits.some((t) =>
      document.chapter.plan.traits.some((selected) => selected === t),
    ),
  );
  const steadyDays = new Set(
    linked
      .filter((l) => l.date >= addDays(today, -13) && l.date <= today)
      .map((l) => l.date),
  ).size;
  const returns = document.chapter.returns.map((at, index, all) => ({
    plannedAt: at,
    completed: linked.some(
      (l) =>
        l.createdAt.getTime() >= Date.parse(at) &&
        (!all[index + 1] ||
          l.createdAt.getTime() < Date.parse(all[index + 1]!)),
    ),
  }));
  return {
    ...row,
    document,
    evidence: {
      completions: linked.length,
      steadyDays,
      returns,
      recent: linked.slice(0, 30).map((l) => ({
        id: l.id,
        date: l.date,
        title: l.taskTitle ?? l.habitTitle ?? "Completed action",
        traits: l.traits,
        xp: l.xp,
      })),
    },
  };
}

export async function getJourney(db: Db, userId: string, now = new Date()) {
  return snapshot(db, userId, now);
}
export async function updateJourney(
  db: Db,
  userId: string,
  command: JourneyCommand,
  now = new Date(),
) {
  if(command.action === "save") await assertTraitOwnership(db,userId,command.plan.traits);
  return db.transaction(async (tx) => {
    const current = await snapshot(tx, userId, now);
    if (current.version !== command.version)
      throw new ServiceError(
        "conflict",
        "This chapter changed. Reload before saving.",
      );
    let document;
    try {
      document = transitionJourney(
        current.document,
        command,
        current.evidence,
        now,
      );
    } catch (error) {
      throw new ServiceError("bad_request", (error as Error).message);
    }
    const changed = await tx
      .update(growthJourneys)
      .set({ document, version: current.version + 1 })
      .where(
        and(
          eq(growthJourneys.userId, userId),
          eq(growthJourneys.version, command.version),
        ),
      )
      .returning();
    if (!changed.length)
      throw new ServiceError(
        "conflict",
        "This chapter changed. Reload before saving.",
      );
    return snapshot(tx, userId, now);
  });
}
