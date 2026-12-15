import React from "react";
import { Composition } from "remotion";
import { BattleReel } from "./battle/BattleReel";
import { battles } from "./data/battles";
import { timelines } from "./data";
import { Reel } from "./Reel";

export const Root: React.FC = () => (
  <>
    {timelines.map((tl) => (
      <Composition key={tl.id} id={tl.id} component={Reel} width={1080} height={1920} fps={30}
        durationInFrames={Math.ceil(tl.duration * 30)} defaultProps={{ tl, samples: 8 }} />
    ))}
    {battles.map((tl) => (
      <Composition key={tl.id} id={tl.id} component={BattleReel} width={1080} height={1920} fps={30}
        durationInFrames={Math.ceil(tl.duration * 30)} defaultProps={{ tl, samples: 6, audio: true }} />
    ))}
  </>
);
