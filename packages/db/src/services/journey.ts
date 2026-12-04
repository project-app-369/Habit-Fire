import { rememberTargets } from "./progressValue.js";
import { and, arrayOverlaps, asc, count, desc, eq, gt, gte, lt, lte, sql } from "drizzle-orm";
import {
  ACCELERATION_WINDOW_DAYS,
  CHAPTER_REWARD_COINS,
  CHAPTER_REWARD_XP,
  LOOP_STAGES,
  SLIP_GAP_DAYS,
  TRAIT_KEYS,
  TEMPLATE_CHAPTERS,
  accelerationSuggestion,
  addDays,
  answersCount,
  chapterTemplate,
  criteriaProgress,
  evaluateCriteria,
  isTinyHabit,
  quickReturns,
  reasonLevel,
  templateForNumber,
  type ChapterCriterion,
  type ChapterMetrics,
  type CriterionStatus,
  chapterProgress,
  chapterRhythm,
  currentStage,
  describeGoal,
  diffDays,
  getTrait,
  isComeback,
  isTraitKey,
  nextMilestone,
  slipState,
  weekStartOf,
  type ChapterGoalKind,
  type CompleteChapterInput,
  type CreateChapterInput,
  type CreateInspirationInput,
  type Effort,
  type HabitTrackingType,
  type TraitKey,
  type TraitStatus,
  type UpdateChapterInput,
} from "@habit-fire/core";
import type { Db, Executor, Tx } from "../client.js";
import { chapters, completionLogs, dailyRecords, focusSessions, habits, inspirations, playerProfiles, tasks } from "../schema.js";
import { ServiceError } from "./errors.js";
import { ensureDayReady, habitsDueOn, loadUser, lockProfile, logicalToday, type DayCounts, type ProfileRow, type UserRow } from "./day.js";
import { applyRewards, loadTraitActivity, loadTraitRows, traitStatuses, unlockBadges } from "./progression.js";

export type ChapterRow = typeof chapters.$inferSelect;

// ---------------------------------------------------------------- slips

/** Latest logical date with a completion, strictly before `before` (or on/before when inclusive). */
export async function lastActiveDate(db: Executor, userId: string, day: string, inclusive: boolean): Promise<string | null> {
  const [row] = await db
    .select({ d: sql<string | null>`max(${completionLogs.logicalDate})` })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, userId), inclusive ? lte(completionLogs.logicalDate, day) : lt(completionLogs.logicalDate, day)));
  return row?.d ?? null;
}

/** Was a day settled as "broken" (streak lost) after `after` and before `before`? */
export async function streakBrokenBetween(db: Executor, userId: string, after: string | null, before: string): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(dailyRecords)
    .where(
      and(
        eq(dailyRecords.userId, userId),
        eq(dailyRecords.outcome, "broken"),
        lt(dailyRecords.logicalDate, before),
        after ? gt(dailyRecords.logicalDate, after) : undefined,
      ),
    );
  return Number(row?.n ?? 0) > 0;
}

/**
 * Comeback check for a completion about to be logged. Only the first completion
 * of a day can be a comeback, and each day counts once (undo and redo can't farm it).
 */
export async function detectComeback(tx: Tx, profile: ProfileRow, today: string, completedToday: number) {
  if (completedToday > 0 || profile.lastComebackOn === today) return { profile, comeback: null };
  const before = await lastActiveDate(tx, profile.userId, today, false);
  if (!before) return { profile, comeback: null };
  const broken = await streakBrokenBetween(tx, profile.userId, before, today);
  if (!isComeback({ today, lastActiveBefore: before, streakJustLost: broken })) return { profile, comeback: null };
  const [updated] = await tx
    .update(playerProfiles)
    .set({ comebacks: profile.comebacks + 1, lastComebackOn: today, updatedAt: new Date() })
    .where(eq(playerProfiles.userId, profile.userId))
    .returning();
  return { profile: updated!, comeback: { daysAway: diffDays(before, today), count: updated!.comebacks } };
}

/** Distinct logical dates with a completion from `from` to `to` (inclusive), ascending. */
async function activeDatesSince(db: Executor, userId: string, from: string, to: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ d: completionLogs.logicalDate })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, from), lte(completionLogs.logicalDate, to)))
    .orderBy(asc(completionLogs.logicalDate));
  return rows.map((r) => r.d);
}

