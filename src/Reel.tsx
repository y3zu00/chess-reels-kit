import { Audio } from "@remotion/media";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont } from "@remotion/google-fonts/Nunito";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, Sequence, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Anim, ramp } from "./anim";
import { BRAND, ChessScene } from "./ChessScene";
import { Ask, askTop } from "./Ask";
import { Badges, Captions, Gags } from "./Overlay";
import { PlainAsk, PlainCaptions } from "./Plain";
import { Rays } from "./Rays";
import { phrases } from "./phrases";
import type { Timeline } from "./types";

const plainFont = loadInter("normal", { weights: ["700", "800", "900"], subsets: ["latin"] });
const brandFont = loadFont("normal", { weights: ["700", "800", "900"], subsets: ["latin"] }); // the brand's font: Nunito, like the site

/** silent: no narration, music or effects (a look-only preview from `npm run preview`, before any voice is made) */
export type ReelProps = { tl: Timeline; samples: number; silent?: boolean };

export const Reel: React.FC<ReelProps> = ({ tl, samples, silent }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps, plain = tl.look === "plain", inter = plain ? plainFont : brandFont;
  const anim = useMemo(() => new Anim(tl), [tl]);
  const ref = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ChessScene | null>(null);
  const [handle] = useState(() => delayRender("loading the 3D scene", { timeoutInMilliseconds: 120000 }));

  useEffect(() => {
    let alive = true, made: ChessScene | undefined;
    (async () => {
      await inter.waitUntilDone();
      await document.fonts.load(`800 84px ${inter.fontFamily}`);
      made = await ChessScene.load(ref.current!, width, height, anim, staticFile, inter.fontFamily);
      if (alive) setScene(made);
    })().catch((e) => cancelRender(e));
    return () => { alive = false; made?.dispose(); };
  }, [anim, width, height, inter]);

  useLayoutEffect(() => {
    if (!scene) return;
    scene.render(t, samples, 0.5 / fps);
    continueRender(handle);
  }, [scene, t, samples, fps, handle]);

  return (
    <AbsoluteFill style={{ backgroundColor: BRAND.bg }}>
      <canvas ref={ref} width={width} height={height} style={{ width, height }} />
      {plain ? null : <Rays t={t} color={BRAND.glow} opacity={0.45} length={1.9} />}
      <Gags anim={anim} t={t} width={width} height={height} />
      {plain ? <PlainCaptions anim={anim} t={t} font={inter.fontFamily} /> : <Captions anim={anim} t={t} font={inter.fontFamily} />}
      <Badges anim={anim} t={t} width={width} height={height} font={inter.fontFamily} />
      {tl.ask && plain ? <PlainAsk ask={tl.ask} t={t} font={inter.fontFamily} top={tl.ask.top ?? askTop(tl.ask.place)} /> : tl.ask ? <Ask ask={tl.ask} t={t} font={inter.fontFamily} top={askTop(tl.ask.place)} /> : null}
      {silent ? null : <Soundtrack anim={anim} fps={fps} />}
    </AbsoluteFill>
  );
};

/** Narration at full level; every effect sits under it. Times are when the effect's first sample should be heard. */
const Soundtrack: React.FC<{ anim: Anim; fps: number }> = React.memo(({ anim, fps }) => {
  const { tl } = anim;
  const cues: { src: string; t: number; v: number }[] = tl.beats.map((b) => ({ src: b.audio, t: b.t0, v: 1 }));
  const fx = (name: string, t: number, v: number) => cues.push({ src: `sfx/${name}.wav`, t, v });
  for (const m of tl.moves) {
    if (m.captured) fx("capture", m.t1 - (m.t1 - m.t0) * 0.16, 0.5);
    fx(`place-${(m.ply % 3) + 1}`, m.t1 - 0.02, m.captured ? 0.3 : 0.42);
    if (m.check && !m.mate) fx("check", m.t1, 0.45);
    if (m.badge) fx(m.badge.startsWith("!") ? "sparkle" : "check", m.t1 + 0.02, m.badge.startsWith("!") ? 0.32 : 0.35);
    if (m.mate) { fx("mate", anim.mateFx - 0.04, 0.42); fx("sparkle", anim.mateFx + 0.06, 0.26); }
  }
  for (const r of tl.rewinds) fx("rewind", r.t0, 0.28);
  for (const a of tl.arrows) fx("tick", a.t0 + 0.1, 0.22);
  for (const m of tl.marks) m.squares.forEach((_, i) => fx("tick", m.t0 + i * 0.13 + 0.05, 0.2));
  for (const p of phrases(anim.tl)) if (p.stamp) fx("whoosh", p.t0 - 0.12, 0.22);
  for (const c of tl.countdowns ?? []) for (let k = 0; k < Math.round(c.t1 - c.t0); k++) fx("tick", c.t0 + k + 0.02, 0.5);
  if (anim.mate) { fx("topple", anim.toppleAt + 0.6, 0.4); }
  // the comment sticker pops in
  if (tl.ask) { fx("whoosh", tl.ask.t - 0.1, 0.2); fx("tick", tl.ask.t + 0.1, 0.32); }
  // the gags' own sounds (made by scripts/gags.mjs, which scripts/render.mjs runs first)
  for (const g of tl.gags ?? []) cues.push({ src: `gags/${g.icon}.wav`, t: g.t, v: 0.8 });
  // music: under the narration, a little up between lines, a held breath before the checkmate, and out at the last
  // frame (short: the video loops straight back into the hook)
  const last = tl.duration;
  const music = (f: number) => {
    const t = f / fps;
    let talk = 0;
    for (const b of tl.beats) talk = Math.max(talk, ramp(t, b.t0 - 0.2, b.t0) * (1 - ramp(t, b.t1, b.t1 + 0.35)));
    let v = 0.25 - 0.115 * talk;
    if (anim.mate) v *= 1 - ramp(t, anim.mateFx - 0.5, anim.mateFx - 0.15) * (1 - ramp(t, anim.mateFx + 0.35, anim.mateFx + 1.1));
    return v * ramp(t, 0, 0.15) * (1 - ramp(t, last - 0.6, last - 0.03));
  };
  return <><Audio src={staticFile(`music/${tl.id}.wav`)} volume={music} />{cues.map((c, i) => <Sequence key={i} from={Math.max(0, Math.round(c.t * fps))} layout="none" name={c.src}><Audio src={staticFile(c.src)} volume={c.v} /></Sequence>)}</>;
});
