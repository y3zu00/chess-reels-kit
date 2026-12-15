// The sound of a battle reel, made from its timeline. Nothing is downloaded, so there is nothing to license:
//   - effects on every hit: pieces lifting and slamming, captures, badges, banners, the power, the domain, the mate …
//   - an original phonk-style beat (808, cowbell riff, claps, hats) fitted to the story: a groove through the opening,
//     a hush on the power, the drop on the domain, a break before the mate, the hit on it, an outro to the card
//   - the voices on top, with the music ducking under them
// Writes, each at -14 LUFS with peaks under -1 dB (what TikTok, Reels and Shorts play at):
//   public/<id>/mix.wav       voices + effects + music   (the normal video)
//   public/<id>/mix-dry.wav   voices + effects, no music (to post with a sound added in the app, e.g. a trending song)
//   public/music/<id>.wav     the music alone, to listen to
// npm run battle:audio -- <id>
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const id = process.argv[2];
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("usage: npm run battle:audio -- <id>");
const tl = JSON.parse(readFileSync(`src/data/battles/${id}.json`, "utf8"));
const SR = 48000, LEN = Math.ceil((tl.duration + 0.2) * SR), TAU = Math.PI * 2;

// ------------------------------------------------------------------ tools
let seed = 7;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const noise = () => rand() * 2 - 1;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const sq = (ph) => (ph % 1 < 0.5 ? 1 : -1);
const mono = (sec) => new Float32Array(Math.ceil(sec * SR));
const bus = () => ({ L: new Float32Array(LEN), R: new Float32Array(LEN) });
/** a mono sound into a stereo bus at time t, with a gain and a pan (-1 left … 1 right) */
function putAt(b, x, t, gain = 1, pan = 0) {
  const s0 = Math.round(t * SR), gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2, gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  for (let i = 0; i < x.length; i++) { const j = s0 + i; if (j < 0) continue; if (j >= LEN) break; b.L[j] += x[i] * gl; b.R[j] += x[i] * gr; }
}
const put = putAt;
const mixInto = (dst, src, g = 1) => { for (const c of ["L", "R"]) for (let i = 0; i < LEN; i++) dst[c][i] += src[c][i] * g; };
const scaleBy = (b, f) => { for (const c of ["L", "R"]) for (let i = 0; i < LEN; i++) b[c][i] *= f(i); };
const scale = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g; return x; };
const sum = (...xs) => { const y = new Float32Array(Math.max(...xs.map((x) => x.length))); for (const x of xs) for (let i = 0; i < x.length; i++) y[i] += x[i]; return y; };

class Biquad {
  constructor(type, f, q = 0.707) { this.type = type; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f, q); }
  set(f, q = this.q) {
    this.q = q;
    const w = (TAU * clamp(f, 10, SR * 0.45)) / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
    const [b0, b1, b2] = this.type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : this.type === "hp" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - a) / a0;
    return this;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
/** filter a sound in place; the cutoff can follow the time (a function of seconds) */
function filt(x, type, f, q = 0.707) {
  const moving = typeof f === "function", b = new Biquad(type, moving ? f(0) : f, q);
  for (let i = 0; i < x.length; i++) { if (moving && i % 32 === 0) b.set(f(i / SR), q); x[i] = b.run(x[i]); }
  return x;
}
/** a small, dark room (Freeverb's combs and all-passes) */
function reverb(src, room = 0.8, damp = 0.35) {
  const out = bus();
  for (const [c, spread] of [["L", 0], ["R", 23]]) {
    const x = src[c], y = out[c];
    for (const n0 of [1116, 1188, 1277, 1356, 1422, 1491]) {
      const n = Math.round(((n0 + spread) * SR) / 44100), buf = new Float32Array(n);
      let k = 0, lp = 0;
      for (let i = 0; i < LEN; i++) { const o = buf[k]; lp = o * (1 - damp) + lp * damp; buf[k] = x[i] * 0.02 + lp * room; y[i] += o; k = k + 1 === n ? 0 : k + 1; }
    }
    for (const n0 of [556, 441, 341]) {
      const n = Math.round(((n0 + spread) * SR) / 44100), buf = new Float32Array(n);
      let k = 0;
      for (let i = 0; i < LEN; i++) { const bo = buf[k], v = y[i]; y[i] = bo - v; buf[k] = v + bo * 0.5; k = k + 1 === n ? 0 : k + 1; }
    }
  }
  return out;
}

