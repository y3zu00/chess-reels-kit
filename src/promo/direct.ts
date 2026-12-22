// A promo's director: where everything is at any moment, as pure functions of time (no state between frames, so
// frames render in any order and the overlay can ask the same questions the 3D scene does). A promo happens at a
// tournament table: two seated players, a real board, the clock, the scoresheets, a phone.
import * as THREE from "three";
import { clamp, lerp, ramp, smooth } from "../anim";
import { anchor, CHAR_W, penTip, toLocal } from "./sheet";
import type { Fighter, Fx, PoseKey, PoseName, Ply, PromoTimeline, Shot } from "./types";

export type V3 = [number, number, number];
/** a square's size in metres: a real tournament board */
export const S_HALL = 0.057888;
/** the table: top height, width (x, along the players' shoulders) and depth (z, between them); the players' hips from the board's centre */
export const TABLE = { y: 0.74, w: 1.24, d: 0.72 }, HIP = 0.6;
/** a board's thickness under its squares (the squares' faces are this far over the table) */
const BOARD_T = 0.0079;
/** the props, in metres: the clock (long side between the players), the phone (its screen is 9:16, like the reel) */
export const CLOCK = { at: [0.37, -0.01] as const, w: 0.085, h: 0.052, l: 0.19, button: 0.052 };
export const PHONE = { w: 0.074, h: 0.14, d: 0.0085, sw: 0.066, sh: 0.066 * 16 / 9, sy: 0.003 };
/** a piece's height in squares (for where a hand takes it, and where a badge floats) */
export const TALL: Record<string, number> = { q: 1.75, k: 1.9, b: 1.45, n: 1.3, r: 1.1, p: 1 };
/** a prop's place and axes: x right, y up the page (or the screen), z out of its face */
export type Frame = { pos: V3; x: V3; y: V3; z: V3 };

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const mix = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const U: V3 = [0, 1, 0];
export const fileRank = (s: string) => [s.charCodeAt(0) - 97, Number(s[1]) - 1] as const;

/** A pose: body numbers a player's rig is bent into (Fighter.ts). Hands are relative to the chest, feet to the
 *  ground under the hips; r = the player's right, u = up, f = the way they face; metres for a 1.8 m person. */
export type Pose = {
  drop: number; lean: number; side: number; twist: number;
  footL: V3; footR: V3;
  handL: V3; handR: V3; elbowL: V3; elbowR: V3;
  pitch: number; yaw: number; roll: number; look: number;
};
const P = (p: Partial<Pose>): Pose => ({
  drop: 0.01, lean: 0, side: 0, twist: 0, footL: [-0.13, 0, 0.02], footR: [0.13, 0, -0.02],
  handL: [-0.27, -0.52, 0.04], handR: [0.27, -0.52, 0.04], elbowL: [-0.5, -1, -0.6], elbowR: [0.5, -1, -0.6],
  pitch: 0, yaw: 0, roll: 0, look: 1, ...p,
});
/** seated at a tournament table: hips down on the chair, feet forward under the table, forearms on the table's edge */
export const POSES: Record<PoseName, Pose> = {
  sit: SIT({}),
  write: SIT({ lean: 0.26, pitch: 0.12, handL: [-0.16, -0.21, 0.3] }),
  think: SIT({ lean: 0.2, handR: [0.12, 0.07, 0.16], elbowR: [1, -1, 0.1], handL: [-0.12, -0.2, 0.3], pitch: 0.06, roll: -0.06 }),
  review: SIT({ lean: 0.02, handL: [-0.13, -0.12, 0.3], handR: [0.13, -0.12, 0.3], elbowL: [-1, -1, 0], elbowR: [1, -1, 0], pitch: 0.16 }),
  phone: SIT({ lean: -0.2, drop: 0.42, handR: [0.06, -0.2, 0.28], elbowR: [1, -1, -0.2], handL: [-0.16, -0.34, 0.24], pitch: 0.18 }),
  slump: SIT({ lean: -0.16, drop: 0.43, handL: [-0.17, -0.36, 0.2], handR: [0.17, -0.36, 0.2], pitch: 0.34, roll: 0.05, look: 0.3 }),
};
/** a seated pose: the numbers for sitting, then the pose's own */
function SIT(p: Partial<Pose>): Pose {
  return P({ drop: 0.4, lean: 0.12, footL: [-0.13, 0, 0.47], footR: [0.13, 0, 0.45], handL: [-0.17, -0.23, 0.3], handR: [0.19, -0.23, 0.3],
    elbowL: [-0.7, -1, -0.3], elbowR: [0.7, -1, -0.3], ...p });
}
const blendPose = (a: Pose, b: Pose, k: number): Pose => {
  const o = {} as Record<string, number | V3>;
  for (const key of Object.keys(a) as (keyof Pose)[]) {
    const x = a[key], y = b[key];
    o[key] = Array.isArray(x) ? mix(x as V3, y as V3, k) : lerp(x as number, y as number, k);
  }
  return o as unknown as Pose;
};

