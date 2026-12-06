import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { addDays, resolveLogicalDate, type LoginInput, type RegisterInput } from "@habit-fire/core";
import type { Db } from "../client.js";
import { inventoryItems, playerProfiles, sessions, users } from "../schema.js";
import { ServiceError } from "./errors.js";

const SESSION_DAYS = 30;

function scrypt(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, keylen, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, keyB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export type PublicUser = {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  dayResetHour: number;
  minimalistMode: boolean;
  locale: string | null;
  breakMinutes: number;
  longBreakMinutes: number;
  traitColors: Record<string, string>;
  avatarUrl: string | null;
  onLeaderboard: boolean;
};

export function toPublicUser(u: typeof users.$inferSelect): PublicUser {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    timezone: u.timezone,
    dayResetHour: u.dayResetHour,
    minimalistMode: u.minimalistMode,
    locale: u.locale,
    breakMinutes: u.breakMinutes,
    longBreakMinutes: u.longBreakMinutes,
    traitColors: u.traitColors ?? {},
    avatarUrl: u.avatarUrl ?? null,
    onLeaderboard: u.onLeaderboard ?? false,
  };
}

async function createSession(db: Db, userId: string, now: Date) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function registerUser(db: Db, input: RegisterInput, now = new Date()) {
  const timezone = input.timezone && isValidTimeZone(input.timezone) ? input.timezone : "UTC";
  const existing = await db.query.users.findFirst({ where: eq(users.email, input.email) });
  if (existing) throw new ServiceError("conflict", "An account with this email already exists");

  const passwordHash = await hashPassword(input.password);
  const user = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({ email: input.email, passwordHash, displayName: input.displayName, timezone, locale: input.locale ?? null })
      .returning();
    const today = resolveLogicalDate(now, timezone, u!.dayResetHour);
    await tx.insert(playerProfiles).values({ userId: u!.id, lastSettledDate: addDays(today, -1) });
    await tx
      .insert(inventoryItems)
      .values({ userId: u!.id, itemKey: "plain", category: "pattern" });
    return u!;
  });

  const session = await createSession(db, user.id, now);
  return { user: toPublicUser(user), ...session };
}

export async function loginUser(db: Db, input: LoginInput, now = new Date()) {
  const user = await db.query.users.findFirst({ where: eq(users.email, input.email) });
  let ok = false;
  if (user) {
    ok = await verifyPassword(input.password, user.passwordHash);
  } else {
    // Hash anyway so response time doesn't reveal whether the email exists.
    await hashPassword(input.password);
  }
  if (!user || !ok) throw new ServiceError("unauthorized", "Wrong email or password");
  const session = await createSession(db, user.id, now);
  return { user: toPublicUser(user), ...session };
}

export const DEMO_EMAIL = "demo@habitfire.dev";

/**
 * Focus edition has no sign-in screen: every visitor gets a session on the shared demo account,
 * which is created (empty) the first time if `pnpm db:seed` has not run.
 */
export async function startDemoSession(db: Db, now = new Date()) {
  const user = await db.query.users.findFirst({ where: eq(users.email, DEMO_EMAIL) });
  if (!user) return registerUser(db, { email: DEMO_EMAIL, password: "habitfire", displayName: "Demo", timezone: "Asia/Saigon" }, now);
  const session = await createSession(db, user.id, now);
  return { user: toPublicUser(user), ...session };
}

export async function getUserForToken(db: Db, token: string | undefined | null, now = new Date()) {
  if (!token) return null;
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)))
    .limit(1);
  return rows[0] ? toPublicUser(rows[0].user) : null;
}

export async function logoutSession(db: Db, token: string, now = new Date()) {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
}