// ------------------------------------------------------------------ instruments
function kick(hard = 1) {
  const x = mono(0.5);
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR; ph += (44 + 120 * hard * Math.exp(-t * 30)) / SR;
    x[i] = Math.tanh(Math.sin(TAU * ph) * Math.exp(-t * 7.5) * (1.6 + hard)) * 0.9 + (t < 0.004 ? noise() * (1 - t / 0.004) * 0.45 : 0);
  }
  return x;
}
/** the 808: a sine with a thump of pitch at the start, driven into distortion */
function bass(f, dur, drive = 2.4) {
  const x = mono(dur + 0.06), k = Math.log(1 / 0.3) / dur;
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, env = Math.min(1, t / 0.004) * Math.exp(-t * k) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.06) : 1);
    ph += (f * (1 + 0.9 * Math.exp(-t * 35))) / SR;
    x[i] = (Math.tanh(Math.sin(TAU * ph) * drive) / Math.tanh(drive)) * env;
  }
  return filt(x, "lp", 1400);
}
function clap() {
  const x = mono(0.6);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    let e = 0;
    for (const o of [0, 0.011, 0.022]) if (t >= o) e = Math.max(e, Math.exp(-(t - o) * 160));
    if (t > 0.022) e = Math.max(e, 0.55 * Math.exp(-(t - 0.022) * 16));
    x[i] = noise() * e;
  }
  filt(filt(x, "bp", 1250, 0.9), "hp", 400);
  for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = x[i] * 2.2 + Math.sin(TAU * 190 * t) * Math.exp(-t * 40) * 0.25; }
  return x;
}
const HAT = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => f * 1.7);
function hat(open = false) {
  const x = mono(open ? 0.4 : 0.08);
  for (let i = 0; i < x.length; i++) { const t = i / SR; let s = 0; for (const f of HAT) s += sq(f * t); x[i] = ((s / 6) * 0.6 + noise() * 0.4) * Math.exp(-t * (open ? 11 : 75)); }
  return filt(filt(x, "hp", 7200), "hp", 7200);
}
/** the phonk cowbell: two square waves a fifth-and-a-bit apart (the 808's 540/800 Hz), band-passed and driven */
function cowbell(f, dur = 0.3) {
  const x = mono(dur + 0.2);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, env = Math.min(1, t / 0.002) * (0.75 * Math.exp(-t * 16) + 0.25 * Math.exp(-t * 3.2)) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.2) : 1);
    x[i] = (sq(f * t) * 0.6 + sq(f * 1.4818 * t) * 0.4) * env;
  }
  filt(x, "bp", f * 1.25, 1.1);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 2.5) * 0.7;
  return filt(x, "lp", 5500);
}
function pad(notes, dur, cut = 900) {
  const x = mono(dur), vs = notes.flatMap((f) => [-0.07, 0, 0.08].map((d) => ({ f: f * 2 ** (d / 12), ph: rand() })));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR; let s = 0;
    for (const v of vs) { v.ph += v.f / SR; s += ((v.ph % 1) * 2 - 1); }
    x[i] = (s / vs.length) * Math.min(1, t / 0.5) * Math.min(1, (dur - t) / 0.7);
  }
  return filt(filt(x, "lp", cut), "lp", cut);
}
function riser(dur) {
  const x = mono(dur), bp = new Biquad("bp", 300, 2.5);
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, u = t / dur;
    if (i % 32 === 0) bp.set(300 * 25 ** u, 2.5);
    ph += (90 * 9 ** u) / SR;
    x[i] = (bp.run(noise()) * 1.6 + Math.sin(TAU * ph) * 0.25 + sq(ph * 2) * 0.05) * u ** 1.6;
  }
  return x;
}
function reverseCymbal(dur) {
  const x = mono(dur);
  for (let i = 0; i < x.length; i++) x[i] = noise() * Math.exp(-(dur - i / SR) * 4.5);
  return filt(filt(x, "hp", 4000), "lp", 12000);
}
function boom(dur = 2.2, f0 = 70) {
  const x = mono(dur);
  let ph = 0;
  for (let i = 0; i < x.length; i++) { const t = i / SR; ph += (f0 * 0.45 + f0 * Math.exp(-t * 6)) / SR; x[i] = Math.tanh(Math.sin(TAU * ph) * 2.2) * Math.exp(-t * (4.4 / dur)) * Math.min(1, t / 0.003); }
  return x;
}
function crash(dur = 1.8, bright = 1) {
  const x = mono(dur);
  for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = noise() * (Math.exp(-t * (4.6 / dur)) * 0.8 + Math.exp(-t * 25) * 0.6); }
  return filt(filt(x, "hp", 2500 * bright), "lp", (t) => 14000 * Math.exp(-t * 0.9) + 2000);
}
function whoosh(dur, f0, f1, q = 1.2) {
  const x = mono(dur);
  for (let i = 0; i < x.length; i++) x[i] = noise() * Math.sin(Math.PI * (i / x.length) ** 0.7) ** 2;
  return scale(filt(x, "bp", (t) => f0 * (f1 / f0) ** (t / dur), q), 1.8);
}
function bell(f, dur = 1.2) {
  const x = mono(dur);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 6) + 0.25 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t * 12)) * Math.exp(-t * (4.2 / dur)) * Math.min(1, t / 0.002);
  }
  return x;
}
function thud(f0 = 110, f1 = 42, dur = 0.3) {
  const x = mono(dur);
  let ph = 0;
  for (let i = 0; i < x.length; i++) { const t = i / SR; ph += (f1 + (f0 - f1) * Math.exp(-t * 25)) / SR; x[i] = Math.sin(TAU * ph) * Math.exp(-t * (4 / dur)); }
  return x;
}
function knock(f = 1800, decay = 60) {
  const x = mono(0.12);
  for (let i = 0; i < x.length; i++) x[i] = noise() * Math.exp(-(i / SR) * decay);
  return scale(filt(x, "bp", f, 3), 3);
}

