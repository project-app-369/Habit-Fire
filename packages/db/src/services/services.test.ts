import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { getUserForToken, loginUser, registerUser } from "./auth.js";
import { createHabit, createTask, updateHabit, updateSettings } from "./crud.js";
import { recordCompletion, recordHabitProgress, undoCompletion } from "./completions.js";
import { getProfile, getTodayState } from "./state.js";
import { getActivity } from "./activity.js";
import { getHabitHistory } from "./habit-history.js";
import { createCustomTrait, getTraitCatalog } from "./trait-catalog.js";
import { logFocusSession, getFocusSummary } from "./focus.js";
import { getDailyReflections, saveDailyReflection } from "./reflections.js";
import { equipPattern, getShop, purchaseItem } from "./shop.js";
import { getAppearance, getTraitOverview } from "./traits.js";
import { getJourney, updateJourney } from "./journey.js";
import { ServiceError } from "./errors.js";
import { completionLogs, growthJourneys, habits, playerProfiles, traitProgress } from "../schema.js";
import { addDays, traitLevelThreshold } from "@habit-fire/core";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
if (new URL(url).pathname !== "/habit_fire_test") throw new Error("Refusing to reset a non-test database");
let db: Db;

// A fixed clock: Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC).
const T0 = new Date("2026-11-27T03:00:00.000Z");
const hoursLater = (h: number, from = T0) => new Date(from.getTime() + h * 3_600_000);
const daysLater = (d: number) => hoursLater(d * 24);

async function newUser(now = T0) {
  const email = `u${randomUUID().slice(0, 8)}@test.dev`;
  const res = await registerUser(db, { email, password: "correct-horse", displayName: "Tester", timezone: "Asia/Saigon" }, now);
  return { ...res, email };
}

/**
 * Creates a habit as if it were made at the fixed clock. Habits only count as due from the
 * day they were created, so a real-time createdAt after T0 would drop them from T0's queue.
 */
async function habitAtT0(userId: string, input: Parameters<typeof createHabit>[2], at = T0) {
  const row = await createHabit(db, userId, input);
  const [dated] = await db.update(habits).set({ createdAt: at }).where(eq(habits.id, row.id)).returning();
  return dated!;
}

function complete(userId: string, entityType: "habit" | "task", entityId: string, now = T0, extra: Partial<{ isMinimum: boolean; idempotencyKey: string }> = {}) {
  return recordCompletion(
    db,
    userId,
    { entityType, entityId, idempotencyKey: extra.idempotencyKey ?? randomUUID(), isMinimum: extra.isMinimum ?? false },
    now,
  );
}

beforeAll(async () => {
  db = createDbClient(url, { max: 5 });
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`create schema public`);
  await runMigrations(db);
});

afterAll(async () => {
  await db.$close();
});

