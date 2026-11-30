import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";
export const dynamic = "force-dynamic";
export const GET = route(async () => {
  const user = await requireUser();
  const profile = await getDb().query.playerProfiles.findFirst({
    columns: { coins: true, totalXp: true },
    where: (profile, { eq }) => eq(profile.userId, user.id),
  });
  return profile ?? { coins: 0, totalXp: 0 };
});
