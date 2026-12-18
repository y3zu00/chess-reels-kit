// The gags: little cartoon stickers on a big moment, each with its own sound (scripts/gags.mjs, made in time with
// these drawings). A stink rising off a move that smells, a sizzle on a piece that just got fried, a skull for a move that
// dies, fire for a sacrifice, eyes for something suspicious, salt for whoever is salty, a sweat drop for whoever is nervous.
// Drawn here in the brand's chunky style (thick dark outlines, flat colours, a solid dark lower edge; no glows or
// gradients), so they're ours. Used by both overlays: src/Overlay.tsx (coach and duel) and src/battle/Overlay.tsx
// (battles). Where each one goes is src/gagPlace.ts and src/battle/gagPlace.ts, which the build checks with too.
import React from "react";
import { Easing, interpolate } from "remotion";
import { clamp, ramp } from "./anim";
import { GAG_FADE, GAG_LIFE, RISE, RISE_H, RISE_W, SIDE } from "./gagSpot";

const OUT = "#0b0d12";
const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const TAU = Math.PI * 2;
/** a fixed random number per index, so every frame draws the same droplets */
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** a wavy line from the bottom up, drawn on as it grows */
const wave = (key: string | number, x0: number, len: number, phase: number, amp: number, grow: number, lift: number, color: string) => {
  const pts: string[] = [];
  for (let s = 0; s <= len; s += 6) pts.push(`${(x0 + amp * (0.35 + (0.65 * s) / len) * Math.sin(s / 34 + phase)).toFixed(1)},${(-10 - s - lift).toFixed(1)}`);
  const d = `M${pts.join(" L")}`, dash = { pathLength: 1, strokeDasharray: `${grow.toFixed(3)} 2`, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return <g key={key}><path d={d} stroke={OUT} strokeWidth={27} {...dash} /><path d={d} stroke={color} strokeWidth={15} {...dash} /></g>;
};

/** green stink lines rising, two flies circling them */
const stink = (u: number) => {
  const lines = [-62, 0, 62].map((x0, i) => {
    const start = 0.04 + i * 0.09, grow = ramp(u, start, start + 0.38);
    return grow > 0 ? wave(i, x0, 215 - Math.abs(x0) * 0.55, i * 2.1 - u * 6.5, 18, grow, 30 * ramp(u, 0, GAG_LIFE.stink), "#93dc52") : null;
  });
  const flies = [0, 1].map((j) => {
    const a = ramp(u, 0.2 + j * 0.12, 0.34 + j * 0.12);
    if (a <= 0) return null;
    const dir = j ? -1 : 1, th = TAU * (1.6 * u + j * 0.5) * dir;
    const x = Math.cos(th) * (96 - j * 14), y = -150 - j * 40 + Math.sin(th) * 28 + Math.sin(u * 13 + j * 2) * 7;
    const s = (Math.sin(th) > 0 ? 1 : 0.8) * a, face = -Math.sign(Math.sin(th) || 1) * dir, up = Math.floor(u * 30 + j) % 2 === 0;
    return (
      <g key={j} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`}>
        <ellipse cx={-7} cy={-14} rx={12} ry={up ? 18 : 8} fill="#ffffff" stroke={OUT} strokeWidth={3.5} transform="rotate(-22 -7 -6)" />
        <ellipse cx={7} cy={-14} rx={12} ry={up ? 18 : 8} fill="#ffffff" stroke={OUT} strokeWidth={3.5} transform="rotate(22 7 -6)" />
        <ellipse cx={0} cy={0} rx={15} ry={11.5} fill={OUT} stroke="#93dc52" strokeWidth={2.5} />
        <circle cx={face * 14} cy={-3} r={7.5} fill={OUT} stroke="#93dc52" strokeWidth={2.5} />
      </g>
    );
  });
  return <>{lines}{flies}</>;
};

/** steam puffing up, fat popping out of the pan */
const PUFF: [number, number, number][] = [[0, 0, 30], [-26, 8, 21], [25, 6, 22], [5, -19, 20]];
const sizzle = (u: number) => {
  const puffs = [-30, 32, -6, 40, -38].map((x0, i) => {
    const v = (u - 0.02 - 0.22 * i) / 1.0;
    if (v <= 0 || v >= 1) return null;
    const y = -30 - 225 * Easing.out(Easing.quad)(v), x = x0 + 14 * Math.sin(v * 5 + i), s = 0.8 + 0.85 * v;
    const a = ramp(v, 0, 0.08) * (1 - ramp(v, 0.5, 1));
    return (
      <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`} opacity={a}>
        {PUFF.map(([px, py, r], k) => <circle key={`o${k}`} cx={px} cy={py} r={r + 6} fill={OUT} />)}
        {PUFF.map(([px, py, r], k) => <circle key={`f${k}`} cx={px} cy={py} r={r} fill="#eef3f8" />)}
        <circle cx={-8} cy={-8} r={8} fill="#ffffff" />
      </g>
    );
  });
  const drops = Array.from({ length: 9 }, (_, d) => {
    const t0 = 0.03 + 0.085 * d, tau = u - t0, life = 0.42;
    if (tau <= 0 || tau >= life) return null;
    const vx = (hash(d) - 0.5) * 520, vy = -(380 + 170 * hash(d + 40));
    const x = (hash(d + 80) - 0.5) * 36 + vx * tau, y = -10 + vy * tau + 0.5 * 1700 * tau * tau;
    return (
      <g key={d} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} opacity={1 - ramp(tau, life * 0.65, life)}>
        <circle r={10} fill="#ffcf3f" stroke={OUT} strokeWidth={4.5} />
        <circle cx={-3} cy={-3} r={3} fill="#fff7d6" />
      </g>
    );
  });
  return <>{puffs}{drops}</>;
};