// ---------------------------------------------------------------- chapters

export async function activeChapter(db: Executor, userId: string): Promise<ChapterRow | null> {
  return (await db.query.chapters.findFirst({ where: and(eq(chapters.userId, userId), eq(chapters.status, "active")) })) ?? null;
}

/** Current value of the chapter's goal metric. */
export async function chapterCurrent(db: Executor, ch: ChapterRow, statuses: Record<TraitKey, TraitStatus>): Promise<number> {
  const trait = ch.goalTrait && isTraitKey(ch.goalTrait) ? ch.goalTrait : null;
  if (ch.goalKind === "trait_level") return trait ? statuses[trait].level.level : 0;
  if (ch.goalKind === "trait_tier") return trait ? statuses[trait].tier : 0;
  const [row] = await db
    .select({ n: count() })
    .from(completionLogs)
    .where(
      and(
        eq(completionLogs.userId, ch.userId),
        gte(completionLogs.logicalDate, ch.startedOn),
        ch.focusTraits.length > 0 ? arrayOverlaps(completionLogs.traits, ch.focusTraits) : undefined,
      ),
    );
  return Number(row?.n ?? 0);
}

export async function loadStatuses(db: Executor, userId: string, today: string) {
  const [rows, activity] = await Promise.all([loadTraitRows(db, userId), loadTraitActivity(db, userId, today)]);
  return traitStatuses(rows, activity, today);
}

function levelsOf(statuses: Record<TraitKey, TraitStatus>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of TRAIT_KEYS) if (statuses[k].xp > 0) out[k] = statuses[k].level.level;
  return out;
}

/** Stored criteria as statuses without measuring again (past chapters, or before metrics load). */
function storedCriteria(ch: ChapterRow): CriterionStatus[] {
  return ch.criteria.map((c) => ({ ...c, value: c.metOn ? c.target : 0, met: Boolean(c.metOn), newlyMet: false }));
}

function chapterView(ch: ChapterRow, current: number, today: string, criteria: CriterionStatus[] = storedCriteria(ch)) {
  const goalKind = ch.goalKind as ChapterGoalKind;
  const progress =
    goalKind === "criteria" ? criteriaProgress(criteria) : chapterProgress({ goalKind, goalTarget: ch.goalTarget, baseline: ch.baseline, current });
  const traitShort = ch.goalTrait && isTraitKey(ch.goalTrait) ? getTrait(ch.goalTrait)!.short : undefined;
  return {
    id: ch.id,
    title: ch.title,
    identity: ch.identity,
    why: ch.why,
    selfNow: ch.selfNow,
    want: ch.want,
    number: ch.number,
    templateKey: ch.templateKey,
    lengthDays: ch.lengthDays,
    reflection: ch.reflection,
    criteria: criteria.map(({ newlyMet: _n, ...c }) => c),
    focusTraits: ch.focusTraits.filter(isTraitKey),
    goalKind,
    goalTrait: ch.goalTrait,
    goalTarget: ch.goalTarget,
    goalLabel: describeGoal(goalKind, ch.goalTarget, traitShort),
    progress,
    status: ch.status,
    startedOn: ch.startedOn,
    dueOn: ch.dueOn,
    daysIn: diffDays(ch.startedOn, ch.completedOn ?? today) + 1,
    daysLeft: ch.dueOn ? diffDays(today, ch.dueOn) : null,
    completedOn: ch.completedOn,
    review: ch.review,
    startLevels: ch.startLevels,
    endLevels: ch.endLevels,
  };
}
export type ChapterView = ReturnType<typeof chapterView>;

// ---------------------------------------------------------------- chapter criteria

