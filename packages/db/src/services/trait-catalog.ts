import { and, eq, inArray } from "drizzle-orm";
import { TRAITS, isCustomTraitKey, type TraitDef } from "@habit-fire/core";
import type { Db, Executor } from "../client.js";
import { customTraits } from "../schema.js";
import { ServiceError } from "./errors.js";
export async function getTraitCatalog(
  db: Executor,
  userId: string,
): Promise<TraitDef[]> {
  const rows = await db
    .select()
    .from(customTraits)
    .where(eq(customTraits.userId, userId))
    .orderBy(customTraits.createdAt);
  const order = [
    "fitness",
    "energy",
    "intellect",
    "creativity",
    "charisma",
    "resilience",
    "knowledge",
    "focus",
  ];
  return [...TRAITS]
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    .concat(
      rows.map((r) => ({
        key: `custom_${r.id}` as const,
        name: r.name,
        short: r.name,
        color: r.color,
        hue: 234,
        icon: r.icon,
        description: "",
        examples: "",
      })),
    );
}
export async function createCustomTrait(
  db: Db,
  userId: string,
  input: { name: string; color: string; icon?: string | null },
) {
  // Serialise the bounded catalogue and duplicate-name check for this account.
  return db.transaction(async (tx) => {
    const { users } = await import("../schema.js");
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("update");
    const catalog = await getTraitCatalog(tx, userId);
    const aliases = [
      "Thể chất",
      "Tinh thần",
      "Trí tuệ",
      "Sáng tạo",
      "Kết nối",
      "Kỷ luật",
      "Lành mạnh",
      "Sự nghiệp",
    ];
    if (
      aliases.some(
        (n) => n.toLocaleLowerCase() === input.name.toLocaleLowerCase(),
      )
    )
      throw new ServiceError("conflict", "Trait name already exists");
    if (catalog.length >= 24)
      throw new ServiceError("bad_request", "Up to 16 custom traits");
    if (
      catalog.some(
        (t) => t.name.toLocaleLowerCase() === input.name.toLocaleLowerCase(),
      )
    )
      throw new ServiceError("conflict", "Trait name already exists");
    await tx.insert(customTraits).values({ userId, ...input });
    return getTraitCatalog(tx, userId);
  });
}
export async function assertTraitOwnership(
  db: Executor,
  userId: string,
  traits?: readonly string[],
) {
  const ids = [
    ...new Set((traits ?? []).filter(isCustomTraitKey).map((s) => s.slice(7))),
  ];
  if (!ids.length) return;
  const owned = await db
    .select({ id: customTraits.id })
    .from(customTraits)
    .where(and(eq(customTraits.userId, userId), inArray(customTraits.id, ids)));
  if (owned.length !== ids.length)
    throw new ServiceError("bad_request", "Unknown trait");
}