// ------------------------------------------------------------------ the effects
const SFX = {
  lift: () => scale(whoosh(0.32, 400, 2600), 0.8),
  slam: () => sum(scale(thud(), 1), scale(knock(1700), 0.7), scale(knock(420, 40), 0.5)),
  mate: () => sum(scale(boom(2.8, 78), 1), scale(crash(2.6), 0.55), scale(kick(1.6), 0.8), scale(knock(900, 30), 0.6)),
  shatter: () => {
    const x = mono(0.6);
    for (let k = 0; k < 40; k++) { const t0 = rand() * 0.22, f = 2000 + rand() * 5000, a = 0.15 + rand() * 0.2; for (let i = 0; i < 0.08 * SR; i++) { const j = Math.round(t0 * SR) + i; if (j < x.length) x[j] += Math.sin((TAU * f * i) / SR) * Math.exp(-(i / SR) * 45) * a; } }
    const n = mono(0.4); for (let i = 0; i < n.length; i++) n[i] = noise() * Math.exp(-(i / SR) * 14);
    return sum(x, scale(filt(n, "hp", 3000), 0.6), scale(thud(160, 60, 0.2), 0.5));
  },
  brilliant: () => sum(...[659.25, 830.61, 987.77, 1318.5].map((f, i) => { const b = bell(f, 1.1); const y = new Float32Array(b.length + i * 3000); y.set(b, i * 3000); return scale(y, 0.3); })),
  blunder: () => {
    const x = mono(0.75);
    let ph = 0;
    for (let i = 0; i < x.length; i++) { const t = i / SR, f = 300 * 0.5 ** (t / 0.6) * (1 + 0.03 * Math.sin(TAU * 7 * t)); ph += f / SR; x[i] = ((ph % 1) * 2 - 1) * Math.min(1, t / 0.01) * Math.min(1, (0.75 - t) / 0.15); }
    return scale(filt(x, "lp", 1300), 0.7);
  },
  cut: () => scale(whoosh(0.12, 1500, 6000, 0.8), 0.6),
  swoosh: () => whoosh(0.42, 300, 4000, 1.0),
  impact: () => sum(scale(kick(1.4), 0.9), scale(crash(0.9), 0.4), scale(boom(0.9, 80), 0.5)),
  power: () => {
    const x = mono(1.6);
    let a = 0, b = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR, u = t / 1.6, f = 55 * 2 ** u;
      a += f / SR; b += (f * 1.5) / SR;
      x[i] = (((a % 1) * 2 - 1) * 0.5 + ((b % 1) * 2 - 1) * 0.35 + (rand() < 0.002 + 0.01 * u ? noise() * 2 : 0)) * u ** 1.2 * Math.min(1, (1.6 - t) / 0.08);
    }
    return sum(filt(x, "lp", (t) => 200 * 15 ** (t / 1.6)), scale(whoosh(1.4, 200, 3000), 0.4));
  },
  glint: () => sum(bell(2637, 0.9), scale(bell(3951, 0.6), 0.5), scale(whoosh(0.2, 6000, 10000, 2), 0.3)),
  domain: () => sum(scale(boom(3.6, 60), 1), scale(crash(3.2, 0.7), 0.5), scale(pad([220, 329.63, 493.88, 659.25], 3.4, 2600), 0.6)),
  counter: () => {
    const x = mono(1.6);
    let t = 0;
    for (let k = 0; k < 18; k++) { const f = 1200 * 2 ** (k / 18), j0 = Math.round(t * SR); for (let i = 0; i < 0.03 * SR; i++) if (j0 + i < x.length) x[j0 + i] += Math.sin((TAU * f * i) / SR) * Math.exp(-(i / SR) * 120) * 0.5; t += 0.09 * 0.93 ** k; }
    const d = bell(1567.98, 0.7), j = Math.round(t * SR); for (let i = 0; i < d.length && j + i < x.length; i++) x[j + i] += d[i] * 0.5;
    return x;
  },
  beam: () => {
    const x = mono(0.9);
    let ph = 0;
    for (let i = 0; i < x.length; i++) { const t = i / SR; ph += (220 * (1 + 0.02 * Math.sin(TAU * 30 * t))) / SR; x[i] = (((ph % 1) * 2 - 1) * 0.6 + Math.sin(TAU * ph * 4) * 0.3) * Math.min(1, t / 0.04) * Math.min(1, (0.9 - t) / 0.3); }
    return scale(filt(x, "lp", 2500), 0.7);
  },
  tick: () => { const x = mono(0.06); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (Math.sin(TAU * 2000 * t) * 0.6 + noise() * 0.3) * Math.exp(-t * 80); } return x; },
};
const made = {};
const sfx = (name) => (made[name] ??= SFX[name]());

