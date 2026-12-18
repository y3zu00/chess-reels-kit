// The gags: real emoji slapped on a big moment, meme-style, each with its own sound (scripts/gags.mjs; every move here is
// timed to its sound). 🤢 rising off a move that stinks with flies circling it, 🍳 sizzling on a piece that just got fried,
// 💀 for a move that dies, 🔥 for a sacrifice, 👀 for something suspicious, 🧂 for whoever is salty, 😰 for whoever is
// nervous. The art is Google's Noto Emoji (public/emoji; SIL Open Font License 1.1, in public/emoji/LICENSE), shown as
// images, never typed characters, so every computer renders the same faces. Used by both overlays: src/Overlay.tsx
// (coach and duel) and src/battle/Overlay.tsx (battles). Where each one goes is src/gagSpot.ts; the sizes here fit it.
import React from "react";
import { Easing, Img, interpolate, staticFile } from "remotion";
import { clamp, ramp } from "./anim";
import { GAG_FADE, GAG_LIFE, RISE } from "./gagSpot";

const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const TAU = Math.PI * 2;
/** a fixed random number per index, so every frame draws the same grains */
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const f2 = (n: number) => n.toFixed(2);

/** the Noto Emoji files in public/emoji */
const EMOJI = { sick: "1f922", fly: "1fab0", pan: "1f373", puff: "1f4a8", skull: "1f480", fire: "1f525", eyes: "1f440", salt: "1f9c2", sweat: "1f630" } as const;
type Emoji = keyof typeof EMOJI;
/** a gag's units: 1 is a pixel at size 1. Its (0, 0) is the middle of a sticker, or the spot a rising one rises from. */
type Draw = (u: number, k: number) => React.ReactNode;

/** One emoji, its middle at (x, y), s units square. It's laid out in real pixels (not scaled up) so it stays sharp;
 *  `tf` is a CSS transform about `origin` (anything in it that moves it is in pixels, so already times k). The art fills
 *  about 94% of its square, which the sizes below allow for. */
const em = (key: React.Key, e: Emoji, k: number, x: number, y: number, s: number, tf?: string, origin = "50% 50%", opacity?: number) => (
  <Img key={key} src={staticFile(`emoji/emoji_u${EMOJI[e]}.svg`)} style={{ position: "absolute", left: (x - s / 2) * k, top: (y - s / 2) * k, width: s * k, height: s * k, transform: tf, transformOrigin: origin, opacity }} />
);
/** the bits drawn around the emoji (the fat, sparks and salt), in the same units */
const BOX = 340;
const art = (key: React.Key, k: number, children: React.ReactNode) => (
  <svg key={key} width={BOX * 2 * k} height={BOX * 2 * k} viewBox={`${-BOX} ${-BOX} ${BOX * 2} ${BOX * 2}`} style={{ position: "absolute", left: -BOX * k, top: -BOX * k, overflow: "visible" }}>{children}</svg>
);
/** an emoji popping in, past its size and back */
const popIn = (u: number) => interpolate(u, [0, 0.1, 0.2, 0.28], [0.2, 1.15, 0.95, 1], { ...CL, easing: Easing.out(Easing.quad) });

/** 🤢 rising off the piece on the blorp, and two 🪰 circling it with the buzz (in front of it on the near side of their
 *  circle, behind it on the far side), flying off up as the buzz fades. (Drawn stink lines beside the face read as arms.) */
const stink: Draw = (u, k) => {
  const fy = -66 - 100 * Easing.out(Easing.quad)(ramp(u, 0.05, GAG_LIFE.stink)), sway = 7 * Math.sin(TAU * 1.1 * u);
  const back: React.ReactNode[] = [], front: React.ReactNode[] = [];
  [0, 1].forEach((j) => {
    const gone = ramp(u, 1.12, 1.38), a = ramp(u, 0.2 + j * 0.12, 0.34 + j * 0.12) * (1 - gone);
    if (a <= 0) return;
    const dir = j ? -1 : 1, th = TAU * (1.6 * u + j * 0.5) * dir, near = Math.sin(th) > 0;
    const x = Math.cos(th) * (88 - j * 10), y = fy - 8 - j * 24 + Math.sin(th) * 24 + Math.sin(u * 13 + j * 2) * 6 - 70 * gone;
    const s = (near ? 1 : 0.8) * a, right = -Math.sin(th) * dir > 0; // the fly faces left as drawn: mirrored when it flies right
    (near ? front : back).push(em(`f${j}`, "fly", k, x, y, 72, `scale(${f2(right ? -s : s)}, ${f2(s)}) rotate(${f2(9 * Math.sin(TAU * 15 * u + j))}deg)`));
  });
  return [...back, em("face", "sick", k, 0, fy, 140, `rotate(${f2(sway)}deg) scale(${f2(popIn(u))})`), ...front];
};