const CRANIUM = "M -58 0 C -60 -52 -30 -78 0 -78 C 30 -78 60 -52 58 0 C 57 18 48 30 36 34 L 36 44 L -36 44 L -36 34 C -48 30 -57 18 -58 0 Z";
const JAW = "M -34 38 L 34 38 L 31 66 C 20 75 -20 75 -31 66 Z";
const BONE = "#f4f0e4";
/** a skull, its jaw rattling */
const skull = (u: number) => {
  const jaw = 6 * Math.abs(Math.sin(TAU * 7.5 * u)) * (1 - ramp(u, 0.22, 0.36));
  const wob = 9 * Math.sin(TAU * 2.4 * u) * Math.exp(-2.2 * u);
  return (
    <g transform={`rotate(${wob.toFixed(2)})`}>
      <path d={JAW} fill={OUT} transform={`translate(0 ${(9 + jaw).toFixed(2)})`} />
      <path d={CRANIUM} fill={OUT} transform="translate(0 9)" />
      <g transform={`translate(0 ${jaw.toFixed(2)})`}>
        <path d={JAW} fill={BONE} stroke={OUT} strokeWidth={8} strokeLinejoin="round" />
        {[-17, 0, 17].map((x) => <line key={x} x1={x} y1={44} x2={x} y2={68} stroke={OUT} strokeWidth={5} strokeLinecap="round" />)}
      </g>
      <path d={CRANIUM} fill={BONE} stroke={OUT} strokeWidth={8} strokeLinejoin="round" />
      <ellipse cx={-24} cy={-8} rx={16} ry={18} fill={OUT} />
      <ellipse cx={24} cy={-8} rx={16} ry={18} fill={OUT} />
      <circle cx={-29} cy={-14} r={4.5} fill="#ffffff" />
      <circle cx={19} cy={-14} r={4.5} fill="#ffffff" />
      <path d="M 0 12 L -9 27 Q 0 31 9 27 Z" fill={OUT} />
      <path d="M -40 -38 Q -32 -60 -9 -66" fill="none" stroke="#ffffff" strokeWidth={7} strokeLinecap="round" />
    </g>
  );
};

