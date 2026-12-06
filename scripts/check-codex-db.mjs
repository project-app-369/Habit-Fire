import { createDbClient } from "../packages/db/dist/index.js";

process.loadEnvFile("apps/codex/.env.local");
if (!process.env.DATABASE_URL) throw new Error("Codex DATABASE_URL is missing");
const db = createDbClient(process.env.DATABASE_URL, { max: 1 });
try {
  await db.execute('select codex_focus_short_minutes, codex_focus_long_minutes from users limit 0');
  await db.execute('select codex_counter_target, codex_pomodoro_target from habits limit 0');
  await db.execute('select codex_pomodoros from habit_day_progress limit 0');
  console.log("Codex PostgreSQL and schema are ready");
} catch {
  console.error("Codex PostgreSQL is unavailable or its migrations are missing.");
  process.exitCode = 1;
} finally {
  await db.$close();
}
