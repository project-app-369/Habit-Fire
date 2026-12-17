/**
 * One motion language for the whole app. Plain numbers, no Remotion import: the web app reads
 * these in JS ("@habit-fire/motion/tokens"), globals.css mirrors them as --dur-* / --ease-*, and
 * the Remotion celebrations use the same curves through ./easing.ts. Change a value in all three.
 *
 *   micro     press feedback, colour and icon swaps
 *   small     toggles, chips, hover, segmented thumbs
 *   base      things entering: rows, sheets, pages, toasts
 *   emphasis  progress arcs, rings, theme reveal
 *   long      count-ups, bars growing, celebration beats
 */
export const DURATION = { micro: 120, small: 200, base: 320, emphasis: 480, long: 900 } as const;

/** Cubic-bezier control points. `out` = enter / settle, `in` = leave, `inOut` = move, `spring` = a small overshoot for taps. */
export const EASE = {
  out: [0.2, 0.8, 0.2, 1],
  in: [0.4, 0, 1, 1],
  inOut: [0.4, 0, 0.2, 1],
  spring: [0.34, 1.4, 0.5, 1],
} as const;

export type EaseName = keyof typeof EASE;

/** CSS string for a curve, e.g. for an inline `transition`. */
export const cssEase = (name: EaseName) => `cubic-bezier(${EASE[name].join(", ")})`;

/** Milliseconds to frames for the Remotion compositions (30 fps). */
export const msToFrames = (ms: number, fps = 30) => Math.round((ms / 1000) * fps);
