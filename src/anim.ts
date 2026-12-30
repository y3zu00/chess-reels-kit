// Everything that moves, as pure functions of time (no state, so any frame can be rendered on its own).
import type { Move, Sq, Timeline, Tone } from "./types";

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (x: number) => { const k = clamp(x); return k * k * k * (k * (k * 6 - 15) + 10); };
export const ramp = (t: number, t0: number, t1: number) => smooth((t - t0) / (t1 - t0));
export const sq = (s: string): Sq => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
export const world = (s: string | Sq): [number, number] => { const [f, r] = typeof s === "string" ? sq(s) : s; return [f - 3.5, 3.5 - r]; };

export const FOV = 22; // a longer lens: the near squares don't dwarf the far ones
const LONG = Math.tan((30 * Math.PI) / 360) / Math.tan((FOV * Math.PI) / 360); // the shots' distances are written for a 30 degree lens
/** the hook's move-in: the camera starts this much further out (and HOOK_TURN degrees round), settling over HOOK_IN seconds */
const HOOK_PUSH = 0.12, HOOK_TURN = 5, HOOK_IN = 1.2;
/** the plain look opens with a swoop instead: from further out, lower and round to the side, down onto the board */
const SWOOP = { push: 0.48, turn: -26, drop: 24, time: 1.05 };
/** when smooth() reaches x */
const unsmooth = (x: number) => { let [lo, hi] = [0, 1]; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (smooth(m) < x) lo = m; else hi = m; } return (lo + hi) / 2; };
/** the corner of a knight's L: the long leg first */
const corner = (a: [number, number], b: [number, number]): [number, number] => (Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]]);
export const ASPECT = 9 / 16;
export const SCREEN_LIFT = -0.018; // the board fills the middle: the coach speaks above it, the apps' buttons sit over the table below it

/** the camera for a shot: it looks at a point on the board from az/el degrees, d away (in 30-degree-lens units) */
export const orbit = (target: [number, number, number], az: number, el: number, d: number): [number, number, number] => {
  const [a, e, D] = [(az * Math.PI) / 180, (el * Math.PI) / 180, d * LONG];
  return [target[0] + D * Math.sin(a) * Math.cos(e), target[1] + D * Math.sin(e), target[2] + D * Math.cos(a) * Math.cos(e)];
};
/** how far down the 1920-high frame a point lands */
export const screenY = (p: [number, number, number], pos: [number, number, number], target: [number, number, number]) => {
  const f = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]], fl = Math.hypot(...f);
  f.forEach((v, i) => (f[i] = v / fl));
  const r = [-f[2], 0, f[0]], rl = Math.hypot(...r); r.forEach((v, i) => (r[i] = v / rl));
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const q = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]], dot = (a: number[]) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2];
  return ((1 - dot(u) / (dot(f) * Math.tan((FOV * Math.PI) / 360))) / 2) * 1920 - 1920 * SCREEN_LIFT;
};
export const EDGE = 4.68; // the board's edge as the camera frames it, from its centre (the printed top; the rim's angled face runs on to 4.75)
const LOW_Y = 1540; // nothing that matters goes under the apps' buttons at the bottom
/** where the board's far edge sits: just under the coach's bubble */
const FAR_Y = 580;
/** ...and in the plain look, whose captions are one row: higher, so the board is bigger on screen */
const PLAIN_FAR_Y = 470;

type CamShot = { t: number; x: number; y: number; z: number; az: number; el: number; d: number; ease: number; push: number; wide?: boolean };
type Pose = { x: number; y: number; z: number; rx: number; rz: number; ry: number; s: number };
type Seg = { t0: number; t1: number; at: (k: number, t: number) => Pose };
const rest = (x: number, z: number, s = 1): Pose => ({ x, y: 0, z, rx: 0, ry: 0, rz: 0, s });

export class Anim {
  private segs: Record<string, Seg[]> = {};
  mate?: Move;
  get plain() { return this.tl.look === "plain"; }

