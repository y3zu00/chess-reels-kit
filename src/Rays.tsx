import React from "react";

// The site's light shafts (blunderrep-web, src/components/fx/backdrops.tsx: Rays and Shafts), drawn the same way: a soft
// glow at the light and two fans of shafts, each one conic gradient, that sway a degree or two against each other and
// swell. On the site CSS animations move them; here the frame's time does, so every render is the same.
const LIGHT = { x: 50, y: -6, from: 112, span: 136 }; // top centre
const SHAFTS_A: [number, number][] = [[0.07, 0.05], [0.2, 0.03], [0.31, 0.07], [0.46, 0.04], [0.58, 0.08], [0.73, 0.035], [0.85, 0.06]];
const SHAFTS_B: [number, number][] = [[0.12, 0.025], [0.26, 0.05], [0.39, 0.03], [0.52, 0.02], [0.66, 0.055], [0.79, 0.03], [0.93, 0.04]];
const BELL: [number, number][] = [[1, 0], [0.8, 0.1], [0.6, 0.34], [0.4, 0.66], [0.2, 0.9], [0, 1]];
const tint = (hex: string, pct: number) => `${hex}${Math.round(Math.max(0, Math.min(100, pct)) * 2.55).toString(16).padStart(2, "0")}`;

const fan = (shafts: [number, number][], color: string, strength: number, spread: number) => {
  const span = Math.min(LIGHT.span * spread, 175), start = LIGHT.from + (LIGHT.span - span) / 2, stops = ["transparent 0deg"];
  let last = 0;
  const stop = (deg: number, share: number) => { last = Math.max(last, Math.min(span, deg)); stops.push(`${tint(color, strength * share)} ${last.toFixed(2)}deg`); };
  for (const [at, half] of shafts) {
    const mid = at * span, w = half * span;
    for (const [reach, share] of BELL) stop(mid - w * reach, share);
    for (let k = BELL.length - 2; k >= 0; k--) stop(mid + w * BELL[k][0], BELL[k][1]);
  }
  stops.push(`transparent ${span.toFixed(2)}deg`, "transparent 360deg");
  return `conic-gradient(from ${start.toFixed(2)}deg at ${LIGHT.x}% ${LIGHT.y}%, ${stops.join(", ")})`;
};
// the site's ray-sway (±1.7° over 17s and 23s, eased, back and forth) and ray-swell (opacity .72 to 1 over 8s and 11s)
const sway = (t: number, period: number, dir: number) => { const k = (t / period) % 2, u = k < 1 ? k : 2 - k; return dir * (-1.7 + 3.4 * (0.5 - 0.5 * Math.cos(Math.PI * u))); };
const swell = (t: number, period: number) => 0.86 + 0.14 * Math.cos((2 * Math.PI * t) / period);

export const Rays: React.FC<{ t: number; color: string; opacity?: number; spread?: number; length?: number }> = ({ t, color, opacity = 1, spread = 1.1, length = 2.6 }) => {
  const at = `${LIGHT.x}% ${LIGHT.y}%`, reach = Math.round(42 * (length / 2.4)), sp = 0.55 + spread * 0.45;
  const mask = `radial-gradient(ellipse ${reach + 18}% ${reach}% at ${at}, #000 0%, rgba(0, 0, 0, 0.55) 38%, transparent 100%)`;
  const layer = (shafts: [number, number][], strength: number, rot: number, op: number): React.CSSProperties => ({
    position: "absolute", inset: "-12%", backgroundImage: fan(shafts, color, strength * opacity, sp), transformOrigin: at, transform: `rotate(${rot}deg)`, opacity: op, maskImage: mask, WebkitMaskImage: mask,
  });
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", mixBlendMode: "screen" }}>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 70% 85% at ${at}, ${tint(color, 30 * opacity)}, ${tint(color, 8 * opacity)} 45%, transparent 75%)` }} />
      <div style={layer(SHAFTS_A, 26, sway(t, 17, 1), swell(t, 8))} />
      <div style={layer(SHAFTS_B, 20, sway(t, 23, -1), swell(t, 11))} />
    </div>
  );
};
