import { createHabitSchema } from "@habit-fire/core";
import { createHabit, listHabits } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const user = await requireUser();
  const includeArchived = new URL(req.url).searchParams.get("archived") === "1";
  return { habits: await listHabits(getDb(), user.id, { includeArchived }) };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, createHabitSchema);
  return { habit: await createHabit(getDb(), user.id, input) };
});