export type PiecePose = { x: number; y: number; z: number; tilt: number; tiltDir: number; s: number; squash: number; vis: boolean; color: "w" | "b"; type: string };
export type Cam = { pos: V3; target: V3; fov: number; roll: number; lens: number; up?: V3 };
/** a hand sent somewhere: the wrist's place, how much, and how closed its fingers are */
type Reach = { at: V3; w: number; g: number } | null;
type Want = { at: V3; w: number; g: number };
/** a "write": the clock tapped, then the move written on the sheet */
type Write = { who: string; tap: number; w0: number; w1: number; ply: number; text: string };

export class Director {
  readonly fighters: Fighter[];
  private shots: Shot[];
  private byPiece = new Map<string, Ply[]>();
  private capturedAt = new Map<string, Ply>();
  /** the hits: the flashback's captures (sparks, a ring; a mate also gets an impact frame) */
  readonly impacts: { t: number; at: string; amp: number; color: string; big: boolean }[] = [];
  /** the players' actions: every clock tap and written move, the resignation, the phone */
  readonly writes: Write[] = [];
  readonly resign?: Fx;
  readonly tap?: number;

  constructor(readonly tl: PromoTimeline) {
    this.fighters = tl.fighters;
    this.shots = [...tl.shots].sort((a, b) => a.t - b.t);
    for (const p of tl.plies) {
      this.byPiece.set(p.piece, [...(this.byPiece.get(p.piece) ?? []), p]);
      if (p.captured) this.capturedAt.set(p.captured, p);
      // a piece is set down by hand, not slammed: only the flashback's captures hit
      if (!(p.flash && p.captured)) continue;
      this.impacts.push({ t: this.landing(p), at: p.to, amp: p.mate ? 1 : 0.55, color: this.fighterOf(p.color).color, big: p.mate });
    }
    // "write": after the player's last move, tap the clock, then write the move on the scoresheet
    const sheet = tl.props?.sheet;
    for (const k of tl.poses.filter((q) => q.pose === "write")) {
      const own = tl.plies.filter((p) => !p.flash && this.fighterOf(p.color).id === k.who && this.landing(p) < k.t + 1.2).at(-1);
      if (!own) continue;
      const tap = Math.max(k.t, this.landing(own) + 0.28), w0 = tap + 0.42;
      this.writes.push({ who: k.who, tap, w0, w1: w0 + 0.3 + own.san.length * 0.2, ply: (sheet?.moves.length ?? 0) + own.ply, text: own.san });
    }
    this.resign = tl.fx.find((f) => f.type === "resign");
    this.tap = tl.props?.phone?.tap;
    this.impacts.sort((a, b) => a.t - b.t);
  }

  fighterOf(side: "w" | "b") { return this.fighters.find((f) => f.side === side)!; }
  fighter(id: string) { return this.fighters.find((f) => f.id === id)!; }
  opponent(id: string) { return this.fighters.find((f) => f.id !== id)!; }
  /** when a move's piece is set down */
  landing(p: Ply) { return p.t0 + 0.88 * (p.t1 - p.t0); }

  /** the height of the squares' faces: the board on the table */
  get Y0() { return TABLE.y + BOARD_T; }
  square(s: string): V3 { const [f, r] = fileRank(s), S = S_HALL; return [(f - 3.5) * S, this.Y0, (3.5 - r) * S]; }

  // ---- the flashback: another game on the same board, in memory colours
  inFlash(t: number) { const f = this.tl.flashback; return !!f && t >= f[0] && t < f[1]; }
  /** 0 → 1 → 0 around the flashback, for the grade */
  memory(t: number) { const f = this.tl.flashback; return f ? ramp(t, f[0] - 0.02, f[0] + 0.1) * (1 - ramp(t, f[1] - 0.06, f[1] + 0.04)) : 0; }

  // ---- the players: where they sit and which way they face (yaw 0 faces +z, the model's front)
  place(id: string): { pos: V3; yaw: number } {
    const white = this.fighter(id).side === "w";
    return { pos: [0, 0, white ? HIP : -HIP], yaw: white ? Math.PI : 0 };
  }
  forward(id: string): V3 { const y = this.place(id).yaw; return [Math.sin(y), 0, Math.cos(y)]; }
  right(id: string): V3 { const y = this.place(id).yaw; return [-Math.cos(y), 0, Math.sin(y)]; }
  /** a player's size against the 1.8 m pose numbers */
  size(id: string) { return this.fighter(id).dims.head[1] / 1.623; }

