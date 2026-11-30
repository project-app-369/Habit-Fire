import { eq } from "drizzle-orm";
import { CHAPTER_TEMPLATES } from "@habit-fire/core";
import { createDbClient } from "../client.js";
import { chapters, moodCheckins, users } from "../schema.js";
import { createChapter, createInspiration } from "../services/journey.js";
import { registerUser } from "../services/auth.js";
import { createHabit, createProject, createTask } from "../services/crud.js";
import { seedDemoHistory } from "./history.js";

/** Creates a demo account (demo@habitfire.dev / habitfire) with a few habits and tasks. */
const url = process.env.DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire";
const db = createDbClient(url, { max: 1 });
const email = "demo@habitfire.dev";

const existing = await db.query.users.findFirst({ where: eq(users.email, email) });
let userId = existing?.id;
if (existing) {
  console.log(`Demo user already exists: ${email}`);
} else {
  const { user } = await registerUser(db, {
    email,
    password: "habitfire",
    displayName: "Demo Smith",
    timezone: process.env.SEED_TIMEZONE ?? "Asia/Saigon",
  });
  userId = user.id;
  const base = { trackingType: "binary" as const, targetValue: 1 };
  await createHabit(db, user.id, { ...base, title: "Morning mobility (10m)", icon: "🤸", frequencyRule: "daily", effort: "easy", traits: ["body", "mind"], timeBucket: "morning" });
  await createHabit(db, user.id, { title: "Deep work sprint", icon: "🎯", frequencyRule: "days:mon,tue,wed,thu,fri", trackingType: "pomodoro", targetValue: 2, pomodoroMinutes: 25, effort: "hard", traits: ["discipline", "intellect"], timeBucket: "morning" });
  await createHabit(db, user.id, { title: "Drink water", icon: "💧", frequencyRule: "daily", trackingType: "counter", targetValue: 8, unit: "glasses", minimumValue: 4, effort: "easy", traits: ["healthy"], timeBucket: "anytime" });
  await createHabit(db, user.id, { ...base, title: "Journal 5 minutes", icon: "📓", frequencyRule: "daily", effort: "easy", traits: ["mind"], timeBucket: "evening" });
  await createHabit(db, user.id, { ...base, title: "Read 15 pages", icon: "📚", frequencyRule: "daily", effort: "medium", traits: ["intellect"], timeBucket: "evening" });
  await createHabit(db, user.id, { ...base, title: "Call a friend", icon: "📞", frequencyRule: "days:tue,sat", effort: "medium", traits: ["connection"], timeBucket: "afternoon" });
  await createHabit(db, user.id, { ...base, title: "Sketch for 20 minutes", icon: "✏️", frequencyRule: "days:wed,sun", effort: "medium", traits: ["creativity"], timeBucket: "evening" });
  const project = await createProject(db, user.id, { name: "Habit Fire", colorHex: "#8B93FF" });
  await createTask(db, user.id, {
    title: "Ship the traits update",
    status: "today",
    effort: "intense",
    traits: ["discipline", "creativity"],
    isMit: true,
    projectId: project.id,
    priority: 3,
    estimatedPomodoros: 4,
    tags: ["work"],
    subtasks: [
      { id: "s1", title: "Fix the last bugs", done: true },
      { id: "s2", title: "Write release notes", done: false },
    ],
  });
  await createTask(db, user.id, { title: "Reply to emails", status: "today", effort: "easy", traits: ["career"], isMit: false, priority: 1, estimatedPomodoros: 1 });
  await createTask(db, user.id, { title: "Plan next week", status: "inbox", effort: "medium", traits: ["discipline"], isMit: false, estimatedPomodoros: 2 });
  // A few dated tasks so the smart lists (Overdue, Tomorrow, Next 7 Days) have something to show.
  const day = 86_400_000;
  await createTask(db, user.id, { title: "Renew gym membership", status: "inbox", dueAt: new Date(Date.now() - 2 * day).toISOString(), effort: "easy", traits: ["body"], isMit: false, priority: 2 });
  await createTask(db, user.id, { title: "Study Spanish chapter 4", status: "inbox", dueAt: new Date(Date.now() + day).toISOString(), effort: "medium", traits: ["intellect", "career"], isMit: false, estimatedPomodoros: 3, repeatRule: "weekly", tags: ["learning"] });
  await createTask(db, user.id, { title: "Practice a 3-minute talk", status: "inbox", dueAt: new Date(Date.now() + 3 * day).toISOString(), effort: "medium", traits: ["connection", "discipline"], isMit: false, estimatedPomodoros: 1, repeatRule: "weekly" });
  console.log(`Seeded demo user ${email} / habitfire`);
}
if (userId && process.env.SEED_HISTORY !== "0") {
  const added = await seedDemoHistory(db, userId);
  console.log(added ? "Back-filled 240 days of demo history" : "Demo history already present");
}
if (userId && process.env.SEED_HISTORY !== "0" && !(await db.query.moodCheckins.findFirst({ where: eq(moodCheckins.userId, userId) }))) {
  // Ninety days of mood check-ins, mostly okay-to-good, skipping some days like a real person.
  const rows = [];
  for (let i = 1; i <= 90; i++) {
    if (i % 4 === 0) continue;
    const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    rows.push({ userId, logicalDate: date, mood: 3 + ((i * 7) % 5) });
  }
  await db.insert(moodCheckins).values(rows).onConflictDoNothing();
  console.log("Seeded demo mood check-ins");
}
if (userId && !(await db.query.chapters.findFirst({ where: eq(chapters.userId, userId) }))) {
  const quotes = [
    { kind: "quote" as const, text: "We are what we repeatedly do.", author: "Will Durant", imageUrl: null, traits: ["discipline" as const] },
    { kind: "person" as const, text: "Writes every morning before checking messages, and has done for twenty years.", author: "A writer I admire", imageUrl: null, traits: ["creativity" as const, "discipline" as const] },
    { kind: "quote" as const, text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear", imageUrl: null, traits: [] },
  ];
  for (const q of quotes) await createInspiration(db, userId, q);
  // Chapter 1 from the prefilled plan, with the four setup answers written.
  const foundation = CHAPTER_TEMPLATES[0]!;
  const ch = await createChapter(db, userId, {
    title: "Foundation",
    selfNow: "Someone with good intentions who ends most days feeling scattered.",
    want: "Two calm, focused hours on my own project every weekday.",
    identity: "someone who protects focused time and keeps small promises to myself",
    why: "Finish the side project and stop ending days feeling scattered.",
    focusTraits: [],
    goalKind: "criteria",
    goalTrait: null,
    goalTarget: foundation.criteria.length,
    dueOn: null,
    templateKey: foundation.key,
    lengthDays: foundation.lengthDays,
    criteria: foundation.criteria.map((c, i) => ({ id: `c${i + 1}`, kind: c.kind, target: c.target })),
  });
  const started = new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10);
  const due = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  await db.update(chapters).set({ startedOn: started, dueOn: due }).where(eq(chapters.id, ch.id));
  console.log("Seeded a demo chapter and inspirations");
}
await db.$close();
