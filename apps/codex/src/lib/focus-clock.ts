/** Absolute end times survive throttled tabs; paused snapshots do not consume wall time. */
export function remainingSeconds(
  timer: { endsAt: number | null; remainingSec: number },
  now: number,
): number {
  return timer.endsAt !== null
    ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000))
    : Math.max(0, timer.remainingSec);
}