/** Counts every criterion is measured from, since the chapter started. */
export async function chapterMetrics(db: Executor, user: UserRow, ch: ChapterRow, today: string): Promise<ChapterMetrics> {
  const start = ch.startedOn;
  const [habitList, dates, taskRows, focus, logs] = await Promise.all([
    db.query.habits.findMany({ where: and(eq(habits.userId, user.id), eq(habits.isArchived, false)) }),
    activeDatesSince(db, user.id, start, today),
    db
      .select({
        total: count(),
        done: sql<number>`count(*) filter (where ${tasks.completedOn} >= ${start})`,
        pTotal: sql<number>`count(*) filter (where ${tasks.isMit} or ${tasks.priority} >= 2)`,
        pDone: sql<number>`count(*) filter (where (${tasks.isMit} or ${tasks.priority} >= 2) and ${tasks.completedOn} >= ${start})`,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, user.id),
          sql`(${tasks.completedOn} >= ${start} or (${tasks.status} not in ('completed', 'extinguished') and ${tasks.createdAt} >= ${start}::date))`,
        ),
      ),
    db
      .select({
        pomodoros: sql<number>`count(*) filter (where ${focusSessions.completed})`,
        seconds: sql<number>`coalesce(sum(${focusSessions.durationSec}), 0)`,
      })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, user.id), gte(focusSessions.logicalDate, start), lte(focusSessions.logicalDate, today))),
    db
      .select({ entityId: completionLogs.entityId, date: completionLogs.logicalDate })
      .from(completionLogs)
      .where(and(eq(completionLogs.userId, user.id), eq(completionLogs.entityType, "habit"), gte(completionLogs.logicalDate, start), lte(completionLogs.logicalDate, today))),
  ]);
  const done = new Set(logs.map((l) => `${l.entityId}:${l.date}`));
  let habitDueDays = 0;
  let habitDoneDays = 0;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    for (const h of habitsDueOn(habitList, user, d)) {
      const isDone = done.has(`${h.id}:${d}`);
      // Today only counts once it is done: the day is not over yet.
      if (d === today && !isDone) continue;
      habitDueDays++;
      if (isDone) habitDoneDays++;
    }
  }
  return {
    setupAnswers: answersCount(ch),
    habits: habitList.length,
    tinyHabits: habitList.filter(isTinyHabit).length,
    activeDays: dates.length,
    bestStreak: habitList.reduce((best, h) => Math.max(best, h.currentHabitStreak), 0),
    tasksTotal: Number(taskRows[0]?.total ?? 0),
    tasksDone: Number(taskRows[0]?.done ?? 0),
    priorityTotal: Number(taskRows[0]?.pTotal ?? 0),
    priorityDone: Number(taskRows[0]?.pDone ?? 0),
    cuedHabits: habitList.filter((h) => h.timeBucket !== "anytime").length,
    pomodoros: Number(focus[0]?.pomodoros ?? 0),
    focusMinutes: Math.floor(Number(focus[0]?.seconds ?? 0) / 60),
    daysIn: diffDays(start, today) + 1,
    quickReturns: quickReturns(dates),
    habitDueDays,
    habitDoneDays,
    hasReflection: ch.reflection.trim().length > 0,
  };
}

/** Measures the chapter's criteria and stores the day each one was first met. */
export async function evaluateChapter(db: Executor, user: UserRow, ch: ChapterRow, today: string): Promise<{ row: ChapterRow; criteria: CriterionStatus[] }> {
  if (ch.goalKind !== "criteria" || ch.status !== "active") return { row: ch, criteria: storedCriteria(ch) };
  const statuses = evaluateCriteria(ch.criteria, await chapterMetrics(db, user, ch, today), today);
  const changed = statuses.some((c, i) => (c.metOn ?? null) !== (ch.criteria[i]?.metOn ?? null));
  if (!changed) return { row: ch, criteria: statuses };
  const stored: ChapterCriterion[] = statuses.map(({ value: _v, met: _m, newlyMet: _n, ...c }) => c);
  const [row] = await db.update(chapters).set({ criteria: stored }).where(eq(chapters.id, ch.id)).returning();
  return { row: row ?? ch, criteria: statuses };
}

/** Number the next chapter gets: one more than the chapters finished so far. */
export async function nextChapterNumber(db: Executor, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(chapters)
    .where(and(eq(chapters.userId, userId), eq(chapters.status, "completed")));
  return Number(row?.n ?? 0) + 1;
}

/** Keeps metOn for criteria that come back with the same id and kind. */
function mergeCriteria(prev: readonly ChapterCriterion[], next: readonly ChapterCriterion[]): ChapterCriterion[] {
  const byId = new Map(prev.map((c) => [c.id, c]));
  return next.map((c) => {
    const old = byId.get(c.id);
    const keep = old && old.kind === c.kind && old.target >= c.target && c.kind !== "free" ? old.metOn : null;
    return { id: c.id, kind: c.kind, target: c.target, ...(c.label ? { label: c.label } : {}), ...(c.kind === "free" ? { done: Boolean(c.done) } : {}), metOn: keep ?? null };
  });
}