  constructor(readonly tl: Timeline) {
    for (const p of tl.pieces) {
      const start = tl.startState[p.id];
      const [x, z] = world(start ?? p.home);
      this.segs[p.id] = [{ t0: -1, t1: -1, at: () => rest(x, z, start ? 1 : 0) }];
    }
    type Ev = { t: number; run: () => void };
    const evs: Ev[] = [];
    for (const m of tl.moves) evs.push({ t: m.t0, run: () => this.addMove(m) });
    for (const r of tl.rewinds) {
      const n = r.undo.length, step = n > 1 ? (r.t1 - r.t0 - 0.34) / (n - 1) : 0;
      r.undo.forEach((u, k) => {
        const t0 = r.t0 + k * step;
        evs.push({ t: t0, run: () => {
          this.glide(u.piece, u.to, t0, t0 + 0.34, u.hop ? 0.7 : 0.28);
          if (u.captured) this.revive(u.captured, t0 + 0.1, t0 + 0.4);
        } });
      });
    }
    evs.sort((a, b) => a.t - b.t).forEach((e) => e.run());
    this.mate = tl.moves.find((m) => m.mate);
    if (this.mate?.king) this.topple(this.mate);
  }

  pose(id: string, t: number): Pose {
    const s = this.segs[id];
    let i = s.length - 1;
    while (i > 0 && s[i].t0 > t) i--;
    const g = s[i];
    return g.at(g.t1 > g.t0 ? clamp((t - g.t0) / (g.t1 - g.t0)) : 1, t);
  }

  private glide(id: string, to: string, t0: number, t1: number, h: number) {
    const a = this.pose(id, t0), [bx, bz] = world(to);
    this.segs[id].push({ t0, t1, at: (k) => {
      const e = smooth(k);
      return { ...rest(lerp(a.x, bx, e), lerp(a.z, bz, e)), y: Math.sin(Math.PI * e) * h + a.y * (1 - e) };
    } });
  }

  private addMove(m: Move) {
    const a = this.pose(m.piece, m.t0), [bx, bz] = world(m.to);
    const dx = bx - a.x, dz = bz - a.z, dist = Math.hypot(dx, dz);
    const h = m.type === "n" ? 1.15 : m.captured ? 0.42 + dist * 0.03 : 0.16 + dist * 0.03;
    const [ux, uz] = [dx / dist, dz / dist];
    if (this.plain && m.type === "n") { // the plain look's knight walks its L, two squares then one, over whatever is in the way
      const [cx, cz] = corner([a.x, a.z], [bx, bz]);
      const along = (e: number) => { const s = e * 3; return s < 2 ? [lerp(a.x, cx, s / 2), lerp(a.z, cz, s / 2)] : [lerp(cx, bx, s - 2), lerp(cz, bz, s - 2)]; };
      this.segs[m.piece].push({ t0: m.t0, t1: m.t1, at: (k) => {
        const e = smooth(k), ps = [-0.05, 0, 0.05].map((q) => along(clamp(e + q * Math.min(1, e * 20, (1 - e) * 20)))); // a rounded corner
        return { ...rest((ps[0][0] + ps[1][0] + ps[2][0]) / 3, (ps[0][1] + ps[1][1] + ps[2][1]) / 3), y: Math.pow(Math.sin(Math.PI * e), 0.7) * 1.15 };
      } });
    } else this.segs[m.piece].push({ t0: m.t0, t1: m.t1, at: (k) => {
      const e = smooth(k);
      // leans into the move, lands upright
      const lean = Math.sin(Math.PI * 2 * clamp(k * 1.0)) * 0.085;
      return { ...rest(a.x + dx * e, a.z + dz * e), y: Math.sin(Math.PI * Math.pow(e, 0.92)) * h, rx: uz * lean, rz: -ux * lean };
    } });
    if (m.rook) this.glide(m.rook.piece, m.rook.to, m.t0 + 0.12, m.t1 + 0.1, 0.9);
    if (m.captured) {
      const c = this.pose(m.captured, m.t1), hit = m.t1 - (m.t1 - m.t0) * 0.16;
      const spin = (m.ply % 2 ? 1 : -1) * 1.4;
      this.segs[m.captured].push({ t0: hit, t1: hit + 0.54, at: (k) => {
        const s = k * 0.54;
        return { x: c.x + ux * 2.6 * s, z: c.z + uz * 2.6 * s, y: Math.max(0, 3.4 * s - 5.6 * s * s), rx: uz * 4.6 * s, rz: -ux * 4.6 * s, ry: spin * s, s: 1 - smooth((k - 0.35) / 0.65) };
      } });
    }
  }

