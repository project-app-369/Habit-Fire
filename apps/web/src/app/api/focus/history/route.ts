import { getFocusHistory } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

/** Focus sessions and per-day totals for the last N days: /api/focus/history?days=30 (1-366). */
export const GET = route(async (req) => {
  const user = await requireUser();
  const days = Number(new URL(req.url).searchParams.get("days")) || 30;
  return getFocusHistory(getDb(), user.id, days);
});
