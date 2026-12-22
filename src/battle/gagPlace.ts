// Where a battle gag is drawn on a frame. No React here: src/battle/Overlay.tsx draws with it, and
// scripts/gag-check.mjs runs it at build time to make sure each gag is seen on its subject for its whole life.
import * as THREE from "three";
import { clamp } from "../anim";
import { ASK_BOX, askTop, type AskPlace } from "../askBox";
import { gagMiss, gagPush, gagSpot, gagWant, type Safe } from "../gagSpot";
import { cameraAt, TALL, type Director } from "./direct";
import type { Fx, Shot } from "./types";

/** clear of the apps' buttons and the header, the TikTok icons down the right, and the captions */
export const BATTLE_SAFE: Safe = { top: 330, bottom: 1120, left: 40, right: 950 };

/** what a battle gag is about, on a frame: `who`'s head (its centre and radius in pixels), or the top of the piece on
 *  its square as the gag starts (it stays on the square if that piece is then taken or moves on); and its size from how
 *  close the camera is. Null when that's behind the camera. */
function subject(d: Director, f: Fx, t: number, width: number, height: number) {
  const cam = cameraAt(d, t, width, height);
  const px = (v: THREE.Vector3) => ({ x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height });
  if (f.who) {
    const h = d.head(f.who, t), r = 0.12 * d.size(f.who), c = new THREE.Vector3(...h).project(cam);
    const top = new THREE.Vector3(h[0], h[1] + r, h[2]).project(cam), rr = (Math.abs(top.y - c.y) / 2) * height;
    return c.z > 1 ? null : { a: { ...px(c), r: rr }, k: clamp(rr / 70, 0.8, 1.4) };
  }
  const [sx, , sz] = d.square(f.square!, f.t), S0 = d.S(f.t);
  const near = d.tl.pieces.map((p) => ({ id: p.id, q: d.piece(p.id, f.t + 0.02) })).filter(({ q }) => q.vis && q.s > 0 && Math.hypot(q.x - sx, q.z - sz) < 0.5 * S0)
    .sort((x, y) => Math.hypot(x.q.x - sx, x.q.z - sz) - Math.hypot(y.q.x - sx, y.q.z - sz))[0];
  const S = d.S(t), top = new THREE.Vector3(...d.square(f.square!, t, near ? TALL[near.q.type] : 0.02));
  const c = top.clone().project(cam), side = top.clone().add(new THREE.Vector3(S, 0, 0)).project(cam);
  return c.z > 1 ? null : { a: px(c), k: clamp((Math.abs(side.x - c.x) / 2) * width / 125, 0.85, 1.4) };
}

/** A battle gag on a frame (src/gagSpot.ts): where it's drawn, and how far it sits outside the safe area (`push`, px at
 *  size 1), and how far it was off what it's about as it popped (`push0`). Null when what it's about is behind the camera, and from the first cut after it pops:
 *  a sticker never jumps to a new shot. */
export function battleGagAt(d: Director, f: Fx, t: number, width: number, height: number) {
  if (d.shot(t) !== d.shot(f.t)) return null;
  const s0 = subject(d, f, f.t, width, height), s = subject(d, f, t, width, height);
  if (!s0 || !s) return null;
  const at0 = gagWant(f.icon!, s0.a, s0.k, BATTLE_SAFE), spot = gagSpot(f.icon!, at0, gagWant(f.icon!, s.a, s.k, BATTLE_SAFE, at0.flip), BATTLE_SAFE);
  return { ...spot, push: gagPush(f.icon!, spot, BATTLE_SAFE), push0: gagMiss(f.icon!, s0.a, at0, BATTLE_SAFE), ax: s.a.x, ay: s.a.y };
}

/** who a shot is about: the face, hero and medium shots are of `who` (the medium one White's if it doesn't say); over
 *  someone's shoulder, and the versus shot from behind someone (Black if it doesn't say), it's the other player; the
 *  hall's table shot has both */
function about(d: Director, s: Shot): string[] {
  if (s.type === "face" || s.type === "hero") return s.who ? [s.who] : [];
  if (s.type === "medium") return [s.who ?? d.fighterOf("w").id];
  if (s.type === "over") return s.who ? [d.opponent(s.who).id] : [];
  if (s.type === "versus") return [d.opponent(s.who ?? d.fighterOf("b").id).id];
  if (s.type === "table") return d.tl.fighters.map((f) => f.id);
  return [];
}
/** the shots that show the board well enough for a gag on a piece */
const BOARD_SHOTS = new Set(["board", "clash", "piece", "top", "pin", "drop", "reveal", "hand", "table"]);
/** whether the shot a gag pops in is of what it's about: a fighter's own shot for one on a fighter (in a shot of the
 *  board they're far away, or hidden behind the pieces), a shot of the board for one on a square. Null when it is,
 *  else what the shot is. */
export function gagShotMiss(d: Director, f: Fx): string | null {
  const s = d.shot(f.t);
  if (f.who ? about(d, s).includes(f.who) : BOARD_SHOTS.has(s.type)) return null;
  return `${s.type}${s.who ? ` (${s.who})` : ""}`;
}

/** Whether the comment sticker (src/Ask.tsx), at `place`, covers a fighter's face while it's up, from the frame it pops
 *  to the last: the first face it covers, and when; null when it covers none. (Over a chest is fine: that's the low spot.) */
export function battleAskCovers(d: Director, width: number, height: number, place: AskPlace) {
  const ask = d.tl.ask;
  if (!ask) return null;
  const top = askTop("battle", place), box = { x0: ASK_BOX.left, x1: ASK_BOX.left + ASK_BOX.width, y0: top, y1: top + ASK_BOX.height };
  for (let t = ask.t; t <= d.tl.duration + 1e-6; t += 1 / 15) {
    const cam = cameraAt(d, t, width, height);
    for (const f of d.fighters) {
      const h = d.head(f.id, t), c = new THREE.Vector3(...h).project(cam);
      if (c.z > 1) continue; // behind the camera
      const r = 0.12 * d.size(f.id), rim = new THREE.Vector3(h[0], h[1] + r, h[2]).project(cam);
      // the face, with the hair and the chin
      const R = 1.25 * (Math.abs(rim.y - c.y) / 2) * height, x = ((c.x + 1) / 2) * width, y = ((1 - c.y) / 2) * height;
      if (x < -R || x > width + R || y < -R || y > height + R) continue; // off the picture
      if (Math.hypot(x - clamp(x, box.x0, box.x1), y - clamp(y, box.y0, box.y1)) < R) return { t, what: `${f.name}'s face` };
    }
  }
  return null;
}

/** when each big graphic in the middle of the screen is up, as src/battle/Overlay.tsx shows it (a gag can't share the
 *  screen with one: the build stops it) */
export const BIG: Record<string, (f: Fx, d: Director) => [number, number]> = {
  banner: (f) => [f.t - 0.05, f.t + 2.2],
  technique: (f) => [f.t - 0.05, f.t + 2.6],
  stamp: (f) => [f.t - 0.05, f.t + 2.4],
  counter: (f, d) => [f.t - 0.1, d.tl.beats[f.beat].t1 + 0.5],
  // (the comment sticker at the end: every gag is over before it pops, scripts/gags.mjs checkGags)
};
