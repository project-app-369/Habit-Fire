import { dismissReason } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

/** The user read their reason card: hide it until the next time away. */
export const POST = route(async () => {
  const user = await requireUser();
  await dismissReason(getDb(), user.id);
});