  private revive(id: string, t0: number, t1: number) {
    const p = this.tl.pieces.find((q) => q.id === id)!;
    // it comes back on the square it was captured on: the next undo of its own move carries it home
    const last = this.captureSquare(id, t0) ?? p.home;
    const [x, z] = world(last);
    this.segs[id].push({ t0, t1, at: (k) => ({ ...rest(x, z, smooth(k)), y: (1 - smooth(k)) * 0.4 }) });
  }

  private captureSquare(id: string, t: number): Sq | null {
    const r = this.tl.rewinds.find((q) => t >= q.t0 - 0.2 && t <= q.t1 + 0.2);
    if (!r) return null;
    const k = r.undo.findIndex((u) => u.captured === id);
    if (k < 0) return null;
    // where the capturing piece stood before this undo
    const capturer = r.undo[k].piece;
    const earlier = r.undo.slice(0, k).reverse().find((u) => u.piece === capturer);
    if (earlier) return sq(earlier.to);
    const m = [...this.tl.moves].reverse().find((q) => q.piece === capturer && q.t1 <= r.t0 + 0.01);
    return m ? sq(m.to) : this.tl.startState[capturer];
  }

  private topple(m: Move) {
    const id = this.tl.pieces.find((p) => p.type === "k" && p.color !== m.color)!.id;
    const t0 = this.toppleAt, a = this.pose(id, t0);
    const R = 0.36, L = 2.15, REST = Math.PI / 2 + 0.1; // it comes to rest on its base's edge and its crown
    // fall towards the side with the most room, so it never lands inside another piece
    const others = this.tl.pieces.filter((p) => p.id !== id).map((p) => this.pose(p.id, t0)).filter((q) => q.s > 0.5);
    const room = (ux: number, uz: number) => Math.min(9, ...others.map((q) => {
      const dx = q.x - a.x, dz = q.z - a.z, along = clamp(dx * ux + dz * uz, 0, L);
      return Math.hypot(dx - ux * along, dz - uz * along);
    }));
    // the best way down: clear of other pieces, on the board, and not straight away from the camera (lying that way, it looks like it's standing)
    const near = this.tl.side === "b" ? -1 : 1, D = Math.SQRT1_2;
    const ways = ([[0, -1], [1, 0], [-1, 0], [0, 1], [D, D], [D, -D], [-D, D], [-D, -D]] as [number, number][]).filter((c) => room(...c) > 0.62);
    const score = ([x, z]: [number, number]) => {
      const onBoard = Math.max(Math.abs(a.x + x * L), Math.abs(a.z + z * L)) < 3.9;
      return Math.min(room(x, z), 1.4) + (onBoard ? 1 : 0) - (z * near < -0.9 ? 0.6 : 0) + (x && z ? 0.15 : 0);
    };
    const [ux, uz] = ways.length ? ways.reduce((m, c) => (score(c) > score(m) + 1e-6 ? c : m)) : [0, -1];
    this.toppleRoom = room(ux, uz);
    this.segs[id].push({ t0, t1: t0 + 1.0, at: (u) => {
      const hit = 0.62;
      const ang = u < hit ? REST * Math.pow(u / hit, 2.6) : REST - 0.09 * Math.abs(Math.sin(((u - hit) / (1 - hit)) * Math.PI * 2)) * Math.pow(1 - (u - hit) / (1 - hit), 1.5);
      const off = R - R * Math.cos(ang);
      return { ...rest(a.x + ux * off, a.z + uz * off), y: R * Math.sin(ang), rx: uz * ang, rz: -ux * ang };
    } });
  }
  toppleRoom = 9;

  /** the finish (boom, stamp, confetti) waits for the word "checkmate" when the narrator says it */
  get mateFx() {
    const m = this.mate!, w = this.tl.beats[m.beat].words.find((q) => /^checkmate/.test(q.key));
    return Math.max(m.t1, w ? w.t0 : 0);
  }

  /** the king falls as the last beat starts, once the escape squares have been explained */
  get toppleAt() { return this.tl.toppleAt ?? this.tl.beats[this.tl.beats.length - 1].t0 - 0.1; }

  // ---- colour states (0..1)
  moveAt(t: number): Move | undefined {
    let cur: Move | undefined;
    for (const m of this.tl.moves) if (m.t0 <= t) cur = m;
    if (cur && this.tl.rewinds.some((r) => r.t0 <= t && r.t0 > cur!.t0)) return undefined;
    return cur;
  }

