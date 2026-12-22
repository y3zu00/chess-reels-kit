import React from "react";
import { Composition } from "remotion";
import { timelines } from "./data";
import { promos } from "./data/promos";
import { PromoReel } from "./promo/PromoReel";
import { Reel } from "./Reel";

export const Root: React.FC = () => (
  <>
    {timelines.map((tl) => (
      <Composition key={tl.id} id={tl.id} component={Reel} width={1080} height={1920} fps={30}
        durationInFrames={Math.ceil(tl.duration * 30)} defaultProps={{ tl, samples: 8 }} />
    ))}
    {promos.map((tl) => (
      <Composition key={tl.id} id={tl.id} component={PromoReel} width={1080} height={1920} fps={30}
        durationInFrames={Math.ceil(tl.duration * 30)} defaultProps={{ tl, samples: 6, audio: true }} />
    ))}
  </>
);