  /** `reach` adds the lean towards what the hands reach for (the props held in front of the face are placed without it) */
  pose(id: string, t: number, reach = true): Pose {
    const keys = this.tl.poses.filter((p) => p.who === id);
    let cur = POSES.sit;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (t < k.t) break;
      cur = blendPose(cur, POSES[k.pose], smooth((t - k.t) / 0.45));
    }
    // lean in to reach the far side of the board; a breath
    const breath = 0.012 * Math.sin(t * 1.9 + (this.fighter(id).side === "w" ? 0 : 1.3));
    if (!reach) return { ...cur, lean: cur.lean + breath };
    const h = this.hands(id, t), F = this.forward(id), hip = this.place(id).pos;
    let lean = 0;
    for (const r of [h.l, h.r]) if (r) lean = Math.max(lean, r.w * 0.5 * clamp((dot(sub(r.at, hip), F) - 0.36) / 0.3));
    return { ...cur, lean: cur.lean + lean + breath };
  }
  /** the centre of a player's head, near enough for framing (the overlay and the camera use this; the rig is exact) */
  head(id: string, t: number, reach = true): V3 {
    const f = this.fighter(id), { pos } = this.place(id), p = this.pose(id, t, reach), k = this.size(id), F = this.forward(id);
    const up = f.dims.head[1] + 0.1 * k - p.drop * k * 0.92 - Math.abs(p.lean) * 0.12 * k;
    return add(add(pos, [0, up, 0]), mul(F, Math.sin(p.lean) * 0.55 * k + 0.05 * k));
  }
  chest(id: string, t: number): V3 { const h = this.head(id, t), k = this.size(id); return add(h, [0, -0.45 * k, 0]); }

  // ---- pieces
  piece(id: string, t: number): PiecePose {
    const info = this.tl.pieces.find((p) => p.id === id)!, S = S_HALL;
    let [f, r] = info.home as [number, number];
    let y = 0, tilt = 0, tiltDir = 0, squash = 0;
    for (const m of this.byPiece.get(id) ?? []) {
      const [ff, fr] = fileRank(m.from), [tf, tr] = fileRank(m.to);
      if (t < m.t0) { [f, r] = [ff, fr]; break; }
      if (t >= m.t1) { [f, r] = [tf, tr]; continue; }
      // a hand lifts the piece a little, carries it over and sets it down
      const u = (t - m.t0) / (m.t1 - m.t0), lift = 0.75, arc = m.type === "n" ? 0.55 : 0.15;
      const k = smooth((u - 0.22) / 0.56);
      f = lerp(ff, tf, k); r = lerp(fr, tr, k);
      if (u < 0.22) y = lift * (1 - (1 - u / 0.22) ** 3);
      else if (u < 0.78) y = lift + arc * Math.sin(Math.PI * k);
      else if (u < 0.88) y = lift * (1 - ((u - 0.78) / 0.1) ** 2);
      else { y = 0; squash = Math.sin((Math.PI * (u - 0.88)) / 0.12) * 0.13; }
      tilt = u > 0.22 && u < 0.86 ? 0.1 * Math.sin(Math.PI * k) : 0;
      tiltDir = Math.atan2(tf - ff, -(tr - fr)); // the way it moves, in board space
      squash *= 0.25;
      break;
    }
    // a captured piece is there until the capturing piece lands on it; the flashback's pieces only in the flashback
    const cap = this.capturedAt.get(id);
    const vis = (!cap || t < this.landing(cap)) && !!info.flash === this.inFlash(t);
    // a taken piece doesn't burst: it shrinks away under the piece coming down on it (the flashback's burst: shards())
    const gone = cap && !cap.flash ? 1 - 0.97 * ramp(t, this.landing(cap) - 0.16, this.landing(cap) - 0.01) : 1;
    // a resignation: the king is tipped over, towards the winner
    if (this.resign && info.type === "k" && !info.flash && this.fighterOf(info.color).id === this.resign.who) {
      const k = ramp(t, this.resign.t, this.resign.t + 0.42), fall = Math.min(1, k * k * 1.6);
      tilt = 1.5 * fall + 0.06 * Math.sin(Math.PI * clamp((t - this.resign.t - 0.42) / 0.3)) * (1 - ramp(t, this.resign.t + 0.72, this.resign.t + 0.9));
      // towards the resign's square if it names one (an empty square beside the king), else towards the winner
      if (this.resign.square) {
        const [kf, kr] = fileRank(this.resign.square), [hf, hr] = info.home as [number, number], ux = kf - hf, uz = -(kr - hr), l = Math.hypot(ux, uz) || 1;
        tiltDir = Math.atan2(-ux / l, uz / l);
      } else tiltDir = info.color === "b" ? 0 : Math.PI;
      y += 0.36 * Math.sin(Math.min(tilt, 1.5));
    }
    return { x: (f - 3.5) * S, y: this.Y0 + y * S, z: (3.5 - r) * S, tilt, tiltDir, s: S * gone, squash, vis, color: info.color, type: info.type };
  }

  // ---- hands, eyes and props
  /** a point on the table in a player's own frame: r metres to their right of the board's centre line, f towards them */
  tablePoint(id: string, r: number, f: number, h = 0): V3 {
    const R = this.right(id), F = this.forward(id);
    return [R[0] * r - F[0] * f, TABLE.y + h, R[2] * r - F[2] * f];
  }
  /** a prop lying flat on the table, turned `yaw` (its top towards the board) */
  private flat(id: string, r: number, f: number, yaw: number, h: number): Frame {
    const R = this.right(id), F = this.forward(id), c = Math.cos(yaw), s = Math.sin(yaw);
    const x: V3 = [R[0] * c + F[0] * s, 0, R[2] * c + F[2] * s], y: V3 = [F[0] * c - R[0] * s, 0, F[2] * c - R[2] * s];
    return { pos: this.tablePoint(id, r, f, h), x, y, z: U };
  }
  /** a prop held up in front of a player's face, `out` metres from the eyes and `down` below them, facing the eyes */
  private held(id: string, t: number, out: number, down: number, side: number): Frame {
    const eye = add(this.head(id, t, false), [0, 0.03, 0]), F = this.forward(id), R = this.right(id);
    const pos = add(add(add(eye, mul(F, out)), [0, -down, 0]), mul(R, side));
    const z = norm(sub(eye, pos)), y = norm(sub(U, mul(z, dot(U, z)))), x = cross(y, z);
    return { pos, x, y, z };
  }
  private blendFrame(a: Frame, b: Frame, k: number): Frame {
    if (k <= 0) return a; if (k >= 1) return b;
    const q = (f: Frame) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.z)));
    const m = new THREE.Matrix4().makeRotationFromQuaternion(q(a).slerp(q(b), k)), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
    m.extractBasis(x, y, z);
    return { pos: mix(a.pos, b.pos, k), x: x.toArray() as V3, y: y.toArray() as V3, z: z.toArray() as V3 };
  }
  /** a point on a prop's face: x, y in metres from its centre, lifted `h` off it */
  on(f: Frame, x: number, y: number, h = 0): V3 { return add(add(add(f.pos, mul(f.x, x)), mul(f.y, y)), mul(f.z, h)); }

  /** the game's scoresheet, at the player's right */
  sheet(): Frame | null { const s = this.tl.props?.sheet; return s ? this.flat(s.who, 0.4, 0.2, 0.08, 0.0007) : null; }
  /** the review: the window the old sheet is up in front of the player's eyes */
  private reviewing(): [PoseKey, number] | null {
    const k = this.tl.poses.find((q) => q.pose === "review");
    if (!k) return null;
    return [k, this.tl.poses.find((q) => q.who === k.who && q.t > k.t)?.t ?? Infinity];
  }
  /** the old, marked-up sheet: on the table at the player's left, until `review` picks it up */
  oldSheet(t: number): Frame | null {
    const s = this.tl.props?.oldSheet;
    if (!s) return null;
    const down = this.flat(s.who, -0.41, 0.19, -0.16, 0.0021), rv = this.reviewing();
    if (!rv) return down;
    const [k, end] = rv, up = this.held(s.who, t, 0.36, 0.25, -0.01);
    up.pos = add(up.pos, [0, 0.004 * Math.sin(t * 2.1), 0]);
    return this.blendFrame(down, up, ramp(t, k.t + 0.28, k.t + 0.78) * (1 - ramp(t, end + 0.1, end + 0.6)));
  }
  /** the phone: in the pocket, then out and up in front of the player's eyes */
  phone(t: number): Frame | null {
    const ph = this.tl.props?.phone, k = this.tl.poses.find((q) => q.pose === "phone");
    if (!ph || !k || t < k.t + 0.3) return null;
    const id = ph.who, R = this.right(id), F = this.forward(id), hip = this.place(id).pos;
    const pocket: Frame = { pos: add(add(add(hip, mul(R, 0.2)), mul(F, 0.12)), [0, 0.55, 0]), x: mul(F, -1), y: R, z: U };
    const up = this.held(id, t, 0.3, 0.27, 0.03);
    return this.blendFrame(pocket, up, ramp(t, k.t + 0.3, k.t + 0.95));
  }
  /** the app's icon on the phone's home screen, in metres from the screen's centre */
  static readonly ICON: [number, number] = [0, -0.012];

  /** the clock: where it stands, whose time runs, each side's time, and how far down each button is */
  clock(t: number) {
    const c = this.tl.props?.clock;
    const pos: V3 = [CLOCK.at[0], TABLE.y, CLOCK.at[1]];
    let running = c?.running ?? "w", w = c?.w ?? 0, b = c?.b ?? 0, last = 0;
    const press = { w: running === "b" ? 1 : 0, b: running === "w" ? 1 : 0 };
    for (const x of this.writes) {
      const side = this.fighter(x.who).side;
      if (t < x.tap) break;
      if (running === "w") w -= x.tap - last; else b -= x.tap - last;
      last = x.tap; running = side === "w" ? "b" : "w";
      press[side] = 1; press[side === "w" ? "b" : "w"] = 0;
    }
    if (running === "w") w -= t - last; else b -= t - last;
    // the press itself: the button goes all the way down and the other one pops up
    const hit = this.writes.find((x) => t >= x.tap - 0.06 && t < x.tap + 0.2);
    const dip = hit ? Math.sin(Math.PI * clamp((t - hit.tap + 0.06) / 0.18)) : 0;
    return { pos, running, w: Math.max(0, w), b: Math.max(0, b), press, dip, tapper: hit ? this.fighter(hit.who).side : null };
  }
  /** the top of a clock button, in the world */
  button(side: "w" | "b", t: number): V3 {
    const c = this.clock(t), down = c.press[side] * 0.006 + (c.tapper === side ? c.dip * 0.004 : 0);
    return [CLOCK.at[0], TABLE.y + CLOCK.h + 0.012 - down, CLOCK.at[1] + (side === "w" ? 1 : -1) * CLOCK.button];
  }

  /** a move being written: which, and how far through */
  writing(t: number) {
    const x = this.writes.find((q) => t >= q.w0 && t < q.w1 + 2);
    return x ? { ...x, p: clamp((t - x.w0) / (x.w1 - x.w0)) } : null;
  }
  /** how many of the game's plies are on the sheet now (the played ones, and each one written in the reel) */
  written(t: number) { const n = this.tl.props?.sheet?.moves.length ?? 0; return n + this.writes.filter((x) => t >= x.w1).length; }
  /** the pen's tip, in the world: on the paper while writing, lying on the sheet otherwise */
  penTip(t: number): { tip: V3; writing: boolean } | null {
    const sh = this.sheet();
    if (!sh) return null;
    const w = this.writing(t);
    if (w && t < w.w1 + 0.25) {
      const [px, py] = penTip(w.ply, w.text, w.p, w.text.length * CHAR_W), [lx, ly] = toLocal(px, py);
      const lift = t < w.w0 ? 1 - ramp(t, w.w0 - 0.3, w.w0) : ramp(t, w.w1, w.w1 + 0.2);
      return { tip: this.on(sh, lx, ly, 0.0005 + 0.012 * lift), writing: true };
    }
    return { tip: this.on(sh, 0.045, -0.02, 0.004), writing: false };
  }

  /** where a player's hands go, in the world, and how much (0 = the pose's own place for them) */
  hands(id: string, t: number): { l: Reach; r: Reach } {
    if (this.inFlash(t)) return { l: null, r: null };
    const F = this.forward(id), R = this.right(id), toMe = mul(F, -1);
    // the wrist sits up and back from what the fingers touch
    const grip = (p: V3, up: number, back: number, right: number): V3 => add(add(add(p, [0, up, 0]), mul(toMe, back)), mul(R, right));
    const L: Want[] = [], Rr: Want[] = [];
    // moving a piece: reach, take it from above, carry it, let go
    for (const p of this.tl.plies) {
      if (p.flash || this.fighterOf(p.color).id !== id) continue;
      const land = this.landing(p), w = ramp(t, p.t0 - 0.5, p.t0 - 0.04) * (1 - ramp(t, land + 0.06, land + 0.5));
      if (w <= 0) continue;
      const q = this.piece(p.piece, t);
      Rr.push({ at: grip([q.x, q.y + TALL[q.type] * q.s * 0.95, q.z], 0.1, 0.075, 0.012), w, g: 0.55 });
    }
    // the clock, then the pen
    for (const x of this.writes) {
      if (x.who !== id) continue;
      const side = this.fighter(id).side, wc = ramp(t, x.tap - 0.36, x.tap - 0.05) * (1 - ramp(t, x.tap + 0.1, x.tap + 0.42));
      if (wc > 0) Rr.push({ at: grip(this.button(side, t), 0.085, 0.07, 0.03), w: wc, g: 0.12 });
      const ww = ramp(t, x.w0 - 0.34, x.w0 - 0.02) * (1 - ramp(t, x.w1 + 0.1, x.w1 + 0.55)), pen = this.penTip(t);
      if (ww > 0 && pen) Rr.push({ at: grip(pen.tip, 0.085, 0.07, 0.04), w: ww, g: 0.68 });
    }
    // resigning: reach for the king and tip it over
    if (this.resign && this.resign.who === id) {
      const r0 = this.resign.t, w = ramp(t, r0 - 0.55, r0 - 0.08) * (1 - ramp(t, r0 + 0.35, r0 + 0.85));
      const king = this.tl.pieces.find((p) => p.type === "k" && !p.flash && this.fighterOf(p.color).id === id);
      if (w > 0 && king) {
        const home = this.piece(king.id, Math.min(t, r0)), top: V3 = [home.x, home.y + TALL.k * home.s * 0.85, home.z];
        // with the hand on the king's side of the body, so the arm doesn't sweep across the board
        const left = dot(sub(top, this.place(id).pos), R) < 0;
        (left ? L : Rr).push({ at: grip(add(top, mul(F, 0.05 * ramp(t, r0, r0 + 0.25))), 0.09, 0.08, left ? -0.01 : 0.01), w, g: 0.35 });
      }
    }
    // the review: both hands take the old sheet's bottom corners
    const rv = this.reviewing(), os = this.oldSheet(t);
    if (rv && os && rv[0].who === id) {
      const [k, end] = rv, w = ramp(t, k.t, k.t + 0.32) * (1 - ramp(t, end + 0.45, end + 0.85));
      if (w > 0) {
        L.push({ at: add(this.on(os, -0.058, -0.075, -0.012), mul(os.y, -0.05)), w, g: 0.5 });
        Rr.push({ at: add(this.on(os, 0.058, -0.075, -0.012), mul(os.y, -0.05)), w, g: 0.5 });
      }
    }
    // the phone: the right hand to the pocket, then it holds the phone up; the left one taps the app
    const ph = this.tl.props?.phone, pk = this.tl.poses.find((q) => q.pose === "phone" && q.who === id);
    if (ph && pk && ph.who === id) {
      const f = this.phone(t), hip = this.place(id).pos;
      const pocket = add(add(add(hip, mul(R, 0.22)), mul(F, 0.08)), [0, 0.56, 0]);
      Rr.push({ at: f ? add(this.on(f, 0.018, -0.075, -0.012), mul(f.y, -0.03)) : pocket, w: ramp(t, pk.t, pk.t + 0.3), g: 0.72 });
      if (this.tap !== undefined && f) {
        const w = ramp(t, this.tap - 0.42, this.tap - 0.06) * (1 - ramp(t, this.tap + 0.18, this.tap + 0.6));
        const touch = this.on(f, Director.ICON[0], Director.ICON[1], 0.003 + 0.012 * (1 - ramp(t, this.tap - 0.12, this.tap)));
        if (w > 0) L.push({ at: add(add(touch, mul(f.y, -0.13)), mul(f.z, 0.03)), w, g: 0.5 });
      }
    }
    const fold = (xs: Want[]): Reach => {
      let at: V3 | null = null, w = 0, g = 0.22;
      for (const x of xs) { if (x.w <= 0) continue; at = at ? mix(at, x.at, x.w) : x.at; w = 1 - (1 - w) * (1 - x.w); g = lerp(g, x.g, x.w); }
      return at ? { at, w, g } : null;
    };
    return { l: fold(L), r: fold(Rr) };
  }

  /** what a player looks at: the board, the piece in their hand, the clock, the pen, the paper, the phone */
  look(id: string, t: number): V3 {
    let at: V3 = mix(this.square("d5"), this.square("e4"), 0.5);
    const toward = (p: V3, k: number) => { if (k > 0) at = mix(at, p, k); };
    const mv = this.tl.plies.find((p) => !p.flash && t > p.t0 - 0.6 && t < p.t1 + 0.4);
    if (mv) { const q = this.piece(mv.piece, t); toward([q.x, q.y + 0.03, q.z], ramp(t, mv.t0 - 0.6, mv.t0 - 0.2) * (1 - ramp(t, mv.t1, mv.t1 + 0.4))); }
    for (const x of this.writes) if (x.who === id) {
      toward(this.button(this.fighter(id).side, t), ramp(t, x.tap - 0.45, x.tap - 0.15) * (1 - ramp(t, x.tap + 0.1, x.tap + 0.35)));
      const pen = this.penTip(t); if (pen) toward(pen.tip, ramp(t, x.w0 - 0.35, x.w0 - 0.05) * (1 - ramp(t, x.w1 + 0.2, x.w1 + 0.6)));
    }
    const rv = this.reviewing(), os = this.oldSheet(t);
    if (rv && os && rv[0].who === id) toward(os.pos, ramp(t, rv[0].t, rv[0].t + 0.3) * (1 - ramp(t, rv[1] + 0.2, rv[1] + 0.6)));
    if (this.resign) {
      const king = this.tl.pieces.find((p) => p.type === "k" && !p.flash && this.fighterOf(p.color).id === this.resign!.who)!;
      const q = this.piece(king.id, t);
      toward([q.x, q.y, q.z], ramp(t, this.resign.t - 0.6, this.resign.t - 0.3) * (1 - ramp(t, this.resign.t + 0.9, this.resign.t + 1.3)));
    }
    // a close-up looks back at us
    const s = this.shot(t);
    if (s.type === "face" && s.close && s.who === id) toward(this.camera(t).pos, ramp(t, s.t + 0.05, s.t + 0.4));
    const f = this.tl.props?.phone?.who === id ? this.phone(t) : null;
    if (f) toward(f.pos, ramp(t, (this.tl.poses.find((q) => q.pose === "phone")?.t ?? 0) + 0.4, (this.tl.poses.find((q) => q.pose === "phone")?.t ?? 0) + 0.8));
    return at;
  }

  // ---- camera
  shot(t: number) { let s = this.shots[0]; for (const q of this.shots) if (q.t <= t + 1e-6) s = q; return s; }
  nextCut(s: Shot) { return this.shots.find((q) => q.t > s.t + 1e-6)?.t ?? this.tl.duration; }

  camera(t: number): Cam {
    const s = this.shot(t);
    const u = Math.max(0, t - s.t), D = Math.max(0.5, this.nextCut(s) - s.t), k = smooth(u / D);
    const c = this.frame(s, t, k);
    // a small punch-in on every cut
    return { ...c, fov: c.fov * (1 + 0.035 * Math.exp(-u * 9)) };
  }

  private frame(s: Shot, t: number, k: number): Cam {
    const sideSign = s.side ?? 1;
    switch (s.type) {
      case "face": {
        // the table and the other player are right there: close. Seated players look down at the board, so the
        // camera sits low, near the table, looking up into the face (a close-up looks back into the lens, see look(),
        // so it needn't be as low)
        const id = s.who!, H = this.head(id, t), F = this.forward(id), R = this.right(id), sz = this.size(id);
        const d = (s.close ? 0.62 : 0.72) * sz * (1 - 0.13 * k), off = sideSign * (0.42 + 0.08 * k);
        const pos = add(add(add(H, mul(F, d)), mul(R, d * off * (s.close ? 0.5 : 0.8))), [0, (s.close ? -0.07 : s.low ? -0.3 : -0.17) * sz, 0]);
        return { pos, target: add(H, [0, (s.close ? -0.05 : s.low ? -0.14 : -0.08) * sz, 0]), fov: s.close ? 34 : 36, roll: -0.03 * sideSign, lens: 0.004 };
      }
      case "piece": {
        // high over the table from the side the camera's `from` (steep, so the pawns in front don't loom), a little off to `side`, so a king tipping over falls across the frame
        const S = S_HALL, q = this.square(s.square!), toward = (s.from ?? "w") === "w" ? 1 : -1, target: V3 = add(q, [0.35 * S * sideSign, 0.7 * S, 0]);
        return { pos: add(target, [-0.06 * sideSign, 0.34 - 0.02 * k, toward * (0.26 - 0.03 * k)]), target, fov: 30, roll: 0.02 * sideSign, lens: 0.001 };
      }
      case "hand": {
        // low over the board from the side: the piece, and the hand that takes it
        const id = s.who ?? this.fighterOf("w").id, F = this.forward(id), R = this.right(id);
        const mv = this.tl.plies.find((p) => p.beat === s.beat && !p.flash && this.fighterOf(p.color).id === id) ?? this.tl.plies.find((p) => !p.flash);
        const a = mv ? mix(this.square(mv.from), this.square(mv.to), 0.5) : this.square(s.square ?? "e4");
        const q = mv ? this.piece(mv.piece, t) : null, c: V3 = q ? mix(a, [q.x, q.y, q.z], 0.6) : a;
        // from the side away from the hand that moves (the right one), low, a little past the move: the hand comes in towards us
        const target = add(c, [0, 0.05, 0]), d = 1 - 0.1 * k;
        const pos = add(add(add(target, mul(R, -0.5 * sideSign * d)), mul(F, 0.12 * d)), [0, 0.12, 0]);
        return { pos, target, fov: 38, roll: 0.03 * sideSign, lens: 0.0012 };
      }
      case "clock": {
        const id = s.who ?? this.fighterOf("w").id, side = this.fighter(id).side, b = this.button(side, t);
        const target = add(mix(b, [CLOCK.at[0], TABLE.y + CLOCK.h * 0.6, CLOCK.at[1]], 0.45), [0, 0.012, 0]);
        const d = 1 - 0.08 * k, z = side === "w" ? 1 : -1;
        return { pos: add(target, [0.27 * d, 0.1 * d, 0.13 * z * d]), target, fov: 36, roll: 0.02, lens: 0.0009 };
      }
      case "sheet": {
        const sh = this.sheet()!, id = this.tl.props!.sheet!.who, R = this.right(id), toMe = mul(this.forward(id), -1);
        const x = this.writes.find((q) => q.who === id && q.w1 > s.t) ?? this.writes.at(-1);
        const [ax, ay] = x ? toLocal(anchor(x.ply).x + x.text.length * CHAR_W * 0.6, anchor(x.ply).y - 12) : [0, 0];
        const target = this.on(sh, ax, ay), d = 1 - 0.1 * k;
        return { pos: add(add(add(target, [0, 0.26 * d, 0]), mul(toMe, 0.13 * d)), mul(R, -0.11)), target, fov: 32, roll: 0.02, lens: 0.0007 };
      }
      case "review": {
        const id = s.who ?? this.tl.props?.oldSheet?.who ?? this.fighterOf("w").id, H = this.head(id, t), F = this.forward(id), R = this.right(id);
        const os = this.oldSheet(t)!, mk = this.tl.props?.oldSheet?.mark;
        const [mx, my] = mk ? toLocal(anchor(mk.ply).x + 60, anchor(mk.ply).y - 12) : [0, 0];
        // beside the head, over the right shoulder, onto the red circle
        const target = mix(os.pos, this.on(os, mx, my), 0.3 + 0.5 * k);
        const pos = add(add(add(H, mul(R, 0.2 - 0.03 * k)), mul(F, -0.02 + 0.05 * k)), [0, 0.02, 0]);
        return { pos, target, fov: 32 - 4 * k, roll: 0.02, lens: 0.0009 };
      }
      case "flashback": {
        const sqs = s.focus ?? ["e4", "d5"], pts = sqs.map((q) => this.square(q)), c = mul(pts.reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / pts.length);
        const target = add(c, [0, 0.02, 0]), d = 1 - 0.12 * k, side = (s.from ?? "w") === "w" ? 1 : -1;
        return { pos: add(target, [0.07 * side * d, 0.36 * d, 0.3 * side * d]), target, fov: 36, roll: 0.02, lens: 0.0005 };
      }
      case "medium": {
        const id = s.who ?? this.fighterOf("w").id, C = this.chest(id, t), F = this.forward(id), R = this.right(id);
        const target = add(C, [0, 0.17, 0]), d = 1 - 0.07 * k;
        return { pos: add(add(add(C, mul(F, 1.05 * d)), mul(R, 0.44 * sideSign * d)), [0, 0.1, 0]), target, fov: 38, roll: -0.02 * sideSign, lens: 0.002 };
      }
      case "phone": {
        // through the player's own eyes at the phone; then the push into its screen, which ends filling the frame exactly
        const id = s.who ?? this.tl.props?.phone?.who ?? this.fighterOf("w").id, F = this.forward(id), R = this.right(id);
        const pk = this.tl.poses.find((q) => q.pose === "phone")?.t ?? s.t, f = this.phone(Math.max(t, pk + 1.0))!;
        const screen = this.on(f, 0, PHONE.sy), H = this.head(id, t, false);
        const pov = add(add(add(H, mul(F, 0.14)), [0, 0.035, 0]), mul(R, 0.025));
        const fill = this.tl.clip?.fill ?? Infinity, kk = smooth((t - (fill - 0.95)) / 0.95), fovFill = 30;
        const end = add(screen, mul(f.z, PHONE.sh / 2 / Math.tan((fovFill * Math.PI) / 360)));
        const up = norm(mix(U, f.y, kk));
        return { pos: mix(pov, end, kk), target: mix(add(screen, [0, -0.012, 0]), screen, kk), fov: lerp(40, fovFill, kk), roll: 0, lens: 0.0008 * (1 - kk), up };
      }
      case "table": default: {
        const a = 0.35 * sideSign + 0.08 * k * sideSign;
        return { pos: [Math.sin(a + Math.PI / 2 * sideSign) * 1.9, 1.38 - 0.06 * k, Math.cos(a + Math.PI / 2 * sideSign) * 1.9], target: [0, 0.88, 0], fov: 34, roll: 0, lens: 0.003 };
      }
    }
  }

  // ---- the look of the moment, for the post-processing and the overlay
  /** a white flash: into the flashback and out of it */
  flash(t: number) {
    let a = 0;
    const fb = this.tl.flashback;
    if (fb) for (const x of fb) a = Math.max(a, 0.55 * ramp(t, x - 0.03, x + 0.01) * (1 - ramp(t, x + 0.03, x + 0.28)));
    return a;
  }
  /** an impact frame: two or three frames of inverted, high-contrast black and white on a mate */
  impactFrame(t: number) {
    for (const h of this.impacts) if (h.big && t >= h.t - 0.005 && t < h.t + 0.1) return t < h.t + 0.05 ? 1 : 2;
    return 0;
  }
  chroma(t: number) { return 0.001 + 0.005 * this.memory(t) + 0.004 * this.flash(t); }

  /** shards: a capture in the flashback bursts the captured piece */
  shards() { return this.tl.plies.filter((p) => p.captured && p.flash).map((p) => ({ t: this.landing(p), piece: p.captured!, at: p.to, color: p.captured![0] as "w" | "b", seed: p.ply })); }
}

/** the 3D camera of a moment, exactly as the scene sets it up (for pinning things to the world) */
export function cameraAt(d: Director, t: number, width: number, height: number) {
  const c = d.camera(t), cam = new THREE.PerspectiveCamera(c.fov, width / height, 0.05, 900);
  const pos = new THREE.Vector3(...c.pos), target = new THREE.Vector3(...c.target), fwd = target.clone().sub(pos).normalize();
  cam.position.copy(pos);
  cam.up.set(...(c.up ?? [0, 1, 0])).applyAxisAngle(fwd, c.roll);
  cam.lookAt(target);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  return cam;
}
