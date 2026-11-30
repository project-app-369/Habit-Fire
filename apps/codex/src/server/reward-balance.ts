import { getDb } from "./db";
export async function readRewardBalance(userId: string) {
  return (
    (await getDb().query.playerProfiles.findFirst({
      columns: { coins: true, totalXp: true },
      where: (profile, { eq }) => eq(profile.userId, userId),
    })) ?? { coins: 0, totalXp: 0 }
  );
}
/** Return authoritative balances with the mutation, avoiding a second client round trip. */
export async function withRewardBalance<T extends object>(
  work: Promise<T>,
  userId: string,
) {
  const result = await work;
  return { ...result, rewardBalance: await readRewardBalance(userId) };
}