const FLAME = "M 4 -92 C 10 -64 44 -50 50 -10 C 56 30 32 64 0 64 C -32 64 -54 38 -50 4 C -47 -20 -30 -30 -24 -54 C -12 -38 -10 -30 -6 -26 C -10 -52 -8 -74 4 -92 Z";
const INNER = "M 2 -34 C 8 -16 28 -6 28 20 C 28 42 16 54 0 54 C -16 54 -28 42 -27 24 C -26 10 -16 2 -12 -10 C -8 0 -6 2 -2 4 C -4 -10 -4 -22 2 -34 Z";
/** a flame, flickering */
const fire = (u: number) => {
  const flick = (f: number, p: number) => `translate(0 62) scale(${(1 + 0.04 * Math.sin(TAU * f * u + p)).toFixed(3)} ${(1 + 0.08 * Math.sin(TAU * (f + 2) * u + p + 1)).toFixed(3)}) skewX(${(5 * Math.sin(TAU * 4.5 * u + p)).toFixed(2)}) translate(0 -62)`;
  return (
    <g transform="translate(0 6)">
      <path d={FLAME} fill={OUT} transform={`translate(0 9) ${flick(7, 0)}`} />
      <g transform={flick(7, 0)}><path d={FLAME} fill="#ff5d22" stroke={OUT} strokeWidth={8} strokeLinejoin="round" /></g>
      <g transform={flick(9, 2)}><path d={INNER} fill="#ffd23f" /><ellipse cx={0} cy={36} rx={11} ry={15} fill="#fff4c2" /></g>
    </g>
  );
};

/** two eyes, glancing one way, then the other, then a blink */
const eyes = (u: number) => {
  const px = interpolate(u, [0.06, 0.14, 0.46, 0.54], [0, -13, -13, 13], { ...CL, easing: Easing.inOut(Easing.quad) });
  const blink = 1 - 0.88 * Math.sin(Math.PI * clamp((u - 0.95) / 0.15));
  return (
    <>
      {[-33, 33].map((cx) => (
        <g key={cx} transform={`translate(${cx} 0) scale(1 ${blink.toFixed(3)})`}>
          <ellipse cx={0} cy={7} rx={30} ry={40} fill={OUT} />
          <ellipse cx={0} cy={0} rx={30} ry={40} fill="#ffffff" stroke={OUT} strokeWidth={8} />
          <circle cx={px} cy={6} r={15} fill={OUT} />
          <circle cx={px - 5} cy={0} r={5} fill="#ffffff" />
        </g>
      ))}
    </>
  );
};

/** a salt shaker, upside down, shaken three times (with the sound), salt falling out */
const salt = (u: number) => {
  const shake = 14 * Math.sin(TAU * 6.25 * u) * (1 - ramp(u, 0.4, 0.55));
  const th = ((-150 + shake) * Math.PI) / 180, tip: [number, number] = [70 * Math.sin(th), -70 * Math.cos(th)];
  const grains = Array.from({ length: 15 }, (_, g) => {
    const t0 = [0, 0.16, 0.32][g % 3] + 0.03 * Math.floor(g / 3), tau = u - t0;
    if (tau <= 0 || tau > 0.6) return null;
    const x = tip[0] + (hash(g) - 0.5) * 16 + (-50 + 40 * hash(g + 9)) * tau, y = tip[1] + (110 + 80 * hash(g + 19)) * tau + 450 * tau * tau;
    return <rect key={g} x={x - 5.5} y={y - 5.5} width={11} height={11} rx={2.5} fill="#ffffff" stroke={OUT} strokeWidth={3} opacity={1 - ramp(tau, 0.4, 0.6)} transform={`rotate(${(hash(g + 3) * 90).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`} />;
  });
  return (
    <>
      <g transform={`rotate(${(-150 + shake).toFixed(2)})`}>
        <path d="M -30 -34 L 30 -34 L 35 52 Q 35 62 25 62 L -25 62 Q -35 62 -35 52 Z" fill={OUT} transform="translate(0 8)" />
        <path d="M -30 -34 L 30 -34 L 35 52 Q 35 62 25 62 L -25 62 Q -35 62 -35 52 Z" fill="#dfeaf3" />
        <path d="M -30 -34 L 30 -34 L 32 4 L -32 4 Z" fill="#ffffff" />
        <path d="M -30 -34 L 30 -34 L 35 52 Q 35 62 25 62 L -25 62 Q -35 62 -35 52 Z" fill="none" stroke={OUT} strokeWidth={8} strokeLinejoin="round" />
        <line x1={-20} y1={14} x2={-22} y2={46} stroke="#ffffff" strokeWidth={6} strokeLinecap="round" />
        <path d="M -32 -34 L 32 -34 L 28 -62 Q 0 -74 -28 -62 Z" fill="#a9b4bf" stroke={OUT} strokeWidth={8} strokeLinejoin="round" />
        {[-12, 0, 12].map((x) => <circle key={x} cx={x} cy={x ? -56 : -60} r={4} fill={OUT} />)}
      </g>
      {grains}
    </>
  );
};

