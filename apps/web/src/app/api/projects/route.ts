import { createProjectSchema } from "@habit-fire/core";
import { createProject, listProjects } from "@habit-fire/db";
import { getDb } from "@/server/db";
import { parseBody, requireUser, route } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  return { projects: await listProjects(getDb(), user.id) };
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const input = await parseBody(req, createProjectSchema);
  return { project: await createProject(getDb(), user.id, input) };
});