describe("auth", () => {
  it("registers, logs in and resolves sessions", async () => {
    const { user, token, email } = await newUser();
    expect((await getUserForToken(db, token))?.id).toBe(user.id);
    expect(await getUserForToken(db, "bogus")).toBeNull();

    const login = await loginUser(db, { email, password: "correct-horse" });
    expect(login.user.id).toBe(user.id);
    await expect(loginUser(db, { email, password: "wrong-pass" })).rejects.toBeInstanceOf(ServiceError);
    await expect(
      registerUser(db, { email, password: "another-pass", displayName: "Dup" }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("custom traits and habit modes", () => {
  it("keeps custom types account-scoped, awards their XP and undoes it", async () => {
    const {user}=await newUser(); const {user:other}=await newUser();
    const catalog=await createCustomTrait(db,user.id,{name:"Âm nhạc",color:"#a855f7",icon:"🎵"});
    const key=catalog.at(-1)!.key;
    expect((await getTraitCatalog(db,other.id)).some(t=>t.key===key)).toBe(false);
    await expect(createHabit(db,other.id,{title:"No access",trackingType:"binary",targetValue:1,frequencyRule:"daily",effort:"easy",traits:[key],timeBucket:"anytime"})).rejects.toMatchObject({code:"bad_request"});
    const h=await habitAtT0(user.id,{title:"Piano",trackingType:"binary",targetValue:1,frequencyRule:"daily",effort:"easy",traits:[key],timeBucket:"anytime"});
    const result=await complete(user.id,"habit",h.id);expect(result.traitGains.some(g=>g.trait===key&&g.name==="Âm nhạc")).toBe(true);
    expect((await getTraitOverview(db,user.id,T0)).traits.find(t=>t.key===key)!.xp).toBeGreaterThan(0);
    await undoCompletion(db,user.id,"habit",h.id,T0);
    expect((await getTraitOverview(db,user.id,T0)).traits.find(t=>t.key===key)!.xp).toBe(0);
  });
  it("persists counter units and completes Pomodoro goals only after full configured sessions", async()=>{
    const {user}=await newUser();
    const c=await createHabit(db,user.id,{title:"Read",trackingType:"counter",targetValue:20,unit:"trang",frequencyRule:"daily",effort:"easy",traits:[],timeBucket:"anytime"});
    expect((await updateHabit(db,user.id,c.id,{unit:"chương"})).unit).toBe("chương");
    const h=await habitAtT0(user.id,{title:"Focus",trackingType:"pomodoro",targetValue:2,pomodoroMinutes:5,estimatedPomodoros:2,frequencyRule:"daily",effort:"easy",traits:[],timeBucket:"anytime"});
    const log=(durationSec:number,completed:boolean)=>logFocusSession(db,user.id,{entityType:"habit",entityId:h.id,plannedSec:300,durationSec,completed},T0);
    await log(120,false);await log(120,true);
    expect((await getTodayState(db,user.id,T0)).queue.find(q=>q.id===h.id)!.progressValue).toBe(0);
    await log(300,true);expect((await getTodayState(db,user.id,T0)).queue.find(q=>q.id===h.id)!.done).toBe(false);
    await log(300,true);expect((await getTodayState(db,user.id,T0)).queue.find(q=>q.id===h.id)!.done).toBe(true);
    expect((await getFocusSummary(db,user.id,T0)).pomodoros).toBe(2);
    await recordHabitProgress(db,user.id,h.id,-1,T0);expect((await getTodayState(db,user.id,T0)).queue.find(q=>q.id===h.id)!.done).toBe(false);
  });
});

describe("daily reflections", () => {
  it("updates today's reflection without duplicates and retains prior days", async () => {
    const { user } = await newUser();
    await saveDailyReflection(db, user.id, { mood: 3, satisfied: false, note: "Một ngày khó" }, T0);
    const updated = await saveDailyReflection(db, user.id, { mood: 6, satisfied: true, note: "Đã quay lại" }, T0);
    expect(updated.recent).toHaveLength(1);
    expect(updated.entry).toMatchObject({ mood: 6, satisfied: true, note: "Đã quay lại", day: "2026-11-27" });
    const tomorrow = await saveDailyReflection(db, user.id, { mood: 5, satisfied: true, note: "" }, daysLater(1));
    expect(tomorrow.recent).toHaveLength(2);
    expect(tomorrow.entry?.day).toBe("2026-11-28");
    const { user: other } = await newUser();
    expect((await getDailyReflections(db, other.id, T0)).recent).toEqual([]);
  });
  it("records server-derived task/habit outcomes and preserves them after undo", async () => {
    const { user } = await newUser();
    const habit = await habitAtT0(user.id, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: [], timeBucket: "anytime" });
    await complete(user.id, "habit", habit.id);
    const saved = await saveDailyReflection(db, user.id, { mood: 6, satisfied: true, note: "" }, T0);
    expect(saved.entry?.outcome.habitsDone).toBe(1);
    await undoCompletion(db, user.id, "habit", habit.id, T0);
    const next = await getDailyReflections(db, user.id, T0);
    expect(next.entry?.outcome.habitsDone).toBe(1);
    expect(next.currentOutcome.habitsDone).toBe(0);
  });
});

describe("habit library history and notes", () => {
  it("returns a complete calendar year including leap days and isolates yearly activity", async () => {
    const owner = await newUser();
    const other = await newUser();
    const habit = await habitAtT0(owner.user.id, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: [], timeBucket: "anytime" });
    await complete(owner.user.id, "habit", habit.id);
    const year = await getActivity(db, owner.user.id, T0, 2026);
    expect(year.days).toHaveLength(365);
    expect(year.days[0]?.date).toBe("2026-01-01");
    expect(year.days.at(-1)?.date).toBe("2026-12-31");
    expect(year.days.find((d) => d.date === "2026-11-27")?.habitIds).toContain(habit.id);
    expect((await getActivity(db, other.user.id, T0, 2026)).days.every((d) => d.completedCount === 0)).toBe(true);
    const leap = await getActivity(db, owner.user.id, T0, 2024);
    expect(leap.days).toHaveLength(366);
    expect(leap.days.find((d) => d.date === "2024-02-29")).toBeDefined();
    expect(leap.days.every((d) => d.completedCount === 0)).toBe(true);
    await expect(getActivity(db, owner.user.id, T0, 1999)).rejects.toMatchObject({ code: "bad_request" });
    await expect(getActivity(db, owner.user.id, T0, NaN)).rejects.toMatchObject({ code: "bad_request" });
  });
  it("bounds history by date and account, includes minimum days and reflects undo", async () => {
    const owner = await newUser();
    const other = await newUser();
    const habit = await habitAtT0(owner.user.id, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["knowledge"], timeBucket: "anytime" });
    await complete(owner.user.id, "habit", habit.id);
    await complete(owner.user.id, "habit", habit.id, daysLater(1), { isMinimum: true });
    const history = await getHabitHistory(db, owner.user.id, "2026-11-27", "2026-11-28", daysLater(1));
    expect(history.today).toBe("2026-11-28");
    expect(history.completions).toHaveLength(2);
    expect(history.completions.find((c) => c.date === "2026-11-28")?.isMinimum).toBe(true);
    expect((await getHabitHistory(db, owner.user.id, "2026-11-28", "2026-11-28", daysLater(1))).completions).toHaveLength(1);
    expect((await getHabitHistory(db, other.user.id, "2026-11-27", "2026-11-28", daysLater(1))).completions).toEqual([]);
    await undoCompletion(db, owner.user.id, "habit", habit.id, daysLater(1));
    expect((await getHabitHistory(db, owner.user.id, "2026-11-28", "2026-11-28", daysLater(1))).completions).toEqual([]);
  });

  it("rejects invalid, reversed and unbounded history ranges", async () => {
    const { user } = await newUser();
    await expect(getHabitHistory(db, user.id, undefined, "bad", T0)).rejects.toMatchObject({ code: "bad_request" });
    for (const [from, to] of [["2026-02-30", "2026-03-02"], ["2026-11-29", "2026-11-28"], ["2010-01-01", "2026-11-29"], ["bad", "2026-11-29"]]) {
      await expect(getHabitHistory(db, user.id, from, to, T0)).rejects.toMatchObject({ code: "bad_request" });
    }
  });

  it("returns account-scoped habit history across multiple years", async () => {
    const { user } = await newUser();
    const history = await getHabitHistory(db, user.id, "2024-01-01", "2026-12-31", T0);
    expect(history.from).toBe("2024-01-01");
    expect(history.to).toBe("2026-12-31");
    expect(history.completions).toEqual([]);
  });

  it("persists Vietnamese notes and compact flat icon colors through create and update", async () => {
    const { user } = await newUser();
    const habit = await createHabit(db, user.id, { title: "Đọc sách", notes: "Mỗi ngày một chương", icon: "f:book:#60a5fa", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: [], timeBucket: "anytime" });
    expect(habit.notes).toBe("Mỗi ngày một chương");
    expect(habit.icon).toBe("f:book:#60a5fa");
    const saved = await updateHabit(db, user.id, habit.id, { notes: "Bắt đầu từ 5 phút", icon: "📚" });
    expect(saved.notes).toBe("Bắt đầu từ 5 phút");
    expect(saved.icon).toBe("📚");
    const other = await newUser();
    await expect(updateHabit(db, other.user.id, habit.id, { notes: "foreign" })).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("completion loop", () => {
  let userId: string;
  beforeEach(async () => {
    userId = (await newUser()).user.id;
  });

  it("awards XP, refuses double completion and is idempotent", async () => {
    const h1 = await habitAtT0(userId, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "medium", traits: ["knowledge"], timeBucket: "evening" });
    await habitAtT0(userId, { title: "Run", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "hard", traits: ["fitness"], timeBucket: "morning" });

    const key = randomUUID();
    const first = await complete(userId, "habit", h1.id, T0, { idempotencyKey: key });
    // 1 of 2 done → ratio 0.5 → steady rhythm x1.1; no momentum. 25 * 1.1 = 27.5 → 28
    expect(first.xpAwarded).toBe(28);
    expect(first.badgesUnlocked.map((a) => a.key)).toContain("first_step");
    expect(first.traitGains).toMatchObject([{ trait: "knowledge", xp: 28, level: 1 }]);

    const replay = await complete(userId, "habit", h1.id, T0, { idempotencyKey: key });
    expect(replay.duplicate).toBe(true);
    await expect(complete(userId, "habit", h1.id)).rejects.toMatchObject({ code: "conflict" });

    const state = await getTodayState(db, userId, T0);
    expect(state.queue).toHaveLength(2);
    expect(state.day.rhythm).toBe("steady");
    expect(state.traits.find((t) => t.key === "knowledge")?.xp).toBe(28);
    expect(state.queue.find((q) => q.id === h1.id)?.done).toBe(true);
  });

  it("applies momentum and complete-day multipliers", async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) {
      ids.push((await createTask(db, userId, { title: `T${i}`, status: "today", effort: "medium", traits: ["creativity"], isMit: false })).id);
    }
    await complete(userId, "task", ids[0]!, T0);
    await complete(userId, "task", ids[1]!, hoursLater(0.1));
    const third = await complete(userId, "task", ids[2]!, hoursLater(0.2));
    // 3/3 → complete day x1.5; 2 completions in window → momentum x1.25
    expect(third.rhythmMultiplier).toBe(1.5);
    expect(third.momentumMultiplier).toBe(1.25);
    expect(third.xpAwarded).toBe(Math.round(25 * 1.5 * 1.25));
    expect(third.badgesUnlocked.map((a) => a.key)).toContain("complete_1");
  });

  it("undoes a completion and returns the task to today", async () => {
    const t = await createTask(db, userId, { title: "Ship", status: "today", effort: "hard", traits: ["creativity"], isMit: true });
    const res = await complete(userId, "task", t.id);
    const before = await getTodayState(db, userId, T0);
    await undoCompletion(db, userId, "task", t.id, T0);
    const after = await getTodayState(db, userId, T0);
    expect(after.profile.totalXp).toBe(before.profile.totalXp - res.xpAwarded - 0); // quest/badge payouts are kept
    expect(after.traits.find((x) => x.key === "creativity")?.xp).toBe(0);
    expect(after.queue.find((q) => q.id === t.id)?.done).toBe(false);
  });

  it("auto-completes counter habits at the target", async () => {
    const h = await habitAtT0(userId, { title: "Water", frequencyRule: "daily", trackingType: "counter", targetValue: 8, minimumValue: 4, effort: "easy", traits: ["fitness"], timeBucket: "anytime" });
    const a = await recordHabitProgress(db, userId, h.id, 5, T0);
    expect(a.completion).toBeNull();
    const b = await recordHabitProgress(db, userId, h.id, 3, hoursLater(1));
    expect(b.value).toBe(8);
    expect(b.completion?.xpAwarded).toBeGreaterThan(0);
    const c = await recordHabitProgress(db, userId, h.id, 1, hoursLater(2));
    expect(c.completion).toBeNull();
  });

  it("gives half reward for the minimum version", async () => {
    const h = await habitAtT0(userId, { title: "Deep work", frequencyRule: "daily", trackingType: "duration", targetValue: 50, minimumValue: 10, effort: "intense", traits: ["focus"], timeBucket: "morning" });
    const res = await complete(userId, "habit", h.id, T0, { isMinimum: true });
    // only item → complete day x1.5, minimum x0.5 → 100 * 1.5 * 0.5 = 75
    expect(res.xpAwarded).toBe(75);
  });

  it.each(["counter", "duration"] as const)("reverts a %s completion and its rewards when progress falls below target", async (trackingType) => {
    const h = await habitAtT0(userId, { title: "Measured practice", frequencyRule: "daily", trackingType, targetValue: 8, effort: "easy", traits: ["knowledge"], timeBucket: "anytime" });
    const first = await recordHabitProgress(db, userId, h.id, 8, T0);
    expect(first.completion).not.toBeNull();
    const completed = await getTodayState(db, userId, T0);
    const removed = await recordHabitProgress(db, userId, h.id, -3, hoursLater(1));
    expect(removed.value).toBe(5);
    const reduced = await getTodayState(db, userId, T0);
    const item = reduced.queue.find(q => q.id === h.id)!;
    expect(item.done).toBe(false);
    expect(item.progressValue).toBe(5);
    expect(reduced.profile.totalXp).toBe(completed.profile.totalXp - first.completion!.xpAwarded);
    expect(reduced.profile.coins).toBe(completed.profile.coins - first.completion!.coinsAwarded);
    const restored = await recordHabitProgress(db, userId, h.id, 3, hoursLater(2));
    expect(restored.completion).not.toBeNull();
    const extra = await recordHabitProgress(db, userId, h.id, 1, hoursLater(3));
    expect(extra.completion).toBeNull();
    expect((await getTodayState(db, userId, hoursLater(3))).queue.find(q => q.id === h.id)?.done).toBe(true);
  });
});

describe("day rollover", () => {
  it("extends streaks, burns shields and breaks streaks", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Meditate", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["knowledge"], timeBucket: "morning" });

    await complete(user.id, "habit", h.id, T0); // day 0 done
    await complete(user.id, "habit", h.id, daysLater(1)); // day 1 done
    let state = await getTodayState(db, user.id, daysLater(2));
    expect(state.profile.currentStreak).toBe(2);
    expect(state.profile.streakShields).toBe(1);

    // day 2 missed → shield burns; day 3 missed → streak breaks
    state = await getTodayState(db, user.id, daysLater(3));
    expect(state.profile.currentStreak).toBe(2);
    expect(state.profile.streakShields).toBe(0);
    state = await getTodayState(db, user.id, daysLater(4));
    expect(state.profile.currentStreak).toBe(0);
    expect(state.profile.longestStreak).toBe(2);

    const profile = await getProfile(db, user.id, daysLater(4));
    const outcomes = profile.heatmap.slice(-5).map((d) => d.outcome);
    expect(outcomes).toEqual(["kept", "kept", "shielded", "broken", "pending"]);
  });

  it("respects the 4 AM reset in the user's timezone", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Journal", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["knowledge"], timeBucket: "evening" });
    // 02:00 Saigon on Nov 28 still counts as Nov 27.
    const lateNight = new Date("2026-11-27T19:00:00.000Z");
    await complete(user.id, "habit", h.id, T0);
    await expect(complete(user.id, "habit", h.id, lateNight)).rejects.toMatchObject({ code: "conflict" });
    const state = await getTodayState(db, user.id, lateNight);
    expect(state.today).toBe("2026-11-27");
  });

  it("moves scheduled tasks into today and extinguishes stale ones", async () => {
    const { user } = await newUser();
    const scheduled = await createTask(db, user.id, { title: "Dentist", status: "scheduled", dueAt: daysLater(1).toISOString(), effort: "easy", traits: ["fitness"], isMit: false });
    const stale = await createTask(db, user.id, { title: "Someday", status: "inbox", effort: "easy", traits: ["creativity"], isMit: false });
    let state = await getTodayState(db, user.id, T0);
    expect(state.queue.some((q) => q.id === scheduled.id)).toBe(false);
    state = await getTodayState(db, user.id, daysLater(1));
    expect(state.queue.some((q) => q.id === scheduled.id)).toBe(true);
    // created at real "now"; jump far ahead so it is stale
    await getTodayState(db, user.id, new Date(Date.now() + 15 * 86_400_000));
    const rows = await db.query.tasks.findFirst({ where: (t, { eq }) => eq(t.id, stale.id) });
    expect(rows?.status).toBe("extinguished");
  });
});

describe("quests", () => {
  it("generates daily quests and a weekly challenge, and pays out on completion", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Stretch", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["fitness"], timeBucket: "morning" });
    const state = await getTodayState(db, user.id, T0);
    expect(state.quests.filter((q) => q.questType === "daily")).toHaveLength(3);
    expect(state.quests.filter((q) => q.questType === "weekly")).toHaveLength(1);
    expect(state.quests.some((q) => q.trait === "fitness")).toBe(true);
    const res = await complete(user.id, "habit", h.id, T0);
    // "complete 1 item" quest is finished by the only item
    expect(res.questsCompleted.length).toBeGreaterThanOrEqual(1);
  });
});

describe("shop", () => {
  it("buys and equips patterns, enforces balance and shield cap", async () => {
    const { user } = await newUser();
    await expect(purchaseItem(db, user.id, "contours")).rejects.toMatchObject({ code: "insufficient_funds" });
    await db.update(playerProfiles).set({ coins: 1000 }).where(sql`${playerProfiles.userId} = ${user.id}`);
    await expect(equipPattern(db, user.id, "contours")).rejects.toMatchObject({ code: "forbidden" });
    await expect(equipPattern(db, user.id, "streak_shield")).rejects.toMatchObject({ code: "bad_request" });
    await purchaseItem(db, user.id, "contours");
    await expect(purchaseItem(db, user.id, "contours")).rejects.toMatchObject({ code: "conflict" });
    const shop = await equipPattern(db, user.id, "contours");
    expect(shop.activePattern).toBe("contours");
    expect((await getAppearance(db, user.id, T0)).pattern).toBe("contours");
    await purchaseItem(db, user.id, "streak_shield");
    await purchaseItem(db, user.id, "streak_shield");
    await expect(purchaseItem(db, user.id, "streak_shield")).rejects.toMatchObject({ code: "conflict" });
    const after = await getShop(db, user.id);
    expect(after.coins).toBe(1000 - 200 - 240);
    expect(after.streakShields).toBe(3);
  });

  it("keeps archived habits out of the queue", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Old", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["knowledge"], timeBucket: "anytime" });
    await updateHabit(db, user.id, h.id, { isArchived: true });
    const state = await getTodayState(db, user.id, T0);
    expect(state.queue).toHaveLength(0);
  });

  it("keeps the icon the user picked and never sets one on its own", async () => {
    const { user } = await newUser();
    const plain = await habitAtT0(user.id, { title: "Walk", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["fitness"], timeBucket: "anytime" });
    expect(plain.icon).toBeNull();
    const h = await habitAtT0(user.id, { title: "Read", icon: "📚", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["knowledge"], timeBucket: "anytime" });
    const t = await createTask(db, user.id, { title: "Plan", icon: "🗓️", status: "today", effort: "easy", traits: ["creativity"], isMit: false });
    const state = await getTodayState(db, user.id, T0);
    expect(state.queue.find((q) => q.id === h.id)?.icon).toBe("📚");
    expect(state.queue.find((q) => q.id === t.id)?.icon).toBe("🗓️");
    expect(state.queue.find((q) => q.id === plain.id)?.icon).toBeNull();
    expect((await updateHabit(db, user.id, h.id, { icon: null })).icon).toBeNull();
  });
});

