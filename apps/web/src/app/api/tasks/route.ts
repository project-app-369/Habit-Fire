import { createTaskSchema } from "@habit-fire/core";
import { createTask, isTaskStatus, listTasks } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const user = await requireUser();
  const statuses = (new URL(req.url).searchParams.get("status") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(isTaskStatus);
  return { tasks: await listTasks(getDb(), user.id, statuses) };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, createTaskSchema);
  return { task: await createTask(getDb(), user.id, input) };
});
