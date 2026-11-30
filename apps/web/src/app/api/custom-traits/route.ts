import { createCustomTraitSchema } from "@habit-fire/core";
import { createCustomTrait, listCustomTraits } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

/** The user's own trait types (the "+" in the trait picker). */
export const GET = route(async () => {
  const user = await requireUser();
  return { customTraits: await listCustomTraits(getDb(), user.id) };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, createCustomTraitSchema);
  return { customTrait: await createCustomTrait(getDb(), user.id, input) };
});