/** 🍳 sizzling on the piece (shaking with the hiss), 💨 steam puffing up out of it, fat spitting out with the crackle */
const PUFF_X = [-30, 32, -6, 40, -38];
const sizzle: Draw = (u, k) => {
  const hiss = 1 - ramp(u, 0.9, 1.4);
  const shake = `translate(${f2(2.5 * k * Math.sin(TAU * 13 * u) * hiss)}px, 0px) rotate(${f2(3.5 * Math.sin(TAU * 9 * u + 1) * hiss)}deg)`;
  const puffs = PUFF_X.map((x0, i) => {
    const v = u - 0.02 - 0.22 * i;
    if (v <= 0 || v >= 1) return null;
    const x = x0 * 0.8 + 12 * Math.sin(v * 5 + i), y = -118 - 140 * Easing.out(Easing.quad)(v), s = 0.75 + 0.55 * v;
    return em(`p${i}`, "puff", k, x, y, 76, `rotate(-90deg) scale(${f2(s)})`, undefined, ramp(v, 0, 0.1) * (1 - ramp(v, 0.5, 1)));
  });
  const fat = Array.from({ length: 9 }, (_, d) => {
    const t0 = 0.03 + 0.085 * d, tau = u - t0, life = 0.42;
    if (tau <= 0 || tau >= life) return null;
    const vx = (hash(d) - 0.5) * 520, vy = -(380 + 170 * hash(d + 40));
    const x = (hash(d + 80) - 0.5) * 36 + vx * tau, y = -80 + vy * tau + 0.5 * 1700 * tau * tau;
    return <circle key={d} cx={f2(x)} cy={f2(y)} r={5} fill="#ffe27a" stroke="#c77800" strokeWidth={2} opacity={1 - ramp(tau, life * 0.65, life)} />;
  });
  return [...puffs, em("pan", "pan", k, 0, -64, 132, `${shake} scale(${f2(popIn(u))})`), art("fat", k, fat)]; // its lowest point on the piece's top
};

/** 💀 rattling: a jolt one way, then the other, on each of the sound's bony clicks */
const CLICKS = [0, 0.05, 0.092, 0.13, 0.163, 0.192, 0.218];
const skull: Draw = (u, k) => {
  let jolt = 0;
  CLICKS.forEach((c, i) => { if (u >= c) jolt += (i % 2 ? -1 : 1) * 0.85 ** i * Math.exp(-(u - c) * 45); });
  const tf = `translate(0px, ${f2(-6 * k * Math.abs(jolt))}px) rotate(${f2(9 * jolt)}deg) scale(1, ${f2(1 - 0.06 * Math.abs(jolt))})`;
  return em("skull", "skull", k, 0, 0, 166, tf, "50% 80%"); // its lowest point 78 below its middle (gagSpot puts it 80 above the piece)
};

/** 🔥 flickering, sparks flying off it with the crackle */
const fire: Draw = (u, k) => {
  const flick = `skewX(${f2(4 * Math.sin(TAU * 4.5 * u))}deg) scale(${(1 + 0.035 * Math.sin(TAU * 7 * u)).toFixed(3)}, ${(1 + 0.07 * Math.sin(TAU * 9 * u + 1)).toFixed(3)})`;
  const sparks = Array.from({ length: 7 }, (_, i) => {
    const tau = u - (0.15 + 0.13 * i), life = 0.45;
    if (tau <= 0 || tau >= life) return null;
    const x = (hash(i + 5) - 0.5) * 70 + (hash(i + 25) - 0.5) * 120 * tau, y = -50 - 190 * tau + 120 * tau * tau;
    return <circle key={i} cx={f2(x)} cy={f2(y)} r={f2(5.5 * (1 - (0.5 * tau) / life))} fill="#ffd23f" stroke="#e65100" strokeWidth={2.5} opacity={1 - ramp(tau, life * 0.6, life)} />;
  });
  return [em("fire", "fire", k, 0, 0, 164, flick, "50% 97%"), art("sparks", k, sparks)]; // lowest point 77 below the middle (gagSpot: 80)
};