/** Fields added with the chapter plan are optional for callers that build chapters by hand (seed, tests). */
type NewChapter = Omit<CreateChapterInput, "selfNow" | "want" | "templateKey" | "lengthDays" | "criteria"> &
  Partial<Pick<CreateChapterInput, "selfNow" | "want" | "templateKey" | "lengthDays" | "criteria">>;

export async function createChapter(db: Db, userId: string, chapterInput: NewChapter, now = new Date()) {
  const input: CreateChapterInput = { selfNow: "", want: "", templateKey: null, lengthDays: null, criteria: [], ...chapterInput };
  return db.transaction(async (tx) => {
    const user = await loadUser(tx, userId);
    const today = logicalToday(user, now);
    await lockProfile(tx, userId);
    if (await activeChapter(tx, userId)) throw new ServiceError("conflict", "Finish or close the current chapter first");
    const number = await nextChapterNumber(tx, userId);
    const template = chapterTemplate(input.templateKey);
    if (template && number > TEMPLATE_CHAPTERS) throw new ServiceError("bad_request", "From chapter 6 on, write your own chapter");
    const isCriteria = input.goalKind === "criteria";
    const criteria = isCriteria ? mergeCriteria([], input.criteria) : [];
    const dueOn = input.dueOn ?? (input.lengthDays ? addDays(today, input.lengthDays - 1) : null);
    const statuses = await loadStatuses(tx, userId, today);
    const [row] = await tx
      .insert(chapters)
      .values({
        userId,
        title: input.title,
        identity: input.identity,
        why: input.why,
        selfNow: input.selfNow,
        want: input.want,
        number,
        templateKey: template?.key ?? null,
        lengthDays: input.lengthDays,
        criteria,
        focusTraits: input.focusTraits,
        goalKind: input.goalKind,
        goalTrait: input.goalKind === "completions" || isCriteria ? null : input.goalTrait,
        goalTarget: isCriteria ? criteria.length : input.goalTarget,
        baseline: 0,
        dueOn,
        startedOn: today,
        startLevels: levelsOf(statuses),
      })
      .returning();
    const evaluated = await evaluateChapter(tx, user, row!, today);
    return chapterView(evaluated.row, await chapterCurrent(tx, row!, statuses), today, evaluated.criteria);
  });
}

export async function updateChapter(db: Db, userId: string, id: string, input: UpdateChapterInput, now = new Date()) {
  if (Object.keys(input).length === 0) throw new ServiceError("bad_request", "Nothing to update");
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const existing = await db.query.chapters.findFirst({ where: and(eq(chapters.id, id), eq(chapters.userId, userId), eq(chapters.status, "active")) });
  if (!existing) throw new ServiceError("not_found", "Chapter not found");
  const { criteria: nextCriteria, lengthDays, ...rest } = input;
  const patch: Partial<typeof chapters.$inferInsert> = { ...rest };
  if (nextCriteria) {
    if (existing.goalKind !== "criteria") throw new ServiceError("bad_request", "This chapter has no criteria");
    patch.criteria = mergeCriteria(existing.criteria, nextCriteria);
    patch.goalTarget = nextCriteria.length;
  }
  if (lengthDays) {
    patch.lengthDays = lengthDays;
    if (input.dueOn === undefined) patch.dueOn = addDays(existing.startedOn, lengthDays - 1);
  }
  const [row] = await db.update(chapters).set(patch).where(eq(chapters.id, id)).returning();
  const evaluated = await evaluateChapter(db, user, row!, today);
  return chapterView(evaluated.row, await chapterCurrent(db, row!, await loadStatuses(db, userId, today)), today, evaluated.criteria);
}

/** Closes the active chapter without finishing it (e.g. to change direction). No reward. */
export async function closeChapter(db: Db, userId: string, id: string, now = new Date()) {
  const user = await loadUser(db, userId);
  const [row] = await db
    .update(chapters)
    .set({ status: "archived", completedOn: logicalToday(user, now) })
    .where(and(eq(chapters.id, id), eq(chapters.userId, userId), eq(chapters.status, "active")))
    .returning({ id: chapters.id });
  if (!row) throw new ServiceError("not_found", "Chapter not found");
}

