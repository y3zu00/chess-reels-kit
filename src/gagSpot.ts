// Where a gag sticker (src/Gag.tsx) goes and how big. No React here: the overlays use it to draw, and
// scripts/gag-check.mjs runs the same code at build time to make sure every gag is seen on its subject.
import { clamp } from "./anim";
import life from "./gags.json";

/** how long each one stays on screen (seconds): src/gags.json, which the scripts read too */
export const GAG_LIFE: Record<string, number> = life;
/** the last part of a gag's life is its fade */
export const GAG_FADE = 0.3;
/** the ones that rise off the top of a piece (or a head); the rest are stickers on it */
export const RISE = new Set(["stink", "sizzle"]);
/** the room a gag takes, in pixels at size 1: a rising one is 300 wide and 310 tall above its anchor; a sticker 200 square */
export const RISE_W = 150, RISE_H = 310, SIDE = 100;
/** a sticker's middle from the top of its piece, at size 1: standing on it (its lowest point just on the piece's top),
 *  the salt tipped over it so the grains land on it, the sweat drop at its temple, overlapping it a little */
const ON: Record<string, [number, number]> = { skull: [0, -80], fire: [0, -80], eyes: [0, -52], salt: [40, -90], sweat: [44, -15] };
for (const n of Object.keys(GAG_LIFE)) if (!RISE.has(n) && !ON[n]) throw new Error(`src/gagSpot.ts has no place on a piece for "${n}"`);
export type Safe = { top: number; bottom: number; left: number; right: number };
/** a gag's middle (the bottom middle of a rising one) in pixels, its size, and whether it's mirrored */
export type Spot = { x: number; y: number; k: number; flip: boolean };

/** Where a gag wants to be for what it's about. `a` is the top of a piece, or a head (its centre, with `r` its radius in
 *  pixels); k0 its size from how close that is (1 = a square about 125 px wide). A rising gag stands on top of it. A
 *  sticker sits beside a head, or on top of a piece: never up and away from it, because on a tipped board that's the
 *  square behind, and it would look like it's about the piece standing there. Near the right edge it goes to the left,
 *  mirrored (or as `flip` says). */
export function gagWant(icon: string, a: { x: number; y: number; r?: number }, k0: number, safe: Safe, flip?: boolean): Spot {
  if (RISE.has(icon)) return { x: a.x, y: a.r ? a.y - a.r * 0.85 : a.y, k: k0 * 1.35, flip: false };
  const k = k0 * 1.15, [ox, oy] = a.r ? [a.r * 0.95 + 55 * k, -a.r * 0.5] : ON[icon].map((v) => v * k);
  const f = flip ?? a.x + Math.max(ox, 30 * k) + SIDE * k > safe.right;
  return { x: a.x + (f ? -ox : ox), y: a.y + oy, k, flip: f };
}

/** the same, kept inside `safe` (a rising one shrinks if there's no room above: it may tuck its top 40 px under the
 *  captions, where it's fading anyway) */
export function gagFit(icon: string, w: Spot, safe: Safe): Spot {
  if (RISE.has(icon)) {
    const room = safe.top - 40, y = clamp(w.y, room + RISE_H * 0.7, safe.bottom);
    const k = Math.max(0.7, Math.min(w.k, (y - room) / RISE_H));
    // what's drawn is narrower than its box: about 110 either side of the middle
    return { x: clamp(w.x, safe.left + 110 * k, safe.right - 110 * k), y, k, flip: false };
  }
  return { x: clamp(w.x, safe.left + SIDE * w.k, safe.right - SIDE * w.k), y: clamp(w.y, safe.top + SIDE * w.k, safe.bottom - SIDE * w.k), k: w.k, flip: w.flip };
}

/** how far keeping a gag inside `safe` moves it, in pixels at size 1 (0 when it's inside) */
export function gagPush(icon: string, w: Spot, safe: Safe) { const f = gagFit(icon, w, safe); return Math.hypot(f.x - w.x, f.y - w.y) / f.k; }

/** how far a gag, fitted inside `safe` as it pops, ends up from what it's about, in pixels at size 1. On a piece: how far
 *  it was moved off its spot. On a head: how far it is off the head's rim (a big head in a close-up leaves no room beside
 *  it, so the gag may sit on its edge, but not out in the air, and not over the middle of the face). */
export function gagMiss(icon: string, a: { x: number; y: number; r?: number }, w: Spot, safe: Safe) {
  const f = gagFit(icon, w, safe);
  if (!a.r) return Math.hypot(f.x - w.x, f.y - w.y) / f.k;
  const d = Math.hypot(f.x - a.x, f.y - a.y);
  return Math.max(0, d - (a.r + 0.5 * SIDE * f.k), 0.6 * a.r - d) / f.k;
}

/** Where a gag is drawn: fitted inside `safe` as it pops (`at0`, where it wanted to be then), and from then on pinned to
 *  what it's about (`at`, where it wants to be now), moved and sized with it as the camera moves, so it never slides off
 *  it (it goes with it, under the bubble or off the edge, if the camera leaves it behind). */
export function gagSpot(icon: string, at0: Spot, at: Spot, safe: Safe): Spot {
  const f0 = gagFit(icon, at0, safe), s = at.k / at0.k;
  return { x: at.x + (f0.x - at0.x) * s, y: at.y + (f0.y - at0.y) * s, k: f0.k * s, flip: at0.flip };
}