/** 👀 glancing left on the first blip and right on the second (the art looks left; mirrored it looks right), then a blink */
const eyes: Draw = (u, k) => {
  const shift = interpolate(u, [0.06, 0.12, 0.46, 0.52], [0, -12, -12, 12], { ...CL, easing: Easing.inOut(Easing.quad) });
  const look = u >= 0.46 ? -1 : 1, blink = 1 - 0.85 * Math.sin(Math.PI * clamp((u - 0.95) / 0.15));
  return em("eyes", "eyes", k, 0, 0, 144, `translate(${f2(shift * k)}px, 0px) rotate(${f2(shift * 0.3)}deg) scale(${look}, ${blink.toFixed(3)})`); // 50 below the middle (gagSpot: 52)
};

/** 🧂 tipped over them, shaken three times with the sound, salt falling out of its cap */
const salt: Draw = (u, k) => {
  const shake = 14 * Math.sin(TAU * 6.25 * u) * (1 - ramp(u, 0.4, 0.55)), deg = -150 + shake, th = (deg * Math.PI) / 180;
  const tip: [number, number] = [64 * Math.sin(th), -64 * Math.cos(th)];
  const grains = Array.from({ length: 15 }, (_, g) => {
    const t0 = [0, 0.16, 0.32][g % 3] + 0.03 * Math.floor(g / 3), tau = u - t0;
    if (tau <= 0 || tau > 0.6) return null;
    const x = tip[0] + (hash(g) - 0.5) * 16 + (-50 + 40 * hash(g + 9)) * tau, y = tip[1] + (110 + 80 * hash(g + 19)) * tau + 450 * tau * tau;
    return <rect key={g} x={f2(x - 4.5)} y={f2(y - 4.5)} width={9} height={9} rx={2} fill="#ffffff" stroke="#7d8b96" strokeWidth={2} opacity={1 - ramp(tau, 0.4, 0.6)} transform={`rotate(${(hash(g + 3) * 90).toFixed(1)} ${f2(x)} ${f2(y)})`} />;
  });
  return [em("salt", "salt", k, 0, 0, 150, `rotate(${f2(deg)}deg)`), art("grains", k, grains)];
};

/** 😰 trembling, with a gulp on the plink */
const sweat: Draw = (u, k) => {
  const gulp = 1 - 0.07 * Math.sin(Math.PI * clamp(u / 0.25));
  const tf = `translate(${f2(1.8 * k * Math.sin(TAU * 17 * u))}px, 0px) rotate(${f2(3 * Math.sin(TAU * 11 * u))}deg) scale(${(2 - gulp).toFixed(3)}, ${gulp.toFixed(3)})`;
  return em("sweat", "sweat", k, 0, 0, 130, tf, "50% 90%"); // 57 below the middle (gagSpot: 60)
};

const DRAW: Record<string, Draw> = { stink, sizzle, skull, fire, eyes, salt, sweat };
for (const n of Object.keys(GAG_LIFE)) if (!DRAW[n]) throw new Error(`src/gags.json lists "${n}", but src/Gag.tsx can't draw it`);

/** One gag, u seconds after it starts: (x, y) from gagSpot in src/gagSpot.ts (the spot a rising one rises from, the
 *  middle of a sticker). A sticker pops in; one on the left of what it's about is mirrored (the salt still falls onto it). */
export const Gag: React.FC<{ icon: string; u: number; x: number; y: number; k: number; flip?: boolean }> = ({ icon, u, x, y, k, flip }) => {
  const life = GAG_LIFE[icon];
  if (!(u >= 0 && u < life)) return null;
  const out = ramp(u, life - GAG_FADE, life);
  const s = RISE.has(icon) ? 1 : interpolate(u, [0, 0.1, 0.2, 0.3], [0, 1.18, 0.95, 1], { ...CL, easing: Easing.out(Easing.quad) }) * (1 - 0.2 * out);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 0, height: 0, opacity: 1 - out, transform: `scale(${(flip ? -s : s).toFixed(3)}, ${s.toFixed(3)})`, transformOrigin: "0 0" }}>
      {DRAW[icon](u, k)}
    </div>
  );
};
