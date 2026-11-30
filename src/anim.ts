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
export const ASPECT = 9 / 16;
export const SCREEN_LIFT = -0.018; // the board fills the middle: the coach speaks above it, the apps' buttons sit over the table below it

type Pose = { x: number; y: number; z: number; rx: number; rz: number; ry: number; s: number };
type Seg = { t0: number; t1: number; at: (k: number, t: number) => Pose };
const rest = (x: number, z: number, s = 1): Pose => ({ x, y: 0, z, rx: 0, ry: 0, rz: 0, s });

export class Anim {
  private segs: Record<string, Seg[]> = {};
  mate?: Move;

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
    this.segs[m.piece].push({ t0: m.t0, t1: m.t1, at: (k) => {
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
    const [ux, uz] = ([[0, -1], [1, 0], [-1, 0], [0, 1]] as [number, number][]).reduce((m, c) => (room(...c) > room(...m) + 1e-6 ? c : m));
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
      const end = this.until(m.t0), off = 1 - ramp(t, end - 0.05, end + 0.25);
      put(m.from, "last", ramp(t, m.t0 - 0.08, m.t0 + 0.12) * off * 0.62);
      put(m.to, "last", ramp(t, m.t0 + 0.05, m.t0 + 0.28) * off * 0.78);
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
    const az = ((cur.az + 0.7 * Math.sin(t * 0.42)) * Math.PI) / 180;
    const el = ((cur.el + 0.5 * Math.sin(t * 0.31 + 1)) * Math.PI) / 180;
    let d = cur.d * LONG * (1 - 0.012 * Math.sin(t * 0.37));
    let sx = 0, sy = 0;
    if (this.mate && t > this.mateFx) {
      const u = t - this.mateFx, a = 0.07 * Math.exp(-u * 7);
      sx = a * Math.sin(u * 61); sy = a * Math.cos(u * 53);
      d *= 1 - 0.03 * Math.exp(-u * 5) * Math.sin(Math.min(u * 9, Math.PI));
    }
    const target: [number, number, number] = [cur.x + sx, cur.y + sy, cur.z];
    const pos: [number, number, number] = [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)];
    return { pos, target };
  }

  private cached?: { t: number; x: number; y: number; z: number; az: number; el: number; d: number; ease: number; push: number }[];
  private autoShots() {
    if (this.cached) return this.cached;
    const azs = [-3, 3, -2.5, 3, -3, 2.5, -3, 3]; // gentle: the name on the board's edge stays readable
    let prev = { x: 0, y: 0.2, z: 0, az: 0, el: 54, d: 31, ease: 1, push: 0 };
    return (this.cached = this.tl.shots.map((s, i) => {
      let { x, z, d } = prev;
      if (s.involved.length) {
        const p = s.involved.map(world);
        const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
        const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
        x = clamp(((x0 + x1) / 2) * 0.05, -0.08, 0.08); z = clamp(0.3 + ((z0 + z1) / 2) * 0.12, 0, 0.6);
        d = clamp(Math.max((x1 - x0 + 6.8) / 0.3014, (z1 - z0 + 6) / 0.42), 30.2, 31);
      }
      if (s.focus) { [x, z] = s.focus === "center" ? [0, 0.3] : world(s.focus); if (s.focus !== "center") { x *= 0.05; z = 0.3 + z * 0.2; } }
      const shot = { t: s.t, x, y: 0.2, z, az: s.az ?? azs[i % azs.length], el: s.el ?? 54, d: s.d ?? d, ease: s.ease ?? 1.1, push: s.push ?? 0.025 };
      prev = shot;
      return shot;
    }));
  }
}
