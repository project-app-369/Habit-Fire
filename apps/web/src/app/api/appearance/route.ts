import { getAppearance } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  const db = getDb();
  const [appearance, profile] = await Promise.all([
    getAppearance(db, user.id),
    db.query.playerProfiles.findFirst({ where: (p, { eq }) => eq(p.userId, user.id), columns: { coins: true } }),
  ]);
  // Coins ride along so the top bar can show the balance without another request.
  return { ...appearance, coins: profile?.coins ?? 0 };
});