const DROP = "M 0 -44 C 12 -22 30 -4 30 16 C 30 34 17 46 0 46 C -17 46 -30 34 -30 16 C -30 -4 -12 -22 0 -44 Z";
/** one big nervous sweat drop, sliding down */
const sweat = (u: number) => {
  const k = ramp(u, 0.25, 1.15);
  return (
    <g transform={`translate(0 ${(34 * k).toFixed(2)}) rotate(-12) scale(1 ${(1 + 0.06 * k).toFixed(3)})`}>
      <path d={DROP} fill={OUT} transform="translate(0 7)" />
      <path d={DROP} fill="#5fc2ff" stroke={OUT} strokeWidth={7} strokeLinejoin="round" />
      <ellipse cx={-11} cy={14} rx={6} ry={11} fill="#ffffff" opacity={0.85} transform="rotate(-18 -11 14)" />
    </g>
  );
};

const DRAW: Record<string, (u: number) => React.ReactNode> = { stink, sizzle, skull, fire, eyes, salt, sweat };
for (const n of Object.keys(GAG_LIFE)) if (!DRAW[n]) throw new Error(`src/gags.json lists "${n}", but src/Gag.tsx can't draw it`);

/** one gag, u seconds after it starts: (x, y) from gagSpot in src/gagSpot.ts (the bottom middle of a rising one, the middle of a sticker);
 *  a sticker on the left of what it's about is drawn mirrored (the salt still falls onto it) */
export const Gag: React.FC<{ icon: string; u: number; x: number; y: number; k: number; flip?: boolean }> = ({ icon, u, x, y, k, flip }) => {
  const life = GAG_LIFE[icon];
  if (!(u >= 0 && u < life)) return null;
  const out = ramp(u, life - GAG_FADE, life);
  if (RISE.has(icon)) {
    const w = RISE_W * 2 * k, h = (RISE_H + 20) * k;
    return (
      <div style={{ position: "absolute", left: x - RISE_W * k, top: y - RISE_H * k, width: w, height: h, opacity: 1 - out }}>
        <svg viewBox={`${-RISE_W} ${-RISE_H} ${RISE_W * 2} ${RISE_H + 20}`} width={w} height={h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>{DRAW[icon](u)}</svg>
      </div>
    );
  }
  const s = interpolate(u, [0, 0.1, 0.2, 0.3], [0, 1.18, 0.95, 1], { ...CL, easing: Easing.out(Easing.quad) }) * (1 - 0.2 * out);
  return (
    <div style={{ position: "absolute", left: x - SIDE * k, top: y - SIDE * k, width: SIDE * 2 * k, height: SIDE * 2 * k, opacity: 1 - out, transform: `scale(${s.toFixed(3)})` }}>
      <svg viewBox={`${-SIDE} ${-SIDE} ${SIDE * 2} ${SIDE * 2}`} width={SIDE * 2 * k} height={SIDE * 2 * k} style={{ overflow: "visible", transform: flip ? "scaleX(-1)" : undefined }}>{DRAW[icon](u)}</svg>
    </div>
  );
};
