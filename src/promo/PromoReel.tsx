import { Audio } from "@remotion/media";
import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";
import { loadFont } from "@remotion/google-fonts/Inter";
import { loadFont as loadNunito } from "@remotion/google-fonts/Nunito";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Director } from "./direct";
import { PromoOverlay } from "./Overlay";
import { PromoScene } from "./PromoScene";
import type { PromoTimeline } from "./types";

const inter = loadFont("normal", { weights: ["600", "700", "800", "900"], subsets: ["latin"] });
const interItalic = loadFont("italic", { weights: ["900"], subsets: ["latin"] });
const nunito = loadNunito("normal", { weights: ["700", "800", "900"], subsets: ["latin"] }); // the brand's font, for the app on the phone
const caveat = loadCaveat("normal", { weights: ["600", "700"], subsets: ["latin"] }); // a hand, for the scoresheets

export type PromoProps = { tl: PromoTimeline; samples: number; audio?: boolean };

export const PromoReel: React.FC<PromoProps> = ({ tl, samples, audio = true }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const d = useMemo(() => new Director(tl), [tl]);
  const ref = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<PromoScene | null>(null);
  const [handle] = useState(() => delayRender("loading the promo", { timeoutInMilliseconds: 180000 }));

  useEffect(() => {
    let alive = true, made: PromoScene | undefined;
    (async () => {
      await Promise.all([inter.waitUntilDone(), interItalic.waitUntilDone(), nunito.waitUntilDone(), caveat.waitUntilDone()]);
      // the 3D world prints on canvases: every face it uses has to be loaded first
      await Promise.all([`900 84px ${inter.fontFamily}`, `700 24px ${inter.fontFamily}`, `800 24px ${inter.fontFamily}`, `600 24px ${inter.fontFamily}`,
        `600 40px ${caveat.fontFamily}`, `700 40px ${caveat.fontFamily}`, `800 28px ${nunito.fontFamily}`, `900 64px ${nunito.fontFamily}`].map((f) => document.fonts.load(f)));
      made = await PromoScene.load(ref.current!, width, height, tl, staticFile, { print: inter.fontFamily, hand: caveat.fontFamily, brand: nunito.fontFamily });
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
      <PromoOverlay d={d} t={t} fps={fps} font={inter.fontFamily} width={width} height={height} />
      {audio ? <Soundtrack d={d} fps={fps} /> : null}
    </AbsoluteFill>
  );
};

/** the whole sound, mixed ahead of time by scripts/promo-audio.mjs (voices, effects, the music fitted to the story) */
const Soundtrack: React.FC<{ d: Director; fps: number }> = React.memo(({ d }) => <Audio src={staticFile(`${d.tl.id}/mix.wav`)} />);
