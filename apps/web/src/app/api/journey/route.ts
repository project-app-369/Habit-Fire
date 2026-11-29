import { getJourney } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const GET = route(async () => {
  const user = await requireUser();
  return getJourney(getDb(), user.id);
});