const land = (p) => p.t0 + 0.88 * (p.t1 - p.t0);
const fxBus = bus(), fxSend = bus();
const cue = (name, t, v, pan = 0, wet = 0) => { put(fxBus, sfx(name), t, v, pan); if (wet) put(fxSend, sfx(name), t, v * wet, pan); };
for (const p of tl.plies) {
  cue("lift", p.t0 - 0.02, 0.35, p.color === "w" ? -0.2 : 0.2);
  cue(p.mate ? "mate" : "slam", land(p) - 0.01, p.mate ? 1 : 0.6, 0, p.mate ? 0.5 : 0.15);
  if (p.captured) cue("shatter", land(p) + 0.01, 0.55, 0, 0.2);
  if (p.badge) cue(p.badge.startsWith("!") ? "brilliant" : "blunder", land(p) + 0.05, 0.5, 0, 0.3);
}
tl.shots.forEach((s, i) => { if (i && s.type !== "card") cue("cut", s.t - 0.04, 0.16); });
for (const f of tl.fx) {
  if (f.type === "banner" || f.type === "technique") cue("swoosh", f.t - 0.05, f.type === "technique" ? 0.6 : 0.45);
  if (f.type === "impact") cue("impact", f.t, f.big ? 0.8 : 0.55, 0, 0.2);
  if (f.type === "power") { cue("power", f.t, 0.6); cue("glint", f.t + 0.05, 0.4, 0, 0.5); }
  if (f.type === "domain") cue("domain", f.t + 0.02, 0.9, 0, 0.4);
  if (f.type === "undomain") cue("swoosh", f.t, 0.5);
  if (f.type === "counter") cue("counter", f.t + 0.25, 0.4);
  if (f.type === "stamp") cue("swoosh", f.t - 0.02, 0.5);
  if (f.type === "beam") cue("beam", f.t, 0.45);
  if (f.type === "mark") cue("tick", f.t, 0.3);
}
const card = tl.beats.find((b) => b.card)?.t0;
if (card !== undefined) cue("swoosh", card - 0.1, 0.5);

