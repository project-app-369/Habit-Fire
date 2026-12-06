/**
 * Habit Fire motion: Remotion compositions shared by the web app (played with @remotion/player)
 * and Remotion Studio (src/studio.ts, for previews and rendering promo clips).
 */
export { LevelUp, type LevelUpProps } from "./compositions/LevelUp";
export { TraitLevelUp, type TraitLevelUpProps } from "./compositions/TraitLevelUp";
export { Evolution, type EvolutionProps } from "./compositions/Evolution";
export { PerfectDay, type PerfectDayProps } from "./compositions/PerfectDay";
export { StreakMilestone, type StreakMilestoneProps } from "./compositions/StreakMilestone";
export { ChapterComplete, type ChapterCompleteProps } from "./compositions/ChapterComplete";
export { Comeback, type ComebackProps } from "./compositions/Comeback";
export { Promo, type PromoProps } from "./compositions/Promo";
export { C as motionColors } from "./theme";

export { CELEBRATION, STREAK_MILESTONES } from "./constants";
export { DURATION, EASE, cssEase, msToFrames } from "./tokens";
export { ease } from "./easing";
