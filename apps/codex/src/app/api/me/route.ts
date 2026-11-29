import { requireUser, route } from "@/server/http";

export const GET = route(async () => ({ user: await requireUser() }));