// ------------------------------------------------------------------ the music
const fxAt = (type) => tl.fx.find((f) => f.type === type)?.t;
const mate = tl.plies.find((p) => p.mate);
const D0 = tl.domain?.[0] ?? fxAt("domain"), D1 = tl.domain?.[1] ?? fxAt("undomain"), M = mate ? land(mate) : undefined, POWER = fxAt("power");
const END = card ?? tl.duration - 2.5;
// a whole number of bars between the drop and the mate, so both land on a downbeat (about 120 bpm)
let BAR = 2.0;
if (D0 !== undefined && M !== undefined && M > D0 + 3) BAR = (M - D0) / Math.max(1, Math.round((M - D0) / 2));
const ANCHOR = D0 ?? 0, O = ANCHOR - Math.ceil(ANCHOR / BAR) * BAR, STEP = BAR / 16;
const barAt = (t) => Math.floor((t - O) / BAR), tb = (b) => O + b * BAR;
const GROOVE = tb(barAt((tl.plies[0]?.t0 ?? 4) - 0.3));
const HUSH = POWER !== undefined && D0 !== undefined && POWER < D0 ? POWER - 0.03 : undefined;
const BREAK = M !== undefined ? M - BAR : undefined;
const OUTRO = D1 !== undefined ? tb(barAt(D1 - 0.25 * BAR) + 1) : undefined;
function section(t) {
  if (t >= END - 0.01) return "end";
  if (HUSH !== undefined && t >= HUSH && t < D0) return "hush";
  if (D0 !== undefined && t >= D0 - 0.01) {
    if (BREAK !== undefined && t >= BREAK - 0.01 && t < M - 0.01) return "break";
    if (OUTRO === undefined || t < OUTRO - 0.01) return "drop";
    return "outro";
  }
  return t < GROOVE - 0.01 ? "intro" : "groove";
}
const N = { E1: 41.2, G1: 49, A1: 55, Bb1: 58.27, C2: 65.41, E4: 329.63, G4: 392, A4: 440, Bb4: 466.16, C5: 523.25, D5: 587.33 };
const RIFF = [[0, "A4", 2], [3, "A4", 2], [6, "C5", 2], [8, "A4", 2], [10, "G4", 1], [11, "A4", 2], [14, "E4", 2],
  [16, "A4", 2], [19, "A4", 2], [22, "C5", 2], [24, "D5", 2], [26, "C5", 2], [28, "Bb4", 2], [30, "A4", 2]];
