import { Audio } from "@remotion/media";
import { loadFont } from "@remotion/google-fonts/Inter";
import { loadFont as loadNunito } from "@remotion/google-fonts/Nunito";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BattleScene } from "./BattleScene";
import { Director } from "./direct";
import { BattleOverlay } from "./Overlay";
import type { BattleTimeline } from "./types";

const inter = loadFont("normal", { weights: ["600", "800", "900"], subsets: ["latin"] });
const interItalic = loadFont("italic", { weights: ["900"], subsets: ["latin"] });
const nunito = loadNunito("normal", { weights: ["700", "800", "900"], subsets: ["latin"] }); // the brand's font, for the end card

export type BattleProps = { tl: BattleTimeline; samples: number; audio?: boolean };

export const BattleReel: React.FC<BattleProps> = ({ tl, samples, audio = true }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const d = useMemo(() => new Director(tl), [tl]);
  const ref = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<BattleScene | null>(null);
  const [handle] = useState(() => delayRender("loading the battle", { timeoutInMilliseconds: 180000 }));

  useEffect(() => {
    let alive = true, made: BattleScene | undefined;
    (async () => {
      await Promise.all([inter.waitUntilDone(), interItalic.waitUntilDone()]);
      await document.fonts.load(`900 84px ${inter.fontFamily}`);
      made = await BattleScene.load(ref.current!, width, height, tl, staticFile, inter.fontFamily);
      if (alive) setScene(made);
    })().catch((e) => cancelRender(e));
    return () => { alive = false; made?.dispose(); };
  }, [tl, width, height]);

  useLayoutEffect(() => {
    if (!scene) return;
    scene.render(t, samples, 0.5 / fps);
    continueRender(handle);
  }, [scene, t, samples, fps, handle]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#05070c" }}>
      <canvas ref={ref} width={width} height={height} style={{ width, height }} />
      <BattleOverlay d={d} t={t} font={inter.fontFamily} brandFont={nunito.fontFamily} width={width} height={height} />
      {audio ? <Soundtrack d={d} fps={fps} /> : null}
    </AbsoluteFill>
  );
};

/** the whole sound, mixed ahead of time by scripts/battle-audio.mjs (voices, effects, the music fitted to the story) */
const Soundtrack: React.FC<{ d: Director; fps: number }> = React.memo(({ d }) => <Audio src={staticFile(`${d.tl.id}/mix.wav`)} />);
