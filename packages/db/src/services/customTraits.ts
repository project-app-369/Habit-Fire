import { and, asc, eq, sql } from "drizzle-orm";
import type { CreateCustomTraitInput, UpdateCustomTraitInput } from "@habit-fire/core";
import type { Db } from "../client.js";
import { customTraits, habits, tasks } from "../schema.js";
import { ServiceError } from "./errors.js";

/** A user can make this many trait types of their own. */
export const MAX_CUSTOM_TRAITS = 24;

export type CustomTrait = typeof customTraits.$inferSelect;

export async function listCustomTraits(db: Db, userId: string) {
  return db.query.customTraits.findMany({ where: eq(customTraits.userId, userId), orderBy: [asc(customTraits.createdAt)] });
}

export async function createCustomTrait(db: Db, userId: string, input: CreateCustomTraitInput) {
  const [{ n }] = (await db.select({ n: sql<number>`count(*)::int` }).from(customTraits).where(eq(customTraits.userId, userId))) as [{ n: number }];
  if (n >= MAX_CUSTOM_TRAITS) throw new ServiceError("bad_request", "Too many custom trait types");
  const [row] = await db
    .insert(customTraits)
    .values({ ...input, userId })
    .returning();
  return row!;
}

export async function updateCustomTrait(db: Db, userId: string, id: string, input: UpdateCustomTraitInput) {
  if (Object.keys(input).length === 0) throw new ServiceError("bad_request", "Nothing to update");
  const [row] = await db
    .update(customTraits)
    .set(input)
    .where(and(eq(customTraits.id, id), eq(customTraits.userId, userId)))
    .returning();
  if (!row) throw new ServiceError("not_found", "Custom trait not found");
  // A new base trait moves the items that carry this type onto it, so their XP follows.
  if (input.baseTrait) {
    for (const table of [habits, tasks]) {
      await db
        .update(table)
        .set({ traits: sql`(select coalesce(array_agg(distinct k), '{}') from unnest(array_append(${table.traits}, ${input.baseTrait}::text)) as k)` })
        .where(and(eq(table.userId, userId), sql`${id} = any(${table.customTraits})`, sql`not (${input.baseTrait}::text = any(${table.traits}))`, sql`cardinality(${table.traits}) < 3`));
    }
  }
  return row;
}

export async function deleteCustomTrait(db: Db, userId: string, id: string) {
  const [row] = await db
    .delete(customTraits)
    .where(and(eq(customTraits.id, id), eq(customTraits.userId, userId)))
    .returning({ id: customTraits.id });
  if (!row) throw new ServiceError("not_found", "Custom trait not found");
  await db.update(habits).set({ customTraits: sql`array_remove(${habits.customTraits}, ${id})` }).where(eq(habits.userId, userId));
  await db.update(tasks).set({ customTraits: sql`array_remove(${tasks.customTraits}, ${id})` }).where(eq(tasks.userId, userId));
}
