import { readRewardBalance } from "@/server/reward-balance";
import { requireUser, route } from "@/server/http";
export const dynamic = "force-dynamic";
export const GET = route(async () => {
  const user = await requireUser();
  return readRewardBalance(user.id);
});