describe("activity", () => {
  it("sums focus minutes per day and computes period streaks", async () => {
    const { user } = await newUser();
    const deep = await habitAtT0(user.id, { title: "Deep work", frequencyRule: "daily", trackingType: "duration", targetValue: 50, minimumValue: 10, effort: "hard", traits: ["focus"], timeBucket: "morning" });
    const read = await habitAtT0(user.id, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["knowledge"], timeBucket: "evening" });

    // Fri 11-27: 20 min; Sat 11-28: 55 min (auto-completes); Sun 11-29: read only.
    await recordHabitProgress(db, user.id, deep.id, 20, T0);
    await recordHabitProgress(db, user.id, deep.id, 55, daysLater(1));
    await complete(user.id, "habit", read.id, daysLater(2));

    const a = await getActivity(db, user.id, daysLater(2));
    const byDate = new Map(a.days.map((d) => [d.date, d]));
    expect(a.today).toBe("2026-11-29");
    expect(a.from <= "2025-12-01").toBe(true);
    expect(byDate.get("2026-11-27")).toMatchObject({ focusMinutes: 20, level: 2, completedCount: 0 });
    expect(byDate.get("2026-11-28")).toMatchObject({ focusMinutes: 55, level: 3, completedCount: 1 });
    expect(byDate.get("2026-11-29")).toMatchObject({ focusMinutes: 0, level: 0, habitIds: [read.id] });
    // Week of Mon 11-23 has 3 active days → meets the default weekly goal of 3.
    expect(a.streaks.weekly.current).toBe(1);
    expect(a.streaks.weekly.currentPeriod.activeDays).toBe(3);
    expect(a.totals).toMatchObject({ focusMinutes: 75, focusDays: 2, activeDays: 3 });
    expect(a.runs.at(-1)).toMatchObject({ start: "2026-11-27", end: "2026-11-29", length: 3 });
  });
});

