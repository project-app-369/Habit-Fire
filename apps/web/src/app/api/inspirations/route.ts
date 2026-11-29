import { createInspirationSchema } from "@habit-fire/core";
import { createInspiration, listInspirations } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const GET = route(async () => {
  const user = await requireUser();
  return { inspirations: await listInspirations(getDb(), user.id) };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, createInspirationSchema);
  return { inspiration: await createInspiration(getDb(), user.id, input) };
});
