import { getHabitHistory } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

/** A calendar year of habit check-ins and moods: /api/history?year=2026 (defaults to this year). */
export const GET = route(async (req) => {
  const user = await requireUser();
  const raw = Number(new URL(req.url).searchParams.get("year"));
  const year = Number.isInteger(raw) && raw >= 2000 && raw <= 2100 ? raw : new Date().getFullYear();
  return getHabitHistory(getDb(), user.id, year);
});
