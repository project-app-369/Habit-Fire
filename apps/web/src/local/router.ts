/**
 * The /api/* routes of apps/web/src/app/api, answered in the browser for the GitHub Pages build.
 * Each entry mirrors one route.ts: same input schema, same service call, same JSON shape.
 */
import { z, ZodError, type ZodTypeAny } from "zod";
import {
  comebackSchema,
  completeChapterSchema,
  createChapterSchema,
  createCustomTraitSchema,
  createHabitSchema,
  createInspirationSchema,
  createProjectSchema,
  createTaskSchema,
  equipPatternSchema,
  habitDaySchema,
  habitProgressSchema,
  LOCALE_COOKIE,
  logFocusSchema,
  purchaseSchema,
  recordCompletionSchema,
  resolveLocale,
  translateServerMessage,
  updateChapterSchema,
  updateCustomTraitSchema,
  updateHabitSchema,
  updateSettingsSchema,
  updateTaskSchema,
} from "@habit-fire/core";
import * as s from "@habit-fire/db/browser";
import { backend, refreshUser, save } from "./backend";

interface Ctx {
  db: s.Db;
  uid: string;
  user: s.PublicUser;
  id: string;
  url: URL;
  body: unknown;
}
type Handler = (c: Ctx) => Promise<unknown>;

const undoSchema = z.object({ entityType: z.enum(["habit", "task"]), entityId: z.string().uuid() });
const parse = <S extends ZodTypeAny>(schema: S, body: unknown): z.infer<S> => schema.parse(body);