const BASS = [[0, "A1", 6], [7, "A1", 2], [10, "A1", 4], [14, "G1", 2], [16, "A1", 6], [23, "A1", 2], [26, "C2", 3], [29, "Bb1", 3]];
const CHORDS = [[220, 261.63, 329.63], [174.61, 220, 261.63]];
const all = (n) => Array.from({ length: n }, (_, i) => i);
const PAT = {
  intro: { level: 0.7, kick: [0], clap: [], hat: [0, 4, 8, 12], open: [], riff: 0.5, cut: 1600, pad: 0.55, bass: 0.8 },
  groove: { level: 0.72, kick: [0, 7, 10], clap: [4, 12], hat: all(16).filter((s) => s % 2 === 0 || s === 15), open: [14], riff: 0.75, cut: 5000, pad: 0.25, bass: 1 },
  drop: { level: 1, kick: [0, 4, 8, 12], clap: [4, 12], hat: all(16), open: [2, 6, 10, 14], riff: 1, cut: 9000, pad: 0.35, bass: 1.1, octave: true },
  outro: { level: 0.7, kick: [0, 10], clap: [4, 12], hat: all(16).filter((s) => s % 2 === 0), open: [], riff: 0.6, cut: 2400, pad: 0.4, bass: 0.9 },
};
const drums = bus(), low = bus(), keys = bus(), send = bus(), free = bus();
const kicks = [];
const playable = (t) => t > -0.05 && t < END - 0.005 && (HUSH === undefined || t < HUSH || t >= D0 - 0.005);
const at0 = (t) => (t < 0 ? 0 : t);
for (let b = 0; tb(b) < END; b++) {
  const t0 = tb(b), sec = section(t0 + 0.01), P = PAT[sec], level = P?.level ?? 1;
  const put = (bb, x, t, g, pan) => putAt(bb, x, t, g * level, pan); // every part of the bar at the section's level
  if (sec === "break") {
    // drums out, the riff dimming, a riser and a clap roll into the mate
    put(free, riser(BAR), t0, 0.7);
    put(free, reverseCymbal(1.3), M - 1.3, 0.6);
    for (let s = 0; s < 16; s += s < 8 ? 2 : 1) put(drums, clap(), t0 + s * STEP, 0.15 + 0.4 * (s / 15), 0.1 * Math.sin(s));
    for (let s = 0; s < 16; s += 4) put(drums, kick(0.8), t0 + s * STEP, 0.35 + 0.3 * (s / 12));
    for (let s = 12; s < 16; s += 0.5) put(drums, clap(), t0 + s * STEP, 0.25 + 0.25 * ((s - 12) / 4));
    for (const [st, n, len] of RIFF.filter((r) => r[0] < 16)) put(keys, filt(cowbell(N[n], len * STEP), "lp", 1200), t0 + st * STEP, 0.4);
    put(free, pad(CHORDS[1], BAR, 700), t0, 0.25);
    continue;
  }
  if (!P) continue;
  const half = (b - barAt(0)) % 2; // which half of the two-bar riff
  for (const s of P.kick) { const t = at0(t0 + s * STEP); if (!playable(t)) continue; put(drums, kick(s === 0 ? 1.2 : 1), t, s === 0 ? 0.95 : 0.8); kicks.push(t); }
  for (const s of P.clap) { const t = t0 + s * STEP; if (!playable(t)) continue; put(drums, clap(), t, 0.55); put(send, clap(), t, 0.4); }
  for (const s of P.hat) { const t = t0 + s * STEP; if (!playable(t)) continue; put(drums, hat(), t, (s % 4 === 2 ? 0.32 : 0.22) * (sec === "intro" ? 0.7 : 1), 0.3); }
  if (sec === "drop" && b % 2 === 1) for (let s = 14; s < 16; s += 0.5) { const t = t0 + s * STEP; if (playable(t)) put(drums, hat(), t, 0.2, 0.3); }
  for (const s of P.open) { const t = t0 + s * STEP; if (playable(t)) put(drums, hat(true), t, 0.16, -0.3); }
  for (const [st, n, len] of BASS.filter((r) => Math.floor(r[0] / 16) === half)) {
    const t = at0(t0 + (st % 16) * STEP); if (!playable(t)) continue;
    put(low, bass(N[n], len * STEP, sec === "drop" ? 3.2 : 2.2), t, 0.75 * P.bass);
  }
  for (const [st, n, len] of RIFF.filter((r) => Math.floor(r[0] / 16) === half)) {
    const t = t0 + (st % 16) * STEP; if (!playable(t)) continue;
    const c = filt(cowbell(N[n], len * STEP), "lp", P.cut);
    put(keys, c, t, 0.42 * P.riff, -0.15); put(send, c, t, 0.3 * P.riff);
    if (P.octave) put(keys, filt(cowbell(N[n] * 2, len * STEP), "lp", P.cut), t, 0.16, 0.25);
  }
  if (playable(t0) || sec === "intro") put(keys, pad(CHORDS[Math.floor(b / 2) % 2], BAR + 0.3, sec === "drop" ? 1400 : 900), at0(t0), 0.3 * P.pad);
}
// the hush: everything stops on her power; a low drone and a reverse cymbal pull into the drop
if (HUSH !== undefined) {
  const len = D0 - HUSH, drone = mono(len);
  for (let i = 0; i < drone.length; i++) { const t = i / SR; drone[i] = (Math.sin(TAU * 55 * t) * 0.6 + Math.sin(TAU * 82.4 * t) * 0.25) * Math.min(1, t / 0.3) * Math.min(1, (len - t) / 0.05); }
  put(free, drone, HUSH + 0.05, 0.35);
  put(free, reverseCymbal(Math.min(1.6, len)), D0 - Math.min(1.6, len), 0.5);
  put(free, scale(riser(Math.min(1.6, len)), 0.6), D0 - Math.min(1.6, len), 0.3);
}
// the drop and the mate each start with a hit
for (const t of [D0, M]) if (t !== undefined) { put(drums, crash(2.2), t, 0.35); put(low, bass(N.A1, BAR * 0.5, 3.5), t, 0.9); }
// the button on the card
{ put(drums, kick(1.5), END, 1); put(drums, crash(2.4), END, 0.4); put(low, bass(N.A1, 1.6, 2.6), END, 0.85); put(keys, cowbell(N.A4, 0.6), END, 0.45); put(send, cowbell(N.A4, 0.6), END, 0.5); put(free, pad(CHORDS[0], Math.max(1, tl.duration - END), 1200), END, 0.2); }

