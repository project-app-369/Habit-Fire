import { createDbClient } from "../client.js";
import { runMigrations } from "../migrate.js";

const url = process.env.DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire";
const db = createDbClient(url, { max: 1 });
await runMigrations(db);
console.log("Migrations applied");
await db.$close();
