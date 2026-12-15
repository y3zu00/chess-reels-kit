// A battle reel's director: where everything is at any moment, as pure functions of time (no state between frames, so
// frames render in any order and the overlay can ask the same questions the 3D scene does).
import { clamp, lerp, ramp, smooth } from "../anim";
import type { BattleTimeline, Fighter, Fx, PoseName, Ply, Shot } from "./types";

export type V3 = [number, number, number];
/** a square's size in metres: a giant outdoor set in the park, colossal inside the domain */
export const S_PARK = 0.62, S_DOMAIN = 3.2;
const LIFT = 1.25; // how high a piece rises before it flies (squares)

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const mix = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const fileRank = (s: string) => [s.charCodeAt(0) - 97, Number(s[1]) - 1] as const;

/** A pose: body numbers a fighter's rig is bent into (scene/Fighter.ts). Hands are relative to the chest, feet to the
 *  ground under the hips; r = the fighter's right, u = up, f = the way they face; metres for a 1.8 m person. */
export type Pose = {
  drop: number; lean: number; side: number; twist: number; float: number; bounce: number;
  footL: V3; footR: V3; kneel: number;
  handL: V3; handR: V3; elbowL: V3; elbowR: V3;
  pitch: number; yaw: number; roll: number; look: number;
};
const P = (p: Partial<Pose>): Pose => ({
  drop: 0.01, lean: 0, side: 0, twist: 0, float: 0, bounce: 0, footL: [-0.13, 0, 0.02], footR: [0.13, 0, -0.02], kneel: 0,
  handL: [-0.27, -0.52, 0.04], handR: [0.27, -0.52, 0.04], elbowL: [-0.5, -1, -0.6], elbowR: [0.5, -1, -0.6],
  pitch: 0, yaw: 0, roll: 0, look: 1, ...p,
});
export const POSES: Record<PoseName, Pose> = {
  idle: P({}),
  cane: P({ lean: 0.08, handL: [0.02, -0.4, 0.3], handR: [0.06, -0.43, 0.3], elbowL: [-1, -0.6, 0.2], elbowR: [1, -0.6, 0.2], pitch: 0.02 }),
  cross: P({ lean: -0.07, handL: [0.11, -0.2, 0.2], handR: [-0.12, -0.25, 0.22], elbowL: [-1, -0.7, 0.5], elbowR: [1, -0.8, 0.5], pitch: -0.08, roll: 0.05, footL: [-0.17, 0, 0.03], footR: [0.17, 0, -0.03] }),
  point: P({ lean: 0.06, twist: 0.12, handR: [0.12, 0.06, 0.6], elbowR: [1, -0.6, -0.2], handL: [-0.3, -0.38, -0.04], elbowL: [-1, 0.1, -0.4], footL: [-0.16, 0, 0.12], footR: [0.16, 0, -0.1], pitch: -0.06 }),
  cast: P({ lean: 0.08, twist: 0.1, handR: [0.12, -0.02, 0.58], elbowR: [1, -0.8, -0.2], handL: [-0.32, -0.34, 0.08], elbowL: [-1, -0.4, -0.4], drop: 0.05, footL: [-0.2, 0, 0.16], footR: [0.2, 0, -0.14] }),
  summon: P({ lean: -0.1, handL: [-0.42, 0.42, 0.16], handR: [0.42, 0.42, 0.16], elbowL: [-1, -0.3, -0.3], elbowR: [1, -0.3, -0.3], pitch: -0.18, footL: [-0.2, 0, 0.02], footR: [0.2, 0, -0.02] }),
  laugh: P({ lean: -0.26, side: 0.05, handL: [0.02, -0.4, 0.2], elbowL: [-1, -0.5, 0.2], handR: [0.18, -0.08, 0.55], elbowR: [1, -0.8, -0.2], pitch: -0.32, bounce: 1, footL: [-0.16, 0, 0.04], footR: [0.16, 0, -0.04] }),
  shock: P({ lean: -0.18, drop: 0.06, handL: [-0.24, 0.08, 0.3], handR: [0.24, 0.1, 0.3], elbowL: [-1, -1, 0], elbowR: [1, -1, 0], pitch: -0.25, footL: [-0.22, 0, 0.1], footR: [0.22, 0, -0.16] }),
  defeat: P({ drop: 0.5, lean: 0.42, kneel: 1, footL: [-0.16, 0, 0.36], footR: [0.17, 0.02, -0.45], handL: [-0.12, -0.42, 0.42], elbowL: [-1, -0.5, -0.2], handR: [0.16, -0.62, 0.42], elbowR: [1, -0.4, -0.2], pitch: 0.55, look: 0 }),
};
const blendPose = (a: Pose, b: Pose, k: number): Pose => {
  const o = {} as Record<string, number | V3>;
  for (const key of Object.keys(a) as (keyof Pose)[]) {
    const x = a[key], y = b[key];
    o[key] = Array.isArray(x) ? mix(x as V3, y as V3, k) : lerp(x as number, y as number, k);
  }
  return o as unknown as Pose;
};