/** Finishes a chapter whose goal is met: stores the review, pays coins and unlocks chapter badges. */
export async function completeChapter(db: Db, userId: string, id: string, review: CompleteChapterInput, now = new Date()) {
  await ensureDayReady(db, userId, now);
  return db.transaction(async (tx) => {
    const user = await loadUser(tx, userId);
    const today = logicalToday(user, now);
    let profile = await lockProfile(tx, userId);
    const ch = await tx.query.chapters.findFirst({ where: and(eq(chapters.id, id), eq(chapters.userId, userId)) });
    if (!ch) throw new ServiceError("not_found", "Chapter not found");
    if (ch.status !== "active") throw new ServiceError("conflict", "Chapter already closed");
    const statuses = await loadStatuses(tx, userId, today);
    const current = await chapterCurrent(tx, ch, statuses);
    const evaluated = await evaluateChapter(tx, user, ch, today);
    const met =
      ch.goalKind === "criteria"
        ? criteriaProgress(evaluated.criteria).met
        : chapterProgress({ goalKind: ch.goalKind as ChapterGoalKind, goalTarget: ch.goalTarget, baseline: ch.baseline, current }).met;
    if (!met) throw new ServiceError("bad_request", "The chapter goal is not reached yet");
    const [row] = await tx
      .update(chapters)
      .set({ status: "completed", completedOn: today, review, endLevels: levelsOf(statuses) })
      .where(eq(chapters.id, id))
      .returning();
    const startLevel = profile.level;
    ({ profile } = await applyRewards(tx, profile, { xp: CHAPTER_REWARD_XP, coins: CHAPTER_REWARD_COINS }));
    const unlocked = await unlockBadges(tx, profile, now);
    return {
      chapter: chapterView(row!, current, today, evaluated.criteria),
      coins: CHAPTER_REWARD_COINS,
      xp: CHAPTER_REWARD_XP,
      leveledUp: unlocked.profile.level > startLevel,
      level: unlocked.profile.level,
      badgesUnlocked: unlocked.unlocked.map((b) => ({ key: b.key, name: b.name, rewardCoins: b.rewardCoins, rewardXp: b.rewardXp, trait: b.trait ?? null, rank: b.rank, glyph: b.glyph })),
    };
  });
}

// ---------------------------------------------------------------- inspirations

export async function listInspirations(db: Executor, userId: string) {
  return db.query.inspirations.findMany({ where: eq(inspirations.userId, userId), orderBy: [desc(inspirations.createdAt)] });
}

export async function createInspiration(db: Db, userId: string, input: CreateInspirationInput) {
  const [row] = await db.insert(inspirations).values({ ...input, userId }).returning();
  return row!;
}

export async function deleteInspiration(db: Db, userId: string, id: string) {
  const [row] = await db
    .delete(inspirations)
    .where(and(eq(inspirations.id, id), eq(inspirations.userId, userId)))
    .returning({ id: inspirations.id });
  if (!row) throw new ServiceError("not_found", "Inspiration not found");
}

/** Same item all day, a different one tomorrow. */
function dailyPick<T>(list: readonly T[], today: string): T | null {
  if (list.length === 0) return null;
  let h = 0;
  for (const c of today) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length]!;
}

// ---------------------------------------------------------------- acceleration

type HabitRow = typeof habits.$inferSelect;

/** Level-up suggestions for habits done at full target on 80%+ of due days over the last 21 days. */
export async function accelerations(db: Executor, user: UserRow, habitList: HabitRow[], today: string) {
  const from = addDays(today, -ACCELERATION_WINDOW_DAYS);
  const logs = await db
    .select({ entityId: completionLogs.entityId, date: completionLogs.logicalDate, isMinimum: completionLogs.isMinimum })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, user.id), eq(completionLogs.entityType, "habit"), gte(completionLogs.logicalDate, from), lt(completionLogs.logicalDate, today)));
  const full = new Map<string, Set<string>>();
  for (const l of logs) {
    if (l.isMinimum) continue;
    if (!full.has(l.entityId)) full.set(l.entityId, new Set());
    full.get(l.entityId)!.add(l.date);
  }
  const out = [];
  for (const h of habitList) {
    if (h.isArchived) continue;
    let dueDays = 0;
    let fullDays = 0;
    for (let d = from; d < today; d = addDays(d, 1)) {
      if (habitsDueOn([h], user, d).length === 0) continue;
      dueDays++;
      if (full.get(h.id)?.has(d)) fullDays++;
    }
    const suggestion = accelerationSuggestion({
      trackingType: h.trackingType as HabitTrackingType,
      targetValue: h.targetValue,
      effort: h.effort as Effort,
      dueDays,
      fullDays,
      leveledUpOn: h.leveledUpOn,
      today,
    });
    if (suggestion) out.push({ habitId: h.id, title: h.title, icon: h.icon, trackingType: h.trackingType, traits: h.traits, ...suggestion });
  }
  return out;
}