// sidechain: the keys breathe with the kick
kicks.sort((a, b) => a - b);
{ let k = 0; scaleBy(keys, (i) => { const t = i / SR; while (k + 1 < kicks.length && kicks[k + 1] <= t) k++; const d = kicks.length && kicks[k] <= t ? t - kicks[k] : 9; return 1 - 0.4 * Math.exp(-d / 0.09); }); }
// a hard cut at the hush, so the silence lands
const gate = (i) => { const t = i / SR; return HUSH === undefined ? 1 : 1 - ramp(t, HUSH, HUSH + 0.03) * (1 - ramp(t, D0 - 0.01, D0)); };
for (const b of [drums, low, keys]) scaleBy(b, gate);
const music = bus();
mixInto(music, drums); mixInto(music, low); mixInto(music, keys); mixInto(music, free);
mixInto(music, reverb(send, 0.82, 0.3), 1.2);
// fade in from nothing and out at the very end
scaleBy(music, (i) => ramp(i / SR, 0, 0.03) * (1 - ramp(i / SR, tl.duration - 0.7, tl.duration)));

// ------------------------------------------------------------------ or the owner's own track
// battles/<id>.json "sound": { "file": "own-music/track.mp3", "start": 6.5 } puts a file the owner has the rights to
// under the reel instead of the beat, from its second `start` at the reel's first frame. Or "drop": 61.4 instead of
// "start": that second of the track lands on the domain's drop. "gain" sets its level (1 = as loud as the beat).
// It dips through the hush before the domain and plays on under the card. Nobody downloads songs for this: the owner
// adds the file (own-music/ is ignored by git, so it never reaches the repository).
const own = JSON.parse(readFileSync(`battles/${id}.json`, "utf8")).sound ?? {};
if (own.file) {
  if (!existsSync(own.file)) throw new Error(`${own.file} isn't there: put the track in own-music/ or remove "file" from "sound"`);
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", own.file, "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
  if (r.status || !r.stdout?.length) throw new Error(`ffmpeg couldn't read ${own.file}`);
  const f = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
  const shift = Math.round((own.start !== undefined ? -own.start : (D0 ?? 0) - (own.drop ?? 0)) * SR), frames = f.length / 2;
  const fadeIn = shift < 0 ? 0.3 : 0.03; // the song plays on under the card and fades out with the video
  for (let i = 0; i < LEN; i++) {
    const j = i - shift, t = i / SR;
    const g = j < 0 || j >= frames ? 0 : ramp(t, 0, fadeIn) * (HUSH !== undefined && t >= HUSH && t < D0 ? 0.3 : 1) * (1 - ramp(t, tl.duration - 1.6, tl.duration));
    music.L[i] = g ? f[2 * j] * g : 0;
    music.R[i] = g ? f[2 * j + 1] * g : 0;
  }
  console.log(`music: ${own.file} from its ${(-shift / SR).toFixed(2)} s, level ${own.gain ?? 1}`);
}

