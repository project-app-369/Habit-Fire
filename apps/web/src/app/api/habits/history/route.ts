import { habitHistory } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

/** Days each habit was done in the last `days` days (default 42), for the week and month views. */
export const GET = route(async (req) => {
  const user = await requireUser();
  const days = Number(new URL(req.url).searchParams.get("days") ?? 42);
  return habitHistory(getDb(), user.id, Number.isFinite(days) ? days : 42);
});