export async function acceptLevelUp(db: Db, userId: string, habitId: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const user = await loadUser(tx, userId);
    const today = logicalToday(user, now);
    const habit = await tx.query.habits.findFirst({ where: and(eq(habits.id, habitId), eq(habits.userId, userId)) });
    if (!habit) throw new ServiceError("not_found", "Habit not found");
    const [s] = await accelerations(tx, user, [habit], today);
    if (!s) throw new ServiceError("bad_request", "No level-up available for this habit yet");
    const [row] = await tx
      .update(habits)
      .set(s.kind === "target" ? { ...rememberTargets({ targetValue: s.to as number }, habit.trackingType), leveledUpOn: today } : { effort: s.to as Effort, leveledUpOn: today })
      .where(eq(habits.id, habitId))
      .returning();
    return row!;
  });
}

/** Skip a suggestion for a full window without changing the habit. */
export async function dismissLevelUp(db: Db, userId: string, habitId: string, now = new Date()) {
  const user = await loadUser(db, userId);
  const [row] = await db
    .update(habits)
    .set({ leveledUpOn: logicalToday(user, now) })
    .where(and(eq(habits.id, habitId), eq(habits.userId, userId)))
    .returning({ id: habits.id });
  if (!row) throw new ServiceError("not_found", "Habit not found");
}

// ---------------------------------------------------------------- comeback plan

/** Plans a return: a light, scheduled task for the habit on the chosen day. */
export async function scheduleComeback(db: Db, userId: string, habitId: string, inDays: number, now = new Date()) {
  const habit = await db.query.habits.findFirst({ where: and(eq(habits.id, habitId), eq(habits.userId, userId)) });
  if (!habit) throw new ServiceError("not_found", "Habit not found");
  const minimum = habit.minimumValue ? ` (minimum: ${habit.minimumValue})` : "";
  const [row] = await db
    .insert(tasks)
    .values({
      userId,
      title: `Return to ${habit.title}${minimum}`,
      icon: habit.icon,
      status: "scheduled",
      effort: "easy",
      traits: habit.traits,
      dueAt: new Date(now.getTime() + inDays * 86_400_000),
      lastTouchedAt: now,
    })
    .returning();
  return row!;
}

// ---------------------------------------------------------------- loop summary

/**
 * Where the user is in the growth loop, with what the Today screen shows for it:
 * the active chapter, a slip (if any), level-up suggestions and today's inspiration.
 */
export async function loopSummary(db: Executor, user: UserRow, profile: ProfileRow, today: string, counts: DayCounts) {
  const [chapter, inspirationList, lastActive, habitList, statuses] = await Promise.all([
    activeChapter(db, user.id),
    listInspirations(db, user.id),
    lastActiveDate(db, user.id, today, true),
    db.query.habits.findMany({ where: and(eq(habits.userId, user.id), eq(habits.isArchived, false)), orderBy: [asc(habits.createdAt)] }),
    loadStatuses(db, user.id, today),
  ]);
  const broken = lastActive && lastActive < today ? await streakBrokenBetween(db, user.id, lastActive, today) : false;
  const slip = slipState({ today, lastActive, streakJustLost: broken });
  const evaluated = chapter ? await evaluateChapter(db, user, chapter, today) : null;
  const chapterOut = chapter && evaluated ? chapterView(evaluated.row, await chapterCurrent(db, chapter, statuses), today, evaluated.criteria) : null;
  const levelUps = await accelerations(db, user, habitList, today);
  const rhythm = chapter ? chapterRhythm(await activeDatesSince(db, user.id, chapter.startedOn, today)) : { activeDays: 0, returns: 0 };
  const stageInput = {
    hasChapter: Boolean(chapter),
    inspirationCount: inspirationList.length,
    chapterActiveDays: rhythm.activeDays,
    chapterReturns: rhythm.returns,
    goalMet: chapterOut?.progress.met ?? false,
  };
  const stage = currentStage(stageInput);
  const milestone = nextMilestone(stageInput, chapterOut ? { value: chapterOut.progress.value, target: chapterOut.progress.target } : undefined);
  // Slipped habits: due recently but untouched for a while, lightest first, for the comeback card.
  const slipped = slip.slipped
    ? habitList
        .filter((h) => habitsDueOn([h], user, today).length > 0)
        .sort((a, b) => Number(Boolean(b.minimumValue)) - Number(Boolean(a.minimumValue)))
        .slice(0, 3)
        .map((h) => ({ id: h.id, title: h.title, icon: h.icon, minimumValue: h.minimumValue, trackingType: h.trackingType, targetValue: h.targetValue }))
    : [];
  return {
    stage,
    milestone,
    /** A missed beat and nothing done yet today: Today offers the comeback. The stage itself never drops. */
    comebackNow: slip.slipped && counts.completedCount === 0,
    slip: { ...slip, habits: slipped },
    chapter: chapterOut,
    inspiration: dailyPick(inspirationList, today),
    inspirationCount: inspirationList.length,
    accelerations: levelUps,
    comebacks: profile.comebacks,
    comebackToday: profile.lastComebackOn === today,
    reason: await yourReason(db, user.id, profile, chapter),
  };
}

