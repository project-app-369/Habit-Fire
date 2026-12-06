import "server-only";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { ServiceError, getUserForToken, type PublicUser } from "@habit-fire/db";
import { getDb } from "./db";
import { AsyncLocalStorage } from "node:async_hooks";
import { cachedResource, invalidateUserResources, serverCacheSeconds } from "./resource-cache";

const requestState = new AsyncLocalStorage<{ user?: Promise<PublicUser>; userId?: string; write: boolean; invalidated?: boolean }>();

export const SESSION_COOKIE = "ascend_session";

/** Reads the session token from the cookie (web) or an Authorization: Bearer header (mobile). */
export async function readToken(): Promise<string | null> {
  const auth = (await headers()).get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function requireUser(): Promise<PublicUser> {
  const state = requestState.getStore();
  const authenticate = async () => {
    const user = await getUserForToken(getDb(), await readToken());
    if (!user) throw new ServiceError("unauthorized", "Please sign in");
    return user;
  };
  const user = await (state ? state.user ??= authenticate() : authenticate());
  if (state) {
    state.userId = user.id;
    if (state.write && !state.invalidated) { state.invalidated = true; await invalidateUserResources(user.id); }
  }
  return user;
}

export async function parseBody<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ServiceError("bad_request", "Body must be JSON");
  }
  return schema.parse(json);
}

export function errorResponse(err: unknown) {
  if (err instanceof ServiceError) {
    return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "bad_request", message: err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") } },
      { status: 400 },
    );
  }
  console.error(err);
  return NextResponse.json({ error: { code: "internal", message: "Something went wrong" } }, { status: 500 });
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response | unknown>;

/** Wraps a route handler: JSON-encodes results and maps errors to HTTP responses. */
export function route<C = unknown>(handler: Handler<C>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    return requestState.run({ write: !["GET", "HEAD", "OPTIONS"].includes(req.method) }, async () => { try {
      const url = new URL(req.url);
      const path = url.pathname + url.search;
      const ttl = req.method === "GET" ? serverCacheSeconds(path) : 0;
      const cached = ttl ? await cachedResource((await requireUser()).id, path, ttl, () => handler(req, ctx)) : null;
      const result = cached ? cached.value : await handler(req, ctx);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "private, no-store", ...(cached ? { "X-Codex-Cache": cached.cache } : {}) } });
    } catch (err) {
      return errorResponse(err);
    } finally {
      const state = requestState.getStore();
      if (state?.write && state.userId) await invalidateUserResources(state.userId);
    } });
  };
}

export type IdParams = { params: Promise<{ id: string }> };

export async function idParam(ctx: IdParams): Promise<string> {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ServiceError("not_found", "Not found");
  return id;
}
