// Where a gag is drawn on a frame. No React here: src/Overlay.tsx draws with it, and
// scripts/gag-check.mjs runs it at build time to make sure each gag is seen on its square for its whole life.
import * as THREE from "three";
import { Anim, FOV, SCREEN_LIFT, clamp, world } from "./anim";
import { ASK_BOX, askTop, type AskPlace } from "./askBox";
import { gagMiss, gagPush, gagSpot, gagWant, type Safe } from "./gagSpot";
import type { GagCue } from "./types";

/** the scene's camera at a moment, for pinning things to the board */
export const cameraAt = (anim: Anim, t: number, width: number, height: number) => {
  const c = anim.camera(t), cam = new THREE.PerspectiveCamera(FOV, width / height, 1, 120);
  cam.position.set(...c.pos); cam.lookAt(...c.target);
  cam.setViewOffset(width, height, 0, height * SCREEN_LIFT, width, height);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  return cam;
};
/** how tall each piece stands, in squares */
export const TALL: Record<string, number> = { q: 1.75, k: 1.9, b: 1.45, n: 1.25, r: 1.1, p: 1 };

/** clear of the apps' buttons and the coach's bubble, the TikTok icons down the right, and the captions */
export const coachSafe = (): Safe => ({ top: 450, bottom: 1520, left: 40, right: 950 });

/** what a coach gag is about, on a frame: the top of the piece standing on its square as the gag starts (it stays on
 *  the square if that piece is then taken or moves on), in pixels, and its size from how wide a square looks there;
 *  null when that's behind the camera */
function subject(anim: Anim, g: GagCue, t: number, width: number, height: number) {
  const cam = cameraAt(anim, t, width, height);
  const [sx, sz] = world(g.on), t0 = g.t + 0.02;
  const near = anim.tl.pieces.map((p) => ({ p, q: anim.pose(p.id, t0) })).filter(({ q }) => q.s > 0.5 && Math.hypot(q.x - sx, q.z - sz) < 0.5)
    .sort((a, b) => Math.hypot(a.q.x - sx, a.q.z - sz) - Math.hypot(b.q.x - sx, b.q.z - sz))[0];
  const top = new THREE.Vector3(sx, near ? TALL[near.p.type] * 0.95 : 0.05, sz);
  const p = top.clone().project(cam), side = top.clone().add(new THREE.Vector3(1, 0, 0)).project(cam);
  if (p.z > 1) return null;
  return { a: { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height }, k: clamp((Math.abs(side.x - p.x) / 2) * width / 125, 0.85, 1.35) };
}

/** A coach gag on a frame (src/gagSpot.ts): where it's drawn, and how far it sits outside the safe area (`push`, px at
 *  size 1), and how far it was off what it's about as it popped (`push0`). Null when its square is behind the camera. */
export function coachGagAt(anim: Anim, g: GagCue, t: number, width: number, height: number) {
  const safe = coachSafe(), s0 = subject(anim, g, g.t, width, height), s = subject(anim, g, t, width, height);
  if (!s0 || !s) return null;
  const at0 = gagWant(g.icon, s0.a, s0.k, safe), spot = gagSpot(g.icon, at0, gagWant(g.icon, s.a, s.k, safe, at0.flip), safe);
  return { ...spot, push: gagPush(g.icon, spot, safe), push0: gagMiss(g.icon, s0.a, at0, safe), ax: s.a.x, ay: s.a.y };
}

/** Whether the comment sticker (src/Ask.tsx) covers what the end is about, while it's up: the mated king (standing or
 *  fallen) and the escape squares still marked. Wide shots of the desk are left out (the pieces are tiny there). The first
 *  thing it covers, and when; null when it covers nothing. */
export function coachAskCovers(anim: Anim, width: number, height: number, place: AskPlace = anim.tl.ask?.place ?? "low", spot = anim.tl.ask?.top, address = false) {
  const ask = anim.tl.ask;
  if (!ask) return null;
  const top = spot ?? askTop(place), box = { x0: ASK_BOX.left - 10, x1: ASK_BOX.left + ASK_BOX.width + 10, y0: top - 10, y1: top + ASK_BOX.height + 10 };
  const things: { at?: [number, number]; sq: string; ys: number[]; t0: number; t1: number; what: string }[] = [];
  if (anim.mate?.king) things.push({ sq: anim.mate.king, ys: [0.2, TALL.k], t0: ask.t, t1: anim.tl.duration, what: `the mated king on ${anim.mate.king}` });
  for (const m of anim.tl.marks) if (m.t1 > ask.t) for (const s of m.squares) things.push({ sq: s, ys: [0.05], t0: Math.max(ask.t, m.t0), t1: m.t1, what: `the marked square ${s}` });
  // the plain look's web address, on the board's near edge, once the camera has settled
  if (address) for (const x of [-1.6, 0, 1.6]) for (const z of [4.05, 4.45]) things.push({ at: anim.tl.side === "b" ? [-x, -z] : [x, z], sq: "", ys: [0], t0: ask.t + 1.2, t1: anim.tl.duration, what: "the web address" });
  const wide = anim.wideShots();
  for (let t = ask.t; t <= anim.tl.duration + 1e-6; t += 1 / 15) {
    if (wide.some((w) => t >= w.t && t < w.end)) continue;
    const cam = cameraAt(anim, t, width, height);
    for (const k of things) {
      if (t < k.t0 || t > k.t1) continue;
      const [x, z] = k.at ?? world(k.sq);
      for (const y of k.ys) {
        const p = new THREE.Vector3(x, y, z).project(cam), px = ((p.x + 1) / 2) * width, py = ((1 - p.y) / 2) * height;
        if (p.z <= 1 && px > box.x0 && px < box.x1 && py > box.y0 && py < box.y1) return { t, what: k.what };
      }
    }
  }
  return null;
}