// ------------------------------------------------------------------ the voices
function readWav(path) {
  const b = readFileSync(path);
  let p = 12, fmt, data;
  while (p < b.length - 8) {
    const tag = b.toString("ascii", p, p + 4), size = b.readUInt32LE(p + 4);
    if (tag === "fmt ") fmt = { format: b.readUInt16LE(p + 8), ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (tag === "data") { data = b.subarray(p + 8, p + 8 + size); break; }
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data || fmt.format !== 1 || fmt.bits !== 16 || fmt.sr !== SR) throw new Error(`${path}: expected 16-bit PCM at ${SR} Hz`);
  const n = Math.floor(data.length / 2 / fmt.ch), x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = data.readInt16LE(i * 2 * fmt.ch) / 32768;
  return x;
}
const voice = bus();
for (const b of tl.beats) {
  const x = readWav(`public/${b.audio}`);
  // every line at the same loudness (the RMS of where it's speaking)
  let s = 0, n = 0;
  for (const v of x) if (Math.abs(v) > 0.02) { s += v * v; n++; }
  const g = n ? clamp(0.11 / Math.sqrt(s / n), 0.25, 4) : 1;
  put(voice, x, b.t0, g, b.by === "narrator" ? 0 : tl.fighters.find((f) => f.id === b.by)?.side === "w" ? -0.08 : 0.08);
}
// the music ducks under anyone talking
const talk = new Float32Array(LEN);
for (const b of tl.beats) { const a = Math.round((b.t0 - 0.15) * SR), z = Math.round((b.t1 + 0.3) * SR); for (let i = Math.max(0, a); i < Math.min(LEN, z); i++) { const t = i / SR; talk[i] = Math.max(talk[i], ramp(t, b.t0 - 0.15, b.t0) * (1 - ramp(t, b.t1, b.t1 + 0.3))); } }

// ------------------------------------------------------------------ levels, then the files
const rms = (b) => { let s = 0; for (const c of ["L", "R"]) for (let i = 0; i < LEN; i++) s += b[c][i] ** 2; return Math.sqrt(s / (2 * LEN)); };
const peak = (b) => { let m = 0; for (const c of ["L", "R"]) for (let i = 0; i < LEN; i++) m = Math.max(m, Math.abs(b[c][i])); return m; };
const mr = rms(music); scaleBy(music, () => (0.085 * (own.file ? own.gain ?? 1 : 1)) / mr); // after the levelling, so "gain" counts
const ducked = bus(); mixInto(ducked, music); scaleBy(ducked, (i) => 1 - 0.55 * talk[i]);
const effects = bus(); mixInto(effects, fxBus); mixInto(effects, reverb(fxSend, 0.86, 0.25), 1.4);
const fp = peak(effects); scaleBy(effects, () => 0.75 / fp);
const mix = bus(), dry = bus();
for (const [dst, withMusic] of [[mix, true], [dry, false]]) { mixInto(dst, voice); mixInto(dst, effects, 0.85); if (withMusic) mixInto(dst, ducked); }

function writeWav(path, b) {
  const x = new Float32Array(LEN * 2);
  for (let i = 0; i < LEN; i++) { x[2 * i] = b.L[i]; x[2 * i + 1] = b.R[i]; }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + x.byteLength, 4); h.write("WAVE", 8); h.write("fmt ", 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34);
  h.write("data", 36); h.writeUInt32LE(x.byteLength, 40);
  writeFileSync(path, Buffer.concat([h, Buffer.from(x.buffer)]));
}
// -14 LUFS, peaks under -1 dB: one gain for the whole file and a gentle limiter (as scripts/render.mjs does for the other videos)
const chain = (g) => `volume=${g}dB,alimiter=limit=0.83:attack=3:release=60:level=false`;
function measure(file, af) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", `${af ? af + "," : ""}ebur128=peak=true`, "-f", "null", "-"], { encoding: "utf8" });
  const s = r.stderr.split("Summary:")[1] ?? "", I = s.match(/I:\s+(-?[\d.]+)/), P = s.match(/Peak:\s+(-?[\d.]+|-inf)/);
  if (!I) throw new Error(`ffmpeg couldn't measure ${file}`);
  return { lufs: Number(I[1]), peak: P ? Number(P[1]) : NaN };
}
function finish(b, raw, out) {
  writeWav(raw, b);
  let gain = 0;
  for (let i = 0; i < 3; i++) gain = Math.round((gain + (-14 - measure(raw, chain(gain)).lufs)) * 100) / 100;
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", chain(gain), "-ar", String(SR), "-c:a", "pcm_s16le", out], { stdio: "inherit" });
  if (r.status) throw new Error(`ffmpeg couldn't write ${out}`);
  rmSync(raw);
  const m = measure(out);
  console.log(`${out}: ${m.lufs} LUFS, true peak ${m.peak} dBTP`);
}
mkdirSync("out", { recursive: true }); mkdirSync(`public/${id}`, { recursive: true }); mkdirSync("public/music", { recursive: true });
console.log(`beat: ${(240 / BAR).toFixed(1)} bpm, bar ${BAR.toFixed(3)} s from ${O.toFixed(3)} s${D0 !== undefined ? `; drop ${D0.toFixed(2)} s` : ""}${M !== undefined ? `, mate ${M.toFixed(2)} s` : ""}`);
finish(mix, "out/mix-raw.wav", `public/${id}/mix.wav`);
finish(dry, "out/mix-dry-raw.wav", `public/${id}/mix-dry.wav`);
finish(music, "out/music-raw.wav", `public/music/${id}.wav`);