// ---------------------------------------------------------------- your reason

/**
 * Records that the app was opened today. After two or more days away the next
 * open keeps the "your reason" card waiting until the user dismisses it.
 */
export async function recordOpen(db: Executor, profile: ProfileRow, today: string): Promise<ProfileRow> {
  if (profile.lastOpenOn === today) return profile;
  const away = profile.lastOpenOn ? diffDays(profile.lastOpenOn, today) : 0;
  const reasonAwayDays = reasonLevel(away) > 0 ? away : profile.reasonAwayDays;
  const [row] = await db
    .update(playerProfiles)
    .set({ lastOpenOn: today, reasonAwayDays })
    .where(eq(playerProfiles.userId, profile.userId))
    .returning();
  return row ?? profile;
}

export async function dismissReason(db: Db, userId: string) {
  await db.update(playerProfiles).set({ reasonAwayDays: 0 }).where(eq(playerProfiles.userId, userId));
}

/** The user's own setup answers, shown back after days away. Null when nothing waits or nothing was written. */
async function yourReason(db: Executor, userId: string, profile: ProfileRow, active: ChapterRow | null) {
  const level = reasonLevel(profile.reasonAwayDays);
  if (level === 0) return null;
  const ch =
    active ??
    (await db.query.chapters.findFirst({ where: eq(chapters.userId, userId), orderBy: [desc(chapters.createdAt)] })) ??
    null;
  if (!ch || answersCount(ch) === 0) return null;
  return {
    daysAway: profile.reasonAwayDays,
    level,
    chapterTitle: ch.title,
    chapterNumber: ch.number,
    selfNow: ch.selfNow,
    want: ch.want,
    identity: ch.identity,
    why: ch.why,
  };
}

// ---------------------------------------------------------------- journey page