  private until(t0: number) {
    let end = Infinity;
    for (const m of this.tl.moves) if (m.t0 > t0 + 1e-3) end = Math.min(end, m.t0);
    for (const r of this.tl.rewinds) if (r.t0 > t0) end = Math.min(end, r.t0);
    return end;
  }

  pieceTint(id: string, t: number): { tone: Tone; k: number } {
    let best: { tone: Tone; k: number } = { tone: "white", k: 0 };
    const put = (tone: Tone, k: number) => { if (k > best.k + 1e-4 || (tone === "danger" && k > 0.02)) best = { tone, k }; };
    for (const m of this.tl.moves) {
      if (m.captured === id) put("danger", ramp(t, m.t0 + 0.05, m.t1 - 0.12) * (t < m.t1 + 0.8 ? 1 : 0));
      if (m.check && m.king && this.kingId(m) === id) put("danger", ramp(t, m.t1 - 0.05, m.t1 + 0.18) * (m.mate ? 1 : 1 - ramp(t, this.until(m.t0) + 0.2, this.until(m.t0) + 0.6)) * 0.92);
    }
    return best;
  }

  kingId(m: Move) { return this.tl.pieces.find((p) => p.type === "k" && p.color !== m.color)!.id; }

  squareTint(t: number): Map<string, { tone: Tone; k: number }> {
    const out = new Map<string, { tone: Tone; k: number }>();
    const put = (s: string, tone: Tone, k: number) => { const c = out.get(s); if (k > 0.004 && (!c || k > c.k || tone === "danger")) out.set(s, { tone, k }); };
    for (const m of this.tl.moves) {
      const end = this.until(m.t0), off = this.plain && end === Infinity ? 1 : 1 - ramp(t, end - 0.05, end + 0.25);
      if (this.plain) { // every square on the way lights up as the piece crosses it, and stays lit until the next move
        this.path(m).forEach((s, i, all) => put(s, i % 2 ? "trail" : "last", (i ? (() => {
          const at = lerp(m.t0, m.t1, unsmooth((i - 0.5) / (all.length - 1)));
          return ramp(t, at - 0.03, at + 0.07);
        })() : ramp(t, m.t0 - 0.12, m.t0)) * off * 0.9));
      } else {
      put(m.from, "last", ramp(t, m.t0 - 0.08, m.t0 + 0.12) * off * 0.62);
      put(m.to, "last", ramp(t, m.t0 + 0.05, m.t0 + 0.28) * off * 0.78);
      }
      if (m.check && m.king) put(m.king, "danger", ramp(t, m.t1 - 0.02, m.t1 + 0.15) * (m.mate ? 1 : off));
    }
    for (const m of this.tl.marks) m.squares.forEach((s, i) => put(s, "danger", ramp(t, m.t0 + i * 0.13, m.t0 + i * 0.13 + 0.22) * (1 - ramp(t, m.t1 - 0.4, m.t1)) * 0.96));
    for (const a of this.tl.arrows) {
      if (a.tone !== "danger") continue;
      // an arrow's target shows the arrow's colour, over whatever the last move left there
      const k = ramp(t, a.t0 + 0.3, a.t0 + 0.5) * (1 - ramp(t, a.t1 - 0.25, a.t1));
      if (k > 0.004) { const c = out.get(a.to); out.set(a.to, k < 0.5 && c ? { tone: c.tone, k: c.k * (1 - 2 * k) } : { tone: a.tone, k: c ? (k - 0.5) * 1.7 : k * 0.8 }); }
    }
    return out;
  }

  /** the squares a move crosses, from its first to its last (a knight's L) */
  private path(m: Move): string[] {
    const a = sq(m.from), b = sq(m.to), stops = m.type === "n" ? [a, corner(a, b), b] : [a, b], out = [m.from];
    for (let i = 1; i < stops.length; i++) {
      const [p, q] = [stops[i - 1], stops[i]], n = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
      for (let k = 1; k <= n; k++) out.push(String.fromCharCode(97 + p[0] + Math.round(((q[0] - p[0]) * k) / n)) + (p[1] + Math.round(((q[1] - p[1]) * k) / n) + 1));
    }
    return out;
  }

  /** how much the colour drains (0..1): the moment the queen looks lost */
  grey(t: number) { return Math.max(0, ...this.tl.greys.map((g) => ramp(t, g.t0, g.t0 + 0.35) * (1 - ramp(t, g.t1 - 0.1, g.t1 + 0.4)) * 0.85)); }

