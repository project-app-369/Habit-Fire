// Remotion Studio / CLI settings for the Habit Fire compositions.
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Reuse a locally installed Chromium when one is given (CI images, cloud sandboxes).
if (process.env.REMOTION_BROWSER) Config.setBrowserExecutable(process.env.REMOTION_BROWSER);
