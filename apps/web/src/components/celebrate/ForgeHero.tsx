"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { GameArt } from "../GameArt";
import { prefersReducedMotion } from "../motion";

/** Same party as the loop, standing still: shown while Remotion loads and when reduce motion is on. */
function StillParty() {
  return (
    <div className="flex h-full items-end justify-center -space-x-3 pb-[4%]">
      <GameArt name="forgewright" size={64} priority />
      <GameArt name="ember_ranger" size={72} priority />
      <GameArt name="cinder" size={96} priority className="relative z-10" />
      <GameArt name="ironheart" size={72} priority />
      <GameArt name="ash_sage" size={64} priority />
    </div>
  );
}

const LoopPlayer = dynamic(() => import("./ForgeLoopPlayer"), { ssr: false, loading: StillParty });

/** Sign-in hero: the Remotion ForgeLoop composition, 2:1, capped at 360px wide. */
export function ForgeHero() {
  const [animate, setAnimate] = useState(false);
  useEffect(() => setAnimate(!prefersReducedMotion()), []);
  return <div className="aspect-[2/1] w-full max-w-[360px]">{animate ? <LoopPlayer /> : <StillParty />}</div>;
}
