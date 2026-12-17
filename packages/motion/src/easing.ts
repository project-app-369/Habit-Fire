import { Easing } from "remotion";
import { EASE, type EaseName } from "./tokens";

/** The app's motion curves (tokens.ts) as Remotion easing functions, so celebrations move like the UI. */
export const ease = (name: EaseName) => {
  const [x1, y1, x2, y2] = EASE[name];
  return Easing.bezier(x1, y1, x2, y2);
};
