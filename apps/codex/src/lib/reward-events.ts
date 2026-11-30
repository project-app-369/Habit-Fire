export const REWARD_BALANCE_EVENT = "ascend:reward-balance";
export type RewardBalance = { coins: number; totalXp: number };
export function isRewardBalance(value: unknown): value is RewardBalance {
  if (!value || typeof value !== "object") return false;
  const v = value as RewardBalance;
  return (
    Number.isSafeInteger(v.coins) &&
    v.coins >= 0 &&
    Number.isSafeInteger(v.totalXp) &&
    v.totalXp >= 0
  );
}
export function publishRewardBalance(value: unknown) {
  if (typeof window !== "undefined" && isRewardBalance(value))
    window.dispatchEvent(
      new CustomEvent(REWARD_BALANCE_EVENT, { detail: value }),
    );
}
