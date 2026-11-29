import { getActivity } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const user = await requireUser();
  const year = new URL(req.url).searchParams.get("year");
  return getActivity(getDb(), user.id, new Date(), year === null ? undefined : Number(year));
});
