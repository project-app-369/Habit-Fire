import { z } from "zod";
import { recordCompletionSchema } from "@habit-fire/core";
import { recordCompletion, undoCompletion } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

const undoSchema = z.object({ entityType: z.enum(["habit", "task"]), entityId: z.string().uuid() });

/** Complete a habit or task. The server computes every reward. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, recordCompletionSchema);
  return recordCompletion(getDb(), user.id, input);
});

/** Undo today's completion. */
export const DELETE = route(async (req) => {
  const user = await requireUser();
  const { entityType, entityId } = await parseBody(req, undoSchema);
  return undoCompletion(getDb(), user.id, entityType, entityId);
});