export type PiecePose = { x: number; y: number; z: number; ry: number; tilt: number; tiltDir: number; s: number; squash: number; vis: boolean; glow: number; color: "w" | "b"; type: string };
export type Cam = { pos: V3; target: V3; fov: number; roll: number; lens: number };

export class Director {
  readonly fighters: Fighter[];
  private shots: Shot[];
  private byPiece = new Map<string, Ply[]>();
  private capturedAt = new Map<string, Ply>();
  readonly impacts: { t: number; at: V3 | string; amp: number; color: string; big: boolean }[] = [];
  readonly mate?: Ply;
  readonly power?: Fx;
  readonly card?: number;

  constructor(readonly tl: BattleTimeline) {
    this.fighters = tl.fighters;
    this.shots = [...tl.shots].sort((a, b) => a.t - b.t);
    for (const p of tl.plies) {
      this.byPiece.set(p.piece, [...(this.byPiece.get(p.piece) ?? []), p]);
      if (p.captured) this.capturedAt.set(p.captured, p);
      this.impacts.push({ t: this.landing(p), at: p.to, amp: p.mate ? 1 : p.captured ? 0.55 : 0.32, color: this.fighterOf(p.color).color, big: p.mate });
    }
    for (const f of tl.fx) if (f.type === "impact") this.impacts.push({ t: f.t, at: f.square ?? "e4", amp: f.big ? 1.2 : 0.7, color: "#ffffff", big: !!f.big });
    this.impacts.sort((a, b) => a.t - b.t);
    this.mate = tl.plies.find((p) => p.mate);
    this.power = tl.fx.find((f) => f.type === "power");
    this.card = tl.beats.find((b) => b.card)?.t0;
  }

  fighterOf(side: "w" | "b") { return this.fighters.find((f) => f.side === side)!; }
  fighter(id: string) { return this.fighters.find((f) => f.id === id)!; }
  opponent(id: string) { return this.fighters.find((f) => f.id !== id)!; }
  /** when a move's piece hits the board */
  landing(p: Ply) { return p.t0 + 0.88 * (p.t1 - p.t0); }

  // ---- the domain
  get d0() { return this.tl.domain?.[0] ?? Infinity; }
  get d1() { return this.tl.domain?.[1] ?? Infinity; }
  /** the world is the domain (switches at the white flash) */
  inDomain(t: number) { return t >= this.d0 + 0.14 && t < this.d1 + 0.12; }
  /** 0 → 1 as the board grows into the domain */
  grow(t: number) { return this.inDomain(t) ? 0.04 + 0.96 * smooth((t - this.d0 - 0.14) / 1.25) : 0; }
  S(t: number) { return lerp(S_PARK, S_DOMAIN, this.grow(t)); }
  square(s: string, t: number, y = 0): V3 { const [f, r] = fileRank(s), S = this.S(t); return [(f - 3.5) * S, y * S, (3.5 - r) * S]; }

