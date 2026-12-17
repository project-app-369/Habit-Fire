import { getLeaderboard, isLeaderboardPeriod } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

/** Focus-time ranking of the accounts that joined: /api/leaderboard?period=week|month|all. */
export const GET = route(async (req) => {
  const user = await requireUser();
  const p = new URL(req.url).searchParams.get("period");
  return getLeaderboard(getDb(), user.id, isLeaderboardPeriod(p) ? p : "week");
});
