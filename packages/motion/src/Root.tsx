import { Composition, Folder, staticFile } from "remotion";
import { loadFont as loadPixel } from "@remotion/google-fonts/PixelifySans";
import { loadFont as loadBody } from "@remotion/google-fonts/InstrumentSans";
import { BossDefeated, CELEBRATION, FORGE_LOOP, ForgeLoop, LevelUp, PerfectDay, Promo, StreakMilestone } from "./index";

// The web app gets these from next/font; Studio and CLI renders load them here.
loadPixel("normal", { weights: ["700"], subsets: ["latin"] });
loadBody("normal", { weights: ["400", "600"], subsets: ["latin"] });

const artBase = staticFile("svg");
const square = { fps: CELEBRATION.fps, width: CELEBRATION.size, height: CELEBRATION.size, durationInFrames: CELEBRATION.durationInFrames };

export function Root() {
  return (
    <>
      <Folder name="Celebrations">
        <Composition id="LevelUp" component={LevelUp} {...square} defaultProps={{ level: 12, artBase, backdrop: true }} />
        <Composition id="BossDefeated" component={BossDefeated} {...square} defaultProps={{ bossKey: "burnout_hydra", bossName: "The Burnout Hydra", artBase, backdrop: true }} />
        <Composition id="PerfectDay" component={PerfectDay} {...square} defaultProps={{ done: 6, artBase, backdrop: true }} />
        <Composition id="StreakMilestone" component={StreakMilestone} {...square} defaultProps={{ days: 7, artBase, backdrop: true }} />
      </Folder>
      <Folder name="Scenes">
        <Composition id="ForgeLoop" component={ForgeLoop} {...FORGE_LOOP} defaultProps={{ artBase }} />
        <Composition id="Promo" component={Promo} fps={30} width={1080} height={1080} durationInFrames={360} defaultProps={{ artBase }} />
      </Folder>
    </>
  );
}
