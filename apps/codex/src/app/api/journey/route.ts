import { journeyCommandSchema } from "@habit-fire/core";
import { getJourney, updateJourney } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";
export const GET = route(async () =>
  getJourney(getDb(), (await requireUser()).id),
);
export const POST = route(async (req) => {
  const user = await requireUser();
  return updateJourney(
    getDb(),
    user.id,
    await parseBody(req, journeyCommandSchema),
  );
});