describe("personal traits", () => {
  it("splits XP over linked traits and pays a coin reward on trait level-ups only once", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Run with a friend", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "intense", traits: ["fitness", "charisma"], timeBucket: "morning" });
    const res = await complete(user.id, "habit", h.id, T0);
    // only item → x1.5 → 150 XP; two traits get 70% each = 105
    expect(res.xpAwarded).toBe(150);
    expect(res.traitGains.map((g) => [g.trait, g.xp])).toEqual([["fitness", 105], ["charisma", 105]]);
    expect(res.traitGains.every((g) => g.level === 3 && g.leveledUp)).toBe(true);
    expect(res.traitCoins).toBeGreaterThan(0);

    await undoCompletion(db, user.id, "habit", h.id, T0);
    const rows = await db.query.traitProgress.findMany({ where: eq(traitProgress.userId, user.id) });
    expect(rows.map((r) => r.xp)).toEqual([0, 0]);
    const again = await complete(user.id, "habit", h.id, T0);
    expect(again.traitCoins).toBe(0); // levels 2-3 were already paid
  });

  it("holds a trait at the gate until consistency is shown, then evolves it with a badge", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Meditate", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["resilience"], timeBucket: "morning" }, daysLater(-30));
    // Lots of XP but no history: level is held at the Developing gate (level 3), tier stays Novice.
    await db.insert(traitProgress).values({ userId: user.id, trait: "resilience", xp: traitLevelThreshold(5) });
    let overview = await getTraitOverview(db, user.id, T0);
    let r = overview.traits.find((t) => t.key === "resilience")!;
    expect(r.tier).toBe(0);
    expect(r.gated).toBe(true);
    expect(r.level.level).toBe(3);
    expect(r.nextGate?.activeDays28.met).toBe(false);

    // Back-fill 6 active days over two weeks, then one more completion opens the gate.
    const days = [-13, -11, -9, -6, -4, -2];
    await db.insert(completionLogs).values(
      days.map((d) => ({
        userId: user.id, entityType: "habit", entityId: randomUUID(), traits: ["resilience"], traitXp: { resilience: 10 },
        logicalDate: addDays("2026-11-27", d), idempotencyKey: randomUUID(), xpAwarded: 10, coinsAwarded: 2,
      })),
    );
    const res = await complete(user.id, "habit", h.id, T0);
    const gain = res.traitGains.find((g) => g.trait === "resilience")!;
    expect(gain.evolvedTo).toMatchObject({ tier: 1, name: "Developing" });
    expect(res.badgesUnlocked.map((b) => b.key)).toContain("tier:resilience:1");
    overview = await getTraitOverview(db, user.id, T0);
    r = overview.traits.find((t) => t.key === "resilience")!;
    expect(r.tier).toBe(1);
    expect(r.badgesEarned).toBe(1);
    expect(r.level.level).toBeGreaterThanOrEqual(5);
  });

  it("reports month-over-month XP, trends and a background drawn from the traits", async () => {
    const { user } = await newUser();
    await db.insert(completionLogs).values([
      { d: "2026-11-20", t: { focus: 60 } },
      { d: "2026-11-10", t: { focus: 40, knowledge: 20 } },
      { d: "2026-10-05", t: { knowledge: 120 } },
    ].map(({ d, t }) => ({ userId: user.id, entityType: "task", entityId: randomUUID(), traits: Object.keys(t), traitXp: t, logicalDate: d, idempotencyKey: randomUUID(), xpAwarded: 50, coinsAwarded: 5 })));
    const o = await getTraitOverview(db, user.id, T0);
    expect(o.months.at(-1)).toBe("2026-11");
    const focus = o.traits.find((t) => t.key === "focus")!;
    expect(focus.months.at(-1)?.xp).toBe(100);
    expect(focus.trend.direction).toBe("new");
    const knowledge = o.traits.find((t) => t.key === "knowledge")!;
    expect(knowledge.months.at(-2)?.xp).toBe(120);
    expect(knowledge.trend.direction).toBe("down");
    expect(o.appearance.stops[0]?.trait).toBe("focus");
    expect(o.ranking[0]).toBe("focus");
  });
});

