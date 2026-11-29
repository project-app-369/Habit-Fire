import { Composition, Folder } from "remotion";
import { loadFont as loadDisplay } from "@remotion/google-fonts/Lexend";
import { loadFont as loadBody } from "@remotion/google-fonts/BeVietnamPro";
import { CELEBRATION, ChapterComplete, Comeback, Evolution, LevelUp, PerfectDay, Promo, StreakMilestone, TraitLevelUp } from "./index";

// The web app gets these from next/font; Studio and CLI renders load them here.
loadDisplay("normal", { weights: ["700"], subsets: ["latin", "vietnamese"] });
loadBody("normal", {
  weights: ["400", "600"],
  subsets: ["latin", "vietnamese"],
});

const square = { fps: CELEBRATION.fps, width: CELEBRATION.size, height: CELEBRATION.size, durationInFrames: CELEBRATION.durationInFrames };

export function Root() {
  return (
    <>
      <Folder name="Celebrations">
        <Composition id="LevelUp" component={LevelUp} {...square} defaultProps={{ level: 12, backdrop: true }} />
        <Composition id="TraitLevelUp" component={TraitLevelUp} {...square} defaultProps={{ trait: "fitness", level: 7, tier: 2, backdrop: true }} />
        <Composition id="Evolution" component={Evolution} {...square} defaultProps={{ trait: "focus", tier: 3, backdrop: true }} />
        <Composition id="PerfectDay" component={PerfectDay} {...square} defaultProps={{ done: 6, colors: ["#38bdf8", "#4ade80", "#2dd4bf"], backdrop: true }} />
        <Composition id="StreakMilestone" component={StreakMilestone} {...square} defaultProps={{ days: 14, backdrop: true }} />
        <Composition
          id="ChapterComplete"
          component={ChapterComplete}
          {...square}
          defaultProps={{ title: "Steady deep worker", colors: ["#8b93ff", "#38bdf8"], backdrop: true }}
        />
        <Composition id="Comeback" component={Comeback} {...square} defaultProps={{ daysAway: 4, count: 2, backdrop: true }} />
      </Folder>
      <Folder name="Scenes">
        <Composition id="Promo" component={Promo} fps={30} width={1080} height={1080} durationInFrames={360} defaultProps={{}} />
      </Folder>
    </>
  );
}
