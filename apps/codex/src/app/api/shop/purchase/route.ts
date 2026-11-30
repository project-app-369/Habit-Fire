import { withRewardBalance } from "@/server/reward-balance";
import { purchaseSchema } from "@habit-fire/core";
import { purchaseItem } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const POST = route(async (req) => {
  const user = await requireUser();
  const { itemKey } = await parseBody(req, purchaseSchema);
  return withRewardBalance(purchaseItem(getDb(), user.id, itemKey), user.id);
});