describe("Codex journey", () => {
  it("persists an account-scoped plan and rejects stale edits", async () => {
    const { user } = await newUser();
    const other = (await newUser()).user;
    const first = await getJourney(db, user.id, T0);
    const plan = { ...first.document.chapter.plan, identity: "A patient learner", traits: ["knowledge" as const], target: 1 };
    const saved = await updateJourney(db, user.id, { action: "save", version: first.version, plan }, T0);
    expect(saved.document.chapter.plan.identity).toBe("A patient learner");
    await expect(updateJourney(db, user.id, { action: "save", version: first.version, plan }, T0)).rejects.toMatchObject({ code: "conflict" });
    expect((await getJourney(db, other.id, T0)).document.chapter.plan.identity).toBe("");
  });

  it("uses actual linked actions, supports undo and archives an achieved chapter", async () => {
    const { user } = await newUser();
    const first = await getJourney(db, user.id, T0);
    let journey = await updateJourney(db, user.id, { action: "save", version: 0, plan: { ...first.document.chapter.plan, identity: "A learner", traits: ["knowledge"], target: 1 } }, T0);
    const task = await createTask(db, user.id, { title: "Read a chapter", traits: ["knowledge"], effort: "easy" });
    const otherTask = await createTask(db, user.id, { title: "Unrelated", traits: ["fitness"], effort: "easy" });
    await complete(user.id, "task", otherTask.id);
    expect((await getJourney(db, user.id, daysLater(1))).evidence.completions).toBe(0);
    await complete(user.id, "task", task.id);
    journey = await getJourney(db, user.id, daysLater(1));
    expect(journey.evidence.completions).toBe(1);
    expect(journey.evidence.recent[0]?.title).toBe("Read a chapter");
    const traits = await getTraitOverview(db, user.id, daysLater(1));
    expect(traits.traits.find(t => t.key === "knowledge")?.evidence[0]?.title).toBe("Read a chapter");
    await undoCompletion(db, user.id, "task", task.id, T0);
    expect((await getJourney(db, user.id, daysLater(1))).evidence.completions).toBe(0);
    await expect(updateJourney(db, user.id, { action: "achieve", version: journey.version, review: "I learned how to begin." }, daysLater(1))).rejects.toMatchObject({ code: "bad_request" });
    await complete(user.id, "task", task.id);
    const reviewAt = daysLater(1);
    journey = await updateJourney(db, user.id, { action: "achieve", version: journey.version, review: "I learned how to begin." }, reviewAt);
    expect(journey.document.chapter.stage).toBe("achievement");
    journey = await updateJourney(db, user.id, { action: "next", version: journey.version }, reviewAt);
    expect(journey.document.chapter.number).toBe(2);
    expect(journey.document.history[0]?.review).toBe("I learned how to begin.");
    expect(journey.evidence.completions).toBe(0);
  });

  it("allows only one concurrent update for the same version", async () => {
    const { user } = await newUser();
    const first = await getJourney(db, user.id, T0);
    await updateJourney(db, user.id, {action:"save",version:0,plan:{...first.document.chapter.plan,identity:"A learner",traits:["knowledge"]}}, T0);
    const results = await Promise.allSettled([
      updateJourney(db, user.id, { action: "advance", version: 1 }, T0),
      updateJourney(db, user.id, { action: "recover", version: 1 }, T0),
    ]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect((await getJourney(db, user.id, T0)).version).toBe(2);
  });

  it("reads legacy stages compatibly and persists the new stage on the next command", async () => {
    const { user } = await newUser();
    const first = await getJourney(db, user.id, T0);
    const legacy = {...first.document,chapter:{...first.document.chapter,stage:"resilience"}} as unknown as typeof first.document;
    await db.update(growthJourneys).set({document:legacy}).where(eq(growthJourneys.userId,user.id));
    const loaded = await getJourney(db, user.id, T0);
    expect(loaded.document.chapter.stage).toBe("recovery");
    expect(loaded.version).toBe(0);
    const saved = await updateJourney(db,user.id,{action:"save",version:loaded.version,plan:loaded.document.chapter.plan},T0);
    expect(saved.document.chapter.stage).toBe("recovery");
    expect(saved.version).toBe(1);
  });
});

describe("Codex requirement sync",()=>{
 it("keeps counter and Pomodoro progress and targets separate when switching",async()=>{
 const {user}=await newUser();const h=await habitAtT0(user.id,{title:"Independent counts",frequencyRule:"daily",trackingType:"counter",targetValue:8,unit:"glasses",effort:"easy",traits:[],timeBucket:"anytime"});
 await recordHabitProgress(db,user.id,h.id,5,T0);
 await updateHabit(db,user.id,h.id,{trackingType:"pomodoro",targetValue:3});
 let q=(await getTodayState(db,user.id,T0)).queue.find(q=>q.id===h.id)!;expect(q.progressValue).toBe(0);expect(q.targetValue).toBe(3);
 await recordHabitProgress(db,user.id,h.id,1,T0);
 const counter=await updateHabit(db,user.id,h.id,{trackingType:"counter"});expect(counter.targetValue).toBe(8);
 q=(await getTodayState(db,user.id,T0)).queue.find(q=>q.id===h.id)!;expect(q.progressValue).toBe(5);
 await updateHabit(db,user.id,h.id,{trackingType:"pomodoro"});q=(await getTodayState(db,user.id,T0)).queue.find(q=>q.id===h.id)!;expect(q.progressValue).toBe(1);expect(q.targetValue).toBe(3);
 });
 it("persists exact account break lengths and rejects invalid time zones",async()=>{const {user}=await newUser();const saved=await updateSettings(db,user.id,{focusShortMinutes:7,focusLongMinutes:23});expect(saved.focusShortMinutes).toBe(7);expect((await getProfile(db,user.id,T0)).user.focusLongMinutes).toBe(23);await expect(updateSettings(db,user.id,{timezone:"Not/AZone"})).rejects.toMatchObject({code:"bad_request"});});
});
