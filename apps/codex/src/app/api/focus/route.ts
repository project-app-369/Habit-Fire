import { withRewardBalance } from "@/server/reward-balance";
import { logFocusSchema } from "@habit-fire/core";
import { getFocusSummary, logFocusSession } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

/** Today's focus totals (overall and per habit/task). */
export const GET = route(async () => {
  const user = await requireUser();
  return getFocusSummary(getDb(), user.id);
});

/** Logs a finished or stopped-early focus block. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, logFocusSchema);
  return withRewardBalance(logFocusSession(getDb(), user.id, input), user.id);
});