/** "METHOD /path" with ":id" for a uuid segment. */
const ROUTES: Partial<Record<string, Handler>> = {
  "GET /api/me": async (c) => ({ user: c.user }),
  "GET /api/state": (c) => s.getTodayState(c.db, c.uid),
  "GET /api/activity": (c) => s.getActivity(c.db, c.uid),
  "GET /api/appearance": async (c) => {
    const [appearance, profile] = await Promise.all([
      s.getAppearance(c.db, c.uid),
      c.db.query.playerProfiles.findFirst({ where: (p, { eq }) => eq(p.userId, c.uid), columns: { coins: true } }),
    ]);
    return { ...appearance, coins: profile?.coins ?? 0 };
  },
  "GET /api/profile": (c) => s.getProfile(c.db, c.uid),
  "GET /api/traits": (c) => s.getTraitOverview(c.db, c.uid),
  "GET /api/shop": (c) => s.getShop(c.db, c.uid),
  "POST /api/shop/purchase": (c) => s.purchaseItem(c.db, c.uid, parse(purchaseSchema, c.body).itemKey),
  "POST /api/shop/equip": (c) => s.equipPattern(c.db, c.uid, parse(equipPatternSchema, c.body).itemKey),
  "PATCH /api/settings": async (c) => {
    const input = parse(updateSettingsSchema, c.body);
    const user = await s.updateSettings(c.db, c.uid, input);
    // The server edition sets this cookie; here the browser keeps the language itself.
    if (input.locale) document.cookie = `${LOCALE_COOKIE}=${input.locale}; path=/; max-age=31536000; samesite=lax`;
    return { user };
  },

  "GET /api/habits": async (c) => ({ habits: await s.listHabits(c.db, c.uid, { includeArchived: c.url.searchParams.get("archived") === "1" }) }),
  "POST /api/habits": async (c) => ({ habit: await s.createHabit(c.db, c.uid, parse(createHabitSchema, c.body)) }),
  "PATCH /api/habits/:id": async (c) => ({ habit: await s.updateHabit(c.db, c.uid, c.id, parse(updateHabitSchema, c.body)) }),
  "DELETE /api/habits/:id": (c) => s.deleteHabit(c.db, c.uid, c.id),
  "POST /api/habits/:id/day": (c) => {
    const { date, done, value } = parse(habitDaySchema, c.body);
    return s.setHabitDay(c.db, c.uid, c.id, date, { done, value });
  },
  "POST /api/habits/:id/progress": (c) => s.recordHabitProgress(c.db, c.uid, c.id, parse(habitProgressSchema, c.body)),
  "POST /api/habits/:id/level-up": async (c) => ({ habit: await s.acceptLevelUp(c.db, c.uid, c.id) }),
  "DELETE /api/habits/:id/level-up": (c) => s.dismissLevelUp(c.db, c.uid, c.id),
  "GET /api/habits/history": (c) => s.habitHistory(c.db, c.uid, Number(c.url.searchParams.get("days")) || 42),
  "GET /api/cold-stone": (c) => s.getColdStone(c.db, c.uid),

  "GET /api/tasks": async (c) => {
    const statuses = (c.url.searchParams.get("status") ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(s.isTaskStatus);
    return { tasks: await s.listTasks(c.db, c.uid, statuses) };
  },
  "POST /api/tasks": async (c) => ({ task: await s.createTask(c.db, c.uid, parse(createTaskSchema, c.body)) }),
  "PATCH /api/tasks/:id": async (c) => ({ task: await s.updateTask(c.db, c.uid, c.id, parse(updateTaskSchema, c.body)) }),
  "DELETE /api/tasks/:id": (c) => s.deleteTask(c.db, c.uid, c.id),
  "POST /api/tasks/:id/warm": async (c) => ({ task: await s.warmTask(c.db, c.uid, c.id) }),
  "POST /api/tasks/:id/rekindle": async (c) => ({ task: await s.rekindleTask(c.db, c.uid, c.id) }),

  "GET /api/projects": async (c) => ({ projects: await s.listProjects(c.db, c.uid) }),
  "POST /api/projects": async (c) => ({ project: await s.createProject(c.db, c.uid, parse(createProjectSchema, c.body)) }),
  "DELETE /api/projects/:id": (c) => s.deleteProject(c.db, c.uid, c.id),

  "POST /api/completions": (c) => s.recordCompletion(c.db, c.uid, parse(recordCompletionSchema, c.body)),
  "DELETE /api/completions": (c) => {
    const { entityType, entityId } = parse(undoSchema, c.body);
    return s.undoCompletion(c.db, c.uid, entityType, entityId);
  },
  "POST /api/comeback": async (c) => {
    const { habitId, inDays } = parse(comebackSchema, c.body);
    return { task: await s.scheduleComeback(c.db, c.uid, habitId, inDays) };
  },

  "GET /api/focus": (c) => s.getFocusSummary(c.db, c.uid),
  "POST /api/focus": (c) => s.logFocusSession(c.db, c.uid, parse(logFocusSchema, c.body)),
  "GET /api/focus/history": (c) => s.getFocusHistory(c.db, c.uid, Number(c.url.searchParams.get("days")) || 30),
  "GET /api/leaderboard": (c) => {
    const p = c.url.searchParams.get("period");
    return s.getLeaderboard(c.db, c.uid, s.isLeaderboardPeriod(p) ? p : "week");
  },

  "GET /api/custom-traits": async (c) => ({ customTraits: await s.listCustomTraits(c.db, c.uid) }),
  "POST /api/custom-traits": async (c) => ({ customTrait: await s.createCustomTrait(c.db, c.uid, parse(createCustomTraitSchema, c.body)) }),
  "PATCH /api/custom-traits/:id": async (c) => ({
    customTrait: await s.updateCustomTrait(c.db, c.uid, c.id, parse(updateCustomTraitSchema, c.body)),
  }),
  "DELETE /api/custom-traits/:id": (c) => s.deleteCustomTrait(c.db, c.uid, c.id),

  "GET /api/journey": (c) => s.getJourney(c.db, c.uid),
  "POST /api/journey/reason": (c) => s.dismissReason(c.db, c.uid),
  "GET /api/inspirations": async (c) => ({ inspirations: await s.listInspirations(c.db, c.uid) }),
  "POST /api/inspirations": async (c) => ({ inspiration: await s.createInspiration(c.db, c.uid, parse(createInspirationSchema, c.body)) }),
  "DELETE /api/inspirations/:id": (c) => s.deleteInspiration(c.db, c.uid, c.id),
  "POST /api/chapters": async (c) => ({ chapter: await s.createChapter(c.db, c.uid, parse(createChapterSchema, c.body)) }),
  "PATCH /api/chapters/:id": async (c) => ({ chapter: await s.updateChapter(c.db, c.uid, c.id, parse(updateChapterSchema, c.body)) }),
  "DELETE /api/chapters/:id": (c) => s.closeChapter(c.db, c.uid, c.id),
  "POST /api/chapters/:id/complete": (c) => s.completeChapter(c.db, c.uid, c.id, parse(completeChapterSchema, c.body)),
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function match(method: string, pathname: string): { handler: Handler; id: string } | null {
  const parts = pathname.replace(/\/+$/, "").split("/");
  let id = "";
  const key = parts
    .map((p) => {
      if (UUID.test(p)) {
        id = p;
        return ":id";
      }
      return p;
    })
    .join("/");
  const handler = ROUTES[`${method} ${key}`];
  return handler ? { handler, id } : null;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body ?? { ok: true }), { status, headers: { "content-type": "application/json" } });
}

/** Answers one /api request. Changes are saved to localStorage before the response is returned. */
export async function handle(method: string, url: URL, bodyText: string | null): Promise<Response> {
  const route = match(method, url.pathname);
  const locale = resolveLocale(document.cookie.match(/(?:^|;\s*)hf_locale=([^;]+)/)?.[1], navigator.language);
  const tr = (m: string) => translateServerMessage(locale, m);
  if (!route) return json({ error: { code: "not_found", message: tr("Not found") } }, 404);
  try {
    let body: unknown = undefined;
    if (bodyText) {
      try {
        body = JSON.parse(bodyText);
      } catch {
        throw new s.ServiceError("bad_request", "Body must be JSON");
      }
    }
    const b = await backend();
    const result = await route.handler({ db: b.db, uid: b.user.id, user: b.user, id: route.id, url, body });
    // Reads can write too (settling yesterday, logging the day's open), so every request is saved.
    if (url.pathname === "/api/settings") await refreshUser(b);
    await save(b.pg);
    return json(result);
  } catch (err) {
    if (err instanceof s.ServiceError) return json({ error: { code: err.code, message: tr(err.message) } }, err.status);
    if (err instanceof ZodError) {
      const message = err.issues.map((i) => `${i.path.join(".") || "body"}: ${tr(i.message)}`).join("; ");
      return json({ error: { code: "bad_request", message } }, 400);
    }
    console.error(err);
    return json({ error: { code: "internal", message: tr("Something went wrong") } }, 500);
  }
}
