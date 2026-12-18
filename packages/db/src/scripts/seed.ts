import { eq } from "drizzle-orm";
import { createDbClient } from "../client.js";
import { users } from "../schema.js";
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
  await createHabit(db, user.id, { ...base, title: "Morning mobility (10m)", frequencyRule: "daily", difficultyTier: "spark", attributeTag: "vitality", timeBucket: "morning" });
  await createHabit(db, user.id, { title: "Deep work sprint", frequencyRule: "days:mon,tue,wed,thu,fri", trackingType: "duration", targetValue: 50, stokeValue: 15, difficultyTier: "flame", attributeTag: "focus", timeBucket: "morning" });
  await createHabit(db, user.id, { title: "Drink water (glasses)", frequencyRule: "daily", trackingType: "counter", targetValue: 8, stokeValue: 4, difficultyTier: "spark", attributeTag: "vitality", timeBucket: "anytime" });
  await createHabit(db, user.id, { ...base, title: "Read 15 pages", frequencyRule: "daily", difficultyTier: "ember", attributeTag: "mind", timeBucket: "evening" });
  const project = await createProject(db, user.id, { name: "Habit Fire", colorHex: "#FF6B2C" });
  await createTask(db, user.id, { title: "Ship the Habit Fire MVP", status: "today", difficultyTier: "inferno", attributeTag: "craft", isMit: true, projectId: project.id });
  await createTask(db, user.id, { title: "Reply to emails", status: "today", difficultyTier: "spark", attributeTag: "craft", isMit: false });
  await createTask(db, user.id, { title: "Plan next week", status: "inbox", difficultyTier: "ember", attributeTag: "mind", isMit: false });
  console.log(`Seeded demo user ${email} / habitfire`);
}
if (userId && process.env.SEED_HISTORY !== "0") {
  const added = await seedDemoHistory(db, userId);
  console.log(added ? "Back-filled 240 days of demo history" : "Demo history already present");
}
await db.$close();
