/** Plain numbers, no Remotion import: safe to use from any app bundle (import "@habit-fire/motion/constants"). */

/** Shared timing for the in-app celebration overlays (square clips). */
export const CELEBRATION = { fps: 30, size: 600, durationInFrames: 75 } as const;
/** Sign-in hero loop. */
export const FORGE_LOOP = { fps: 30, width: 600, height: 300, durationInFrames: 120 } as const;
/** Streak lengths that get a milestone celebration. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 150, 200, 365] as const;
