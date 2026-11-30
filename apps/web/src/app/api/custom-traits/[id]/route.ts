import { updateCustomTraitSchema } from "@habit-fire/core";
import { deleteCustomTrait, updateCustomTrait } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { idParam, parseBody, requireUser, route, type IdParams } from "@/server/http";

export const PATCH = route<IdParams>(async (req, ctx) => {
  const user = await requireUser();
  const input = await parseBody(req, updateCustomTraitSchema);
  return { customTrait: await updateCustomTrait(getDb(), user.id, await idParam(ctx), input) };
});

export const DELETE = route<IdParams>(async (_req, ctx) => {
  const user = await requireUser();
  await deleteCustomTrait(getDb(), user.id, await idParam(ctx));
});
