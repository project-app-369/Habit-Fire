import { dailyReflectionSchema } from "@habit-fire/core";
import { getDailyReflections, saveDailyReflection } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";
export const dynamic = "force-dynamic";
export const GET = route(async () =>
  getDailyReflections(getDb(), (await requireUser()).id),
);
export const POST = route(async (req) => {
  const user = await requireUser();
  return saveDailyReflection(
    getDb(),
    user.id,
    await parseBody(req, dailyReflectionSchema),
  );
});
