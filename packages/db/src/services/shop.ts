import { and, eq, sql } from "drizzle-orm";
import { MAX_STREAK_SHIELDS, SHOP_ITEMS, getShopItem } from "@habit-fire/core";
import type { Db } from "../client.js";
import { inventoryItems, playerProfiles } from "../schema.js";
import { ServiceError } from "./errors.js";
import { lockProfile } from "./day.js";

export async function getShop(db: Db, userId: string) {
  const [profile, owned] = await Promise.all([
    db.query.playerProfiles.findFirst({ where: eq(playerProfiles.userId, userId) }),
    db.query.inventoryItems.findMany({ where: eq(inventoryItems.userId, userId) }),
  ]);
  const ownedKeys = new Set(owned.map((o) => o.itemKey));
  return {
    sparksBalance: profile?.sparksBalance ?? 0,
    streakShields: profile?.streakShields ?? 0,
    activeFlameSkin: profile?.activeFlameSkin ?? "classic_ember",
    items: SHOP_ITEMS.map((item) => ({
      ...item,
      owned: item.consumable ? false : ownedKeys.has(item.key),
      equipped: item.key === profile?.activeFlameSkin,
    })),
  };
}

export async function purchaseItem(db: Db, userId: string, itemKey: string) {
  const item = getShopItem(itemKey);
  if (!item) throw new ServiceError("not_found", "Unknown item");

  return db.transaction(async (tx) => {
    const profile = await lockProfile(tx, userId);
    if (profile.sparksBalance < item.price) {
      throw new ServiceError("insufficient_funds", `Needs ${item.price} Sparks, you have ${profile.sparksBalance}`);
    }

    if (item.category === "shield") {
      if (profile.streakShields >= MAX_STREAK_SHIELDS) {
        throw new ServiceError("conflict", `You already hold the maximum of ${MAX_STREAK_SHIELDS} shields`);
      }
      await tx
        .update(playerProfiles)
        .set({
          sparksBalance: profile.sparksBalance - item.price,
          streakShields: profile.streakShields + 1,
          updatedAt: new Date(),
        })
        .where(eq(playerProfiles.userId, userId));
    } else {
      const existing = await tx.query.inventoryItems.findFirst({
        where: and(eq(inventoryItems.userId, userId), eq(inventoryItems.itemKey, itemKey)),
      });
      if (existing) throw new ServiceError("conflict", "You already own this");
      await tx.insert(inventoryItems).values({ userId, itemKey, category: item.category });
      await tx
        .update(playerProfiles)
        .set({ sparksBalance: sql`${playerProfiles.sparksBalance} - ${item.price}`, updatedAt: new Date() })
        .where(eq(playerProfiles.userId, userId));
    }
  }).then(() => getShop(db, userId));
}

export async function equipFlameSkin(db: Db, userId: string, itemKey: string) {
  const item = getShopItem(itemKey);
  if (!item || item.category !== "flame_skin") throw new ServiceError("bad_request", "Not a flame skin");
  const owned = await db.query.inventoryItems.findFirst({
    where: and(eq(inventoryItems.userId, userId), eq(inventoryItems.itemKey, itemKey)),
  });
  if (!owned) throw new ServiceError("forbidden", "Buy this skin first");
  await db
    .update(playerProfiles)
    .set({ activeFlameSkin: itemKey, updatedAt: new Date() })
    .where(eq(playerProfiles.userId, userId));
  return getShop(db, userId);
}
