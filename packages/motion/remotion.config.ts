// Remotion Studio / CLI settings for the Habit Fire compositions.
import { Config } from "@remotion/cli/config";

// The low-poly SVG bundle at the repo root is the Studio's public folder, so compositions
// reach the same art the web app serves from /game (see src/art.ts).
Config.setPublicDir("../../assets");
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Reuse a locally installed Chromium when one is given (CI images, cloud sandboxes).
if (process.env.REMOTION_BROWSER) Config.setBrowserExecutable(process.env.REMOTION_BROWSER);