/** The Journey screen: the loop, chapters, the inspiration wall and what has added up. */
export async function getJourney(db: Db, userId: string, now = new Date()) {
  const { user, profile, today, counts } = await ensureDayReady(db, userId, now);
  const [summary, inspirationList, past, dates, totals, statuses] = await Promise.all([
    loopSummary(db, user, profile, today, counts),
    listInspirations(db, userId),
    db.query.chapters.findMany({ where: and(eq(chapters.userId, userId), eq(chapters.status, "completed")), orderBy: [desc(chapters.completedOn)] }),
    db
      .selectDistinct({ d: completionLogs.logicalDate })
      .from(completionLogs)
      .where(eq(completionLogs.userId, userId))
      .orderBy(asc(completionLogs.logicalDate)),
    db
      .select({ n: count(), minimum: sql<number>`count(*) filter (where ${completionLogs.isMinimum})` })
      .from(completionLogs)
      .where(eq(completionLogs.userId, userId)),
    loadStatuses(db, userId, today),
  ]);

  const activeDates = dates.map((r) => r.d);
  const returns: string[] = [];
  for (let i = 1; i < activeDates.length; i++) {
    if (diffDays(activeDates[i - 1]!, activeDates[i]!) > SLIP_GAP_DAYS) returns.push(activeDates[i]!);
  }
  const weekStart = weekStartOf(today);
  const activeSet = new Set(activeDates);
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = addDays(weekStart, -7 * (11 - i));
    let days = 0;
    for (let d = 0; d < 7; d++) if (activeSet.has(addDays(start, d))) days++;
    return { weekStart: start, activeDays: days };
  });

  const nextNumber = await nextChapterNumber(db, userId);
  const last = past[0] ?? null;
  return {
    today,
    stages: LOOP_STAGES,
    ...summary,
    /** For a new chapter: its number, the prefilled template (null from chapter 6) and last chapter's answers to start from. */
    plan: {
      nextNumber,
      template: templateForNumber(nextNumber),
      previousAnswers: last ? { selfNow: last.selfNow, want: last.want, identity: last.identity, why: last.why } : null,
    },
    inspirations: inspirationList,
    traitLevels: Object.fromEntries(TRAIT_KEYS.map((k) => [k, { level: statuses[k].level.level, tier: statuses[k].tier }])) as Record<TraitKey, { level: number; tier: number }>,
    pastChapters: past.map((c) => chapterView(c, c.goalTarget, today)),
    persistence: {
      currentStreak: profile.currentStreak + (counts.completedCount > 0 ? 1 : 0),
      longestStreak: profile.longestStreak,
      activeDays: activeDates.length,
      firstActiveOn: activeDates[0] ?? null,
      totalCompletions: Number(totals[0]?.n ?? 0),
      minimumCompletions: Number(totals[0]?.minimum ?? 0),
      comebacks: Math.max(profile.comebacks, returns.length),
      recentReturns: returns.slice(-5).reverse(),
      chaptersCompleted: past.length,
      weeks,
    },
  };
}

// ---------------------------------------------------------------- trait evidence

/**
 * Proof of progress per trait: total active days and completions, returns after
 * a week or more away, and the latest actions by name.
 */
export async function traitEvidence(db: Executor, userId: string) {
  const logs = await db
    .select({
      date: completionLogs.logicalDate,
      traits: completionLogs.traits,
      entityType: completionLogs.entityType,
      entityId: completionLogs.entityId,
      isMinimum: completionLogs.isMinimum,
      xp: completionLogs.traitXp,
    })
    .from(completionLogs)
    .where(eq(completionLogs.userId, userId))
    .orderBy(desc(completionLogs.logicalDate), desc(completionLogs.createdAt));
  const [habitList, taskList] = await Promise.all([
    db.select({ id: habits.id, title: habits.title, icon: habits.icon }).from(habits).where(eq(habits.userId, userId)),
    db.select({ id: tasks.id, title: tasks.title, icon: tasks.icon }).from(tasks).where(eq(tasks.userId, userId)),
  ]);
  const names = new Map([...habitList, ...taskList].map((x) => [x.id, x]));

  const out = {} as Record<
    TraitKey,
    { activeDays: number; completions: number; minimumCompletions: number; returns: number; recent: { title: string; icon: string | null; date: string; xp: number; isMinimum: boolean }[] }
  >;
  const daysByTrait = new Map<TraitKey, string[]>();
  for (const k of TRAIT_KEYS) out[k] = { activeDays: 0, completions: 0, minimumCompletions: 0, returns: 0, recent: [] };
  for (const l of logs) {
    for (const t of l.traits) {
      if (!isTraitKey(t)) continue;
      const e = out[t];
      e.completions++;
      if (l.isMinimum) e.minimumCompletions++;
      const list = daysByTrait.get(t) ?? [];
      if (list.at(-1) !== l.date) list.push(l.date);
      daysByTrait.set(t, list);
      if (e.recent.length < 5) {
        const n = names.get(l.entityId);
        e.recent.push({ title: n?.title ?? (l.entityType === "habit" ? "Habit" : "Task"), icon: n?.icon ?? null, date: l.date, xp: l.xp[t] ?? 0, isMinimum: l.isMinimum });
      }
    }
  }
  for (const [t, list] of daysByTrait) {
    out[t].activeDays = list.length;
    // list is newest first; a gap of 7+ days before a date is a return.
    for (let i = 0; i < list.length - 1; i++) if (diffDays(list[i + 1]!, list[i]!) >= 7) out[t].returns++;
  }
  return out;
}