  // ---- fighters: where they stand and which way they face (yaw 0 faces +z, the model's front)
  place(id: string, t: number): { pos: V3; yaw: number } {
    const f = this.fighter(id), white = f.side === "w";
    if (this.inDomain(t)) {
      if (white) return { pos: [1.6, 3.4 + Math.sin(t * 1.7) * 0.12, 4 * S_DOMAIN + 3.6], yaw: Math.PI };
      return { pos: [0.45, 0, -9.7], yaw: 0.12 };
    }
    const S = S_PARK;
    return { pos: [0.4, 0, (white ? 1 : -1) * (4 * S + 1.15)], yaw: white ? Math.PI : 0 };
  }
  forward(id: string, t: number): V3 { const y = this.place(id, t).yaw; return [Math.sin(y), 0, Math.cos(y)]; }
  right(id: string, t: number): V3 { const y = this.place(id, t).yaw; return [-Math.cos(y), 0, Math.sin(y)]; }
  /** fighter size against the 1.8 m pose numbers */
  size(id: string) { return this.fighter(id).dims.head[1] / 1.623; }

  pose(id: string, t: number): Pose {
    const keys = this.tl.poses.filter((p) => p.who === id);
    let cur = POSES[this.fighter(id).side === "w" ? "cane" : "idle"];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (t < k.t) break;
      cur = blendPose(cur, POSES[k.pose], smooth((t - k.t) / 0.26));
    }
    // a fighter whose piece is moving casts it
    const own = this.tl.plies.filter((p) => this.fighterOf(p.color).id === id);
    const w = Math.max(0, ...own.map((p) => ramp(t, p.t0 - 0.38, p.t0 - 0.08) * (1 - ramp(t, p.t1 + 0.1, p.t1 + 0.45))));
    if (w > 0 && !(this.inDomain(t) && this.fighter(id).side === "w")) cur = blendPose(cur, POSES.cast, w * 0.95);
    if (this.mate && this.fighterOf(this.mate.color).id !== id && t > this.landing(this.mate) - 0.05) {
      cur = blendPose(cur, POSES.defeat, ramp(t, this.landing(this.mate) + 0.35, this.landing(this.mate) + 0.9));
    }
    if (this.inDomain(t) && this.fighter(id).side === "w") cur = { ...cur, drop: 0, footL: [-0.1, -0.05, 0.06], footR: [0.12, -0.02, -0.04] };
    return cur;
  }
  /** the centre of a fighter's head, near enough for framing (the overlay and the camera use this; the rig is exact) */
  head(id: string, t: number): V3 {
    const f = this.fighter(id), { pos } = this.place(id, t), p = this.pose(id, t), k = this.size(id), F = this.forward(id, t);
    const up = f.dims.head[1] + 0.1 * k - p.drop * k * 0.92 - Math.abs(p.lean) * 0.12 * k;
    return add(add(pos, [0, up, 0]), mul(F, Math.sin(p.lean) * 0.55 * k + 0.05 * k));
  }
  chest(id: string, t: number): V3 { const h = this.head(id, t), k = this.size(id); return add(h, [0, -0.45 * k, 0]); }
  /** how strongly a fighter's aura burns (0..1) */
  aura(id: string, t: number) {
    const f = this.fighter(id), white = f.side === "w";
    let a = 0.05 + 0.04 * Math.sin(t * 2.3 + (white ? 0 : 2));
    for (const p of this.tl.plies) if (this.fighterOf(p.color).id === id) a = Math.max(a, 0.45 * ramp(t, p.t0 - 0.35, p.t0) * (1 - ramp(t, p.t1, p.t1 + 0.6)));
    if (this.power && this.power.who === id) a = Math.max(a, 0.85 * ramp(t, this.power.t + 0.05, this.power.t + 0.9) * (t < this.d1 ? 1 : 0.35));
    if (this.mate && this.fighterOf(this.mate.color).id !== id && t > this.landing(this.mate)) a *= 0.15;
    return clamp(a);
  }
  /** her eyes light up when her power comes */
  eyes(id: string, t: number) { return this.power?.who === id ? ramp(t, this.power.t + 0.1, this.power.t + 0.5) * (t < this.d1 + 0.2 ? 1 : 0) : 0; }

  // ---- pieces
  piece(id: string, t: number): PiecePose {
    const info = this.tl.pieces.find((p) => p.id === id)!, S = this.S(t);
    let [f, r] = info.home as [number, number];
    let y = 0, tilt = 0, tiltDir = 0, ry = 0, squash = 0, glow = 0;
    for (const m of this.byPiece.get(id) ?? []) {
      const [ff, fr] = fileRank(m.from), [tf, tr] = fileRank(m.to);
      if (t < m.t0) { [f, r] = [ff, fr]; break; }
      if (t >= m.t1) { [f, r] = [tf, tr]; continue; }
      const u = (t - m.t0) / (m.t1 - m.t0), dist = Math.hypot(tf - ff, tr - fr), lift = m.mate ? LIFT * 2.4 : LIFT;
      const arc = m.type === "n" ? 1.3 : 0.35 + 0.12 * dist;
      const k = smooth((u - 0.22) / 0.56);
      f = lerp(ff, tf, k); r = lerp(fr, tr, k);
      if (u < 0.22) y = lift * (1 - (1 - u / 0.22) ** 3);
      else if (u < 0.78) y = lift + arc * Math.sin(Math.PI * k);
      else if (u < 0.88) y = lift * (1 - ((u - 0.78) / 0.1) ** 2);
      else { y = 0; squash = Math.sin((Math.PI * (u - 0.88)) / 0.12) * 0.13; }
      tilt = u > 0.22 && u < 0.86 ? 0.32 * Math.sin(Math.PI * k) : 0;
      tiltDir = Math.atan2(tf - ff, -(tr - fr)); // the way it flies, in board space
      ry = (m.type === "n" ? 0 : 0.5) * Math.sin(Math.PI * k);
      glow = ramp(u, 0, 0.18) * (1 - ramp(u, 0.86, 1));
      break;
    }
    // a captured piece is there until the capturing piece lands on it
    const cap = this.capturedAt.get(id);
    const vis = !cap || t < this.landing(cap);
    // after its own landing a moving piece keeps a little glow
    const last = (this.byPiece.get(id) ?? []).filter((m) => t >= m.t1).at(-1);
    if (last) glow = Math.max(glow, 0.5 * (1 - ramp(t, last.t1, last.t1 + 0.8)));
    return { x: (f - 3.5) * S, y: y * S, z: (3.5 - r) * S, ry, tilt, tiltDir, s: S, squash, vis, glow, color: info.color, type: info.type };
  }
  /** the piece that's in the air now (for the camera and the fighters' eyes) */
  moving(t: number, before = 0.3, after = 0.3) { return this.tl.plies.find((p) => t > p.t0 - before && t < p.t1 + after); }

  // ---- camera
  shot(t: number) { let s = this.shots[0]; for (const q of this.shots) if (q.t <= t + 1e-6) s = q; return s; }
  nextCut(s: Shot) { return this.shots.find((q) => q.t > s.t + 1e-6)?.t ?? this.tl.duration; }

  camera(t: number): Cam {
    let s = this.shot(t);
    if (s.type === "card") s = this.shots[this.shots.indexOf(s) - 1] ?? s;
    const u = Math.max(0, t - s.t), D = Math.max(0.5, this.nextCut(s) - s.t), k = smooth(u / D);
    let c = this.frame(s, t, u, k);
    // a small punch-in on every cut, and the shake from every hit
    const punch = 1 + 0.06 * Math.exp(-u * 9);
    const sh = this.shake(t);
    c = { ...c, pos: add(c.pos, sh.off), target: add(c.target, sh.off), fov: c.fov * punch, roll: c.roll + sh.roll };
    return c;
  }

  private frame(s: Shot, t: number, u: number, k: number): Cam {
    const sideSign = s.side ?? 1;
    switch (s.type) {
      case "face": {
        const id = s.who!, H = this.head(id, t), F = this.forward(id, t), R = this.right(id, t), sz = this.size(id);
        const d = (s.close ? 1.0 : 1.6) * sz * (1 - 0.13 * k), off = sideSign * (0.42 + 0.08 * k);
        const pos = add(add(add(H, mul(F, d)), mul(R, d * off)), [0, (s.low ? -0.32 : 0.04) * sz, 0]);
        return { pos, target: add(H, [0, (s.close ? -0.06 : -0.2) * sz, 0]), fov: 30, roll: s.low ? -0.04 * sideSign : 0, lens: 0.007 };
      }
      case "hero": {
        const id = s.who!, { pos: root } = this.place(id, t), F = this.forward(id, t), R = this.right(id, t), sz = this.size(id);
        const dom = this.inDomain(t) && this.fighter(id).side === "w";
        if (!dom) {
          // in the park the board is right in front of them, so the camera stands off to one side, low, looking up at the whole of them
          const H = this.head(id, t);
          const pos = add(add(add(root, mul(F, (0.75 + 0.1 * k) * sz)), mul(R, sideSign * (1.75 - 0.2 * k) * sz)), [0, 0.42 * sz, 0]);
          return { pos, target: add(H, [0, -0.22 * sz, 0]), fov: 46, roll: 0.04 * sideSign, lens: 0.004 };
        }
        const d = 3.3 * sz * (1 - 0.06 * k), side = sideSign * (1.0 - 0.3 * k);
        const pos = add(add(add(root, mul(F, d)), mul(R, side)), [0, -1.3, 0]);
        return { pos, target: add(root, [0, 0.98 * sz, 0]), fov: 40, roll: 0.03 * sideSign, lens: 0.006 };
      }
      case "over": {
        const id = s.who!, opp = this.opponent(id).id, H = this.head(id, t), F = this.forward(id, t), R = this.right(id, t), sz = this.size(id);
        const pos = add(add(add(H, mul(F, -1.25 * sz)), mul(R, 0.15 * sz)), [0, 0.1 * sz, 0]);
        const target = add(this.head(opp, t), [0, -0.38, 0]);
        return { pos: mix(pos, add(pos, mul(F, 0.35)), k), target, fov: 24, roll: 0.02, lens: 0.012 };
      }
      case "board": case "clash": case "piece": {
        const S = this.S(t), sqs = s.type === "piece" ? [s.square!] : s.focus ?? ["e4"];
        const pts = sqs.map((q) => this.square(q, t));
        const c: V3 = mul(pts.reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / pts.length);
        let span = 0; for (const a of pts) for (const b of pts) span = Math.max(span, Math.hypot(a[0] - b[0], a[2] - b[2]));
        const mv = this.tl.plies.find((p) => p.beat === s.beat && t < p.t1 + 0.6) ?? this.tl.plies.filter((p) => p.beat === s.beat).at(-1);
        const from = s.from ?? (mv ? mv.color : "w");
        if (s.type === "clash") {
          const target: V3 = [c[0], 0.75 * S, c[2]];
          // side on and low, from the queen's side (the king's-side pawns would stand in the way), far enough back that both pawns fit a tall frame
          const fovH = 2 * Math.atan(Math.tan((40 * Math.PI) / 360) * (9 / 16));
          const d = ((span * 1.7 + 0.5 * S) / (2 * Math.tan(fovH / 2))) * (1 - 0.1 * k);
          target[1] = 0.6 * S;
          return { pos: add(target, [-d, 0.5 * S, d * 0.08 * sideSign]), target, fov: 40, roll: -0.05, lens: 0.006 };
        }
        if (s.type === "piece") {
          const p = this.pieceAt(s.square!, t), target: V3 = p ? [p.x, 0.75 * S + p.y, p.z] : add(c, [0, 0.75 * S, 0]);
          const az = (from === "w" ? 0 : Math.PI) + sideSign * 0.7, d = 2.9 * S * (1 - 0.12 * k);
          return { pos: add(target, [Math.sin(az) * d, 0.12 * S, Math.cos(az) * d]), target, fov: 36, roll: -0.04 * sideSign, lens: 0.008 };
        }
        const mp = mv ? this.piece(mv.piece, t) : null;
        let target: V3 = add(c, [0, 0.55 * S, 0]);
        if (mp) target = mix(target, [mp.x, 0.55 * S + mp.y * 0.6, mp.z], 0.35);
        const fovH = 2 * Math.atan(Math.tan((34 * Math.PI) / 360) * (9 / 16));
        const d = ((span + 2.4 * S) / (2 * Math.tan(fovH / 2))) * 0.82 * (1 - 0.08 * k);
        const az = (from === "w" ? 0 : Math.PI) + sideSign * 0.42, el = 0.74;
        return { pos: add(target, [Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d]), target, fov: 34, roll: 0, lens: 0.004 };
      }
      case "reveal": {
        const pos = mix([7, 4, 26], [15, 19, 33], smooth(u / 3.2)), target = mix([0, 4.5, -4], [0, 1, -2], smooth(u / 3.2));
        return { pos, target, fov: 44, roll: 0.05 * (1 - k), lens: 0.002 };
      }
      case "drop": {
        // low on the board, on the line from him through the mating square: he's small in the distance, the knight comes down out of the sky between us and him
        const id = s.who!, S = this.S(t), { pos: root } = this.place(id, t);
        const sq = this.square(s.square ?? "d6", t), mv = this.mate ?? this.tl.plies.at(-1)!, mp = this.piece(mv.piece, t), land = this.landing(mv);
        const dx = sq[0] - root[0], dz = sq[2] - root[2], L = Math.hypot(dx, dz) || 1, dir: V3 = [dx / L, 0, dz / L];
        const pos = add(add(sq, mul(dir, (2.0 - 0.15 * k) * S)), [0, 0.26 * S, 0]);
        // tilt up a little as the knight comes down, never so far that we lose him
        const w = ramp(t, mv.t0 + 0.3, mv.t0 + 0.6) * (1 - ramp(t, land - 0.12, land + 0.08));
        const target = add(sq, [(mp.x - sq[0]) * 0.2 * w, (0.42 + 0.3 * w * Math.min(mp.y / S, 2.2)) * S, (mp.z - sq[2]) * 0.2 * w]);
        return { pos, target, fov: 46, roll: 0.06, lens: 0.002 };
      }
      case "top": {
        const S = this.S(t), c: V3 = [0.5 * S, 0, -2.6 * S], h = 6.2 * S * (1 - 0.05 * k);
        return { pos: add(c, [0.15 * S, h, 0.42 * h]), target: c, fov: 40, roll: 0, lens: 0 };
      }
      case "pin": {
        // straight down the e-file from behind and above the queen: the beam runs up the tall frame to the pawn and the king behind it
        const S = this.S(t), q = this.square("e2", t), e6 = this.square("e6", t);
        const pos = add(q, [0.25 * S, 3.1 * S, 2.9 * S]), target = add(e6, [0, 0.2 * S, -0.4 * S]);
        return { pos: mix(pos, add(pos, [0, -0.3 * S, -0.9 * S]), k), target, fov: 38, roll: -0.02, lens: 0.002 };
      }
      case "versus": default: {
        const id = s.who ?? this.fighterOf("b").id, opp = this.opponent(id).id, { pos: root } = this.place(id, t), F = this.forward(id, t), R = this.right(id, t);
        const pos = add(add(add(root, mul(F, -1.9)), mul(R, -0.9)), [0, 1.15, 0]);
        return { pos: mix(pos, add(pos, mul(F, -0.4)), k), target: mix(this.head(opp, t), add(this.head(opp, t), [0, -0.3, 0]), 0.5), fov: 21, roll: 0.02, lens: 0.008 };
      }
    }
  }

  pieceAt(square: string, t: number) {
    const [x, , z] = this.square(square, t);
    for (const p of this.tl.pieces) { const q = this.piece(p.id, t); if (q.vis && Math.hypot(q.x - x, q.z - z) < 0.3 * q.s) return q; }
    return null;
  }

  /** shake from every hit: a decaying wobble */
  shake(t: number) {
    const off: V3 = [0, 0, 0];
    let roll = 0;
    for (const h of this.impacts) {
      const u = t - h.t;
      if (u < 0 || u > 0.9) continue;
      const a = h.amp * 0.07 * Math.exp(-u * 7) * (this.inDomain(t) ? 2.5 : 1);
      off[0] += a * Math.sin(u * 71 + h.t * 13); off[1] += a * Math.sin(u * 53 + h.t * 7) * 0.8; off[2] += a * Math.sin(u * 61 + h.t * 3);
      roll += a * 0.4 * Math.sin(u * 47);
    }
    return { off, roll };
  }

  // ---- the look of the moment, for the post-processing and the overlay
  /** a white flash: the domain opening and closing, and the mate */
  flash(t: number) {
    let a = 0;
    if (Number.isFinite(this.d0)) a = Math.max(a, ramp(t, this.d0 - 0.02, this.d0 + 0.14) * (1 - ramp(t, this.d0 + 0.16, this.d0 + 0.7)));
    if (Number.isFinite(this.d1)) a = Math.max(a, ramp(t, this.d1 - 0.02, this.d1 + 0.1) * (1 - ramp(t, this.d1 + 0.12, this.d1 + 0.55)));
    return a;
  }
  /** an anime impact frame: two or three frames of inverted, high-contrast black and white on the biggest hits */
  impactFrame(t: number) {
    for (const h of this.impacts) if (h.big && t >= h.t - 0.005 && t < h.t + 0.1) return t < h.t + 0.05 ? 1 : 2;
    return 0;
  }
  chroma(t: number) {
    let a = 0.0015;
    for (const h of this.impacts) { const u = t - h.t; if (u >= 0 && u < 0.6) a = Math.max(a, h.amp * 0.012 * Math.exp(-u * 6)); }
    a = Math.max(a, 0.012 * this.flash(t));
    return a;
  }
  /** speed lines: power, the drop, the big hits */
  speed(t: number) {
    let a = 0;
    if (this.power) a = Math.max(a, ramp(t, this.power.t, this.power.t + 0.2) * (1 - ramp(t, this.power.t + 1.4, this.power.t + 1.9)));
    for (const h of this.impacts) if (h.amp >= 0.7) { const u = t - h.t; if (u > -0.25 && u < 0.7) a = Math.max(a, ramp(u, -0.25, 0) * (1 - ramp(u, 0.25, 0.7))); }
    const s = this.shot(t);
    if (s.type === "drop") a = Math.max(a, 0.55);
    return a;
  }
  /** the world's colour grade: 0 park at night, 1 the domain */
  grade(t: number) { return this.inDomain(t) ? 1 : 0; }

  /** shards: every capture bursts the captured piece */
  shards() { return this.tl.plies.filter((p) => p.captured).map((p) => ({ t: this.landing(p), piece: p.captured!, at: p.to, color: p.captured![0] as "w" | "b", seed: p.ply })); }
  rand(n: number) { return hash(n); }
}