  /** the "??" and "!!" badges, each until its piece moves on */
  badges(t: number) {
    return this.tl.moves.filter((m) => m.badge).map((m) => ({ kind: m.badge!, piece: m.piece, t0: m.t1 - 0.04, end: this.until(m.t0) }))
      .filter((b) => t >= b.t0 && t < b.end + 0.25);
  }

  // ---- camera
  camera(t: number) {
    const shots = this.autoShots();
    // each shot also pushes in slowly while it holds
    const held = (q: (typeof shots)[0]) => ({ ...q, d: q.d * (1 - q.push * smooth((t - q.t) / 4.2)) });
    let v = held(shots[0]);
    let cur = { ...v };
    for (let i = 1; i < shots.length; i++) {
      v = held(shots[i]);
      const start = v.t - 0.12;
      if (t <= start) break;
      const k = smooth((t - start) / v.ease);
      cur = { ...v, x: lerp(cur.x, v.x, k), z: lerp(cur.z, v.z, k), y: lerp(cur.y, v.y, k), az: lerp(cur.az, v.az, k), el: lerp(cur.el, v.el, k), d: lerp(cur.d, v.d, k) };
    }
    // the hook: the camera is already moving on the first frame, pushing in and turning a little as it settles, so the
    // opening never sits still (a quarter of the viewers decide in the first two seconds)
    const swoop = this.plain ? 1 - smooth((t + 0.15) / (SWOOP.time + 0.15)) : 0; // +0.15: already moving on the first frame
    const hook = this.plain ? 0 : Math.pow(Math.max(0, 1 - t / HOOK_IN), 3), sway = this.plain ? 1.8 : 0.7; // the plain look's camera never rests
    const az = ((cur.az + HOOK_TURN * hook + SWOOP.turn * swoop + sway * Math.sin(t * 0.42) + (this.tl.side === "b" ? 180 : 0)) * Math.PI) / 180;
    const el = ((cur.el - SWOOP.drop * swoop + 0.5 * Math.sin(t * 0.31 + 1)) * Math.PI) / 180;
    let d = cur.d * LONG * (1 + HOOK_PUSH * hook + SWOOP.push * swoop) * (1 - 0.012 * Math.sin(t * 0.37));
    let sx = 0, sy = 0;
    // the big moments: a quick push in and a small shake as the piece lands (the mate has its own, below)
    for (const p of this.punches) {
      const u = t - p;
      if (u < 0 || u > 0.9) continue;
      const a = 0.035 * Math.exp(-u * 9);
      d *= 1 - 0.05 * (1 - Math.exp(-u * 45)) * Math.exp(-u * 5.5);
      sx += a * Math.sin(u * 67); sy += a * Math.cos(u * 59);
    }
    if (this.mate && t > this.mateFx) {
      const u = t - this.mateFx, a = 0.07 * Math.exp(-u * 7);
      sx = a * Math.sin(u * 61); sy = a * Math.cos(u * 53);
      d *= 1 - 0.03 * Math.exp(-u * 5) * Math.sin(Math.min(u * 9, Math.PI));
    }
    const target: [number, number, number] = [cur.x * (1 - swoop) + sx, cur.y + sy, cur.z * (1 - swoop)];
    const pos: [number, number, number] = [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)]; // = orbit()
    return { pos, target };
  }

  private _punches?: number[];
  /** when the camera punches: a "!!" or "??" move landing, or one the script marks "punch" (never the mate) */
  get punches() { return (this._punches ??= this.tl.moves.filter((m) => !m.mate && (m.punch ?? (m.badge === "!!" || m.badge === "??"))).map((m) => m.t1 - 0.02)); }

  private cached?: CamShot[];
  /** when each wide shot of the desk starts, and when the next shot takes over */
  wideShots() { const all = this.autoShots(); return all.flatMap((s, i) => (s.wide ? [{ t: s.t, end: all[i + 1]?.t ?? this.tl.duration }] : [])); }
  /** One shot per beat: close on the squares the beat is about (the pieces read big on a phone), the whole board when it's about the whole board.
   *  The board's far edge sits just under the captions, like a page under its heading; the near side may run off the bottom. */
  private autoShots(): CamShot[] {
    if (this.cached) return this.cached;
    const near = this.tl.side === "b" ? -1 : 1, flip = near < 0 ? 180 : 0; // which way is towards the camera
    const azs = this.plain ? [-9, 11, -13, 8, -11, 13, -8, 12] : [-5, 4.5, -4, 5, -4.5, 4, -5, 4.5]; // the plain look swings from side to side with the moves
    const across = (d: number) => 0.3014 * d; // squares visible across the frame at a distance d
    const solve = (f: (z: number) => number, want: number) => { // the target depth that puts a point at a height on screen
      let [lo, hi] = [-6, 6];
      const up = f(hi) > f(lo);
      for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if ((f(m) < want) === up) lo = m; else hi = m; }
      return (lo + hi) / 2;
    };
    const frame = (cx: number, zs: number[], d: number, az: number, el: number) => {
      const lim = Math.max(0, EDGE - across(d) / 2 + (d < 28 ? 0.3 : 0)); // never much table beside the board
      const x = clamp(cx, -lim, lim), y = (pt: number, z: number) => { const tg: [number, number, number] = [x, 0.2, z]; const Y = (px: number) => screenY([px, 0, pt], orbit(tg, az + flip, el, d), tg);
        // turned further, the board's far edge slopes: what counts is the higher of the two ends you can see
        return this.plain && pt === -near * EDGE ? Math.min(...[-1, 1].map((s) => Y(clamp(x + (s * across(d)) / 2, -EDGE, EDGE)))) : Y(x); };
      const deep = zs.some((q) => -near * q > 2.4); // action on the far two ranks: room for the pieces' heads under the captions
      let z = solve((z) => y(-near * EDGE, z), (this.tl.look === "plain" ? PLAIN_FAR_Y + (deep ? 60 : 0) : FAR_Y + (deep ? 130 : 0)));
      const front = near > 0 ? Math.max(...zs) + 0.8 : Math.min(...zs) - 0.8;
      if (zs.length > 0 && y(front, z) > LOW_Y) z = solve((z) => y(front, z), LOW_Y);
      return { x, z };
    };
    const open = { x: 0, y: 0.2, z: 0, az: 0, el: 60, d: 31, ease: 1, push: 0, wide: false };
    let prev = open;
    return (this.cached = this.tl.shots.map((s, i) => {
      if (s.wide) { // the wide shot (a script's "cam": { "wide": true }): low, looking down across the desk
        const shot = { t: s.t, x: 0, y: 0.3, z: 0, az: s.az ?? (i === 0 ? -20 : 18), el: s.el ?? 28, d: s.d ?? 42, ease: s.ease ?? 1.7, push: s.push ?? 0.06, wide: true };
        prev = { ...open, wide: true };
        return shot;
      }
      const after = prev.wide; // swooping in from the wide shot takes a little longer
      let { x, z, d } = prev;
      const az = s.az ?? azs[i % azs.length];
      let el = s.el ?? prev.el;
      const center = s.focus === "center" || (after && !s.focus && !s.involved.length); // nothing to look at after the wide shot: the whole board
      if (s.involved.length || s.focus || center) {
        const p = s.focus && !center ? [world(s.focus)] : s.involved.map(world);
        const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
        const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
        d = center ? s.d ?? 31 : s.d ?? (s.focus && !this.plain ? 23 : clamp(Math.max(x1 - x0 + 3.4, (z1 - z0 + 2.6) * 0.62) / 0.3014, this.plain ? 28.5 : 21, 31)); // the plain look keeps the near edge, and the web address on it, in the picture
        el = s.el ?? (d < 26 ? 62 : this.plain ? 58 : 60);
        ({ x, z } = center ? frame(0, [], d, az, el) : frame((x0 + x1) / 2, zs, d, az, el));
        // the plain look keeps its captions off the board: a shot too tall for the space steps back until it fits
        const clear = () => { const tg: [number, number, number] = [x, 0.2, z]; return Math.min(...[-1, 1].map((s) => screenY([clamp(x + (s * across(d)) / 2, -EDGE, EDGE), 0, -near * EDGE], orbit(tg, az + flip, el, d), tg))) >= PLAIN_FAR_Y - 25; };
        while (this.tl.look === "plain" && !center && s.d === undefined && d < 34 && !clear()) { d += 0.5; ({ x, z } = frame((x0 + x1) / 2, zs, d, az, el)); }
      }
      const shot = { t: s.t, x, y: 0.2, z, az, el, d, ease: s.ease ?? (after ? 1.6 : 1.1), push: s.push ?? 0.025 };
      prev = { ...shot, wide: false };
      return shot;
    }));
  }
}
