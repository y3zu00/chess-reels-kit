// The sound of a battle reel, made from its timeline. Nothing is downloaded, so there is nothing to license:
//   - effects on every hit: pieces lifting and slamming, captures, badges, banners, the power, the domain, the mate …
//   - an original phonk-style beat (808, cowbell riff, claps, hats) fitted to the story: a groove through the opening,
//     a hush on the power, the drop on the domain, a break before the mate, the hit on it, an outro, and a last hit
//     on the last word (the video then loops straight back into the hook)
//   - the voices on top, with the music ducking under them
// Writes, each at -14 LUFS with peaks under -1 dB (what TikTok, Reels and Shorts play at):
//   public/<id>/mix.wav       voices + effects + music   (the normal video)
//   public/<id>/mix-dry.wav   voices + effects, no music (to post with a sound added in the app, e.g. a trending song)
//   public/music/<id>.wav     the music alone, to listen to
// npm run battle:audio -- <id>
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gagSound } from "./gags.mjs";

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
const HALL = tl.set === "hall";
// ------------------------------------------------------------------ the hall (a tournament hall: "set": "hall")
// No phonk here: wood on wood, the clock's click, a pen on paper, a quiet room; under it a tense pulse (a clock's tick,
// a heartbeat, a low drone), a cold memory for the flashback, and a bright groove when the app takes the screen.
const PULL = (x, a) => { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[x.length - 1 - i]; return scale(y, a); };
const HSFX = {
  pick: () => sum(scale(knock(2600, 110), 0.25), scale(thud(150, 90, 0.05), 0.15)),
  place: () => sum(scale(knock(1450, 75), 0.75), scale(knock(620, 48), 0.45), scale(thud(190, 95, 0.09), 0.5)),
  take: () => sum(scale(knock(1900, 95), 0.35), scale(thud(170, 90, 0.05), 0.2)),
  clock: () => sum(scale(knock(3400, 140), 0.9), scale(knock(900, 70), 0.5), scale(thud(260, 120, 0.06), 0.6), scale(bell(2350, 0.09), 0.05)),
  paper: () => {
    const x = mono(0.55); let e = 0;
    for (let i = 0; i < x.length; i++) { const t = i / SR; if (i % 400 === 0) e = 0.3 + rand() * 0.7; x[i] = noise() * e * Math.sin(Math.PI * t / 0.55) ** 0.6; }
    return scale(filt(filt(x, "bp", 2600, 0.6), "hp", 900), 0.9);
  },
  cloth: () => { const x = mono(0.45); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = noise() * Math.sin(Math.PI * t / 0.45) ** 1.5; } return scale(filt(filt(x, "lp", 2400), "hp", 250), 0.8); },
  creak: () => {
    const x = mono(0.42); let ph = 0;
    for (let i = 0; i < x.length; i++) { const t = i / SR, f = 38 + 22 * Math.sin(t * 9) + 30 * t; ph += f / SR; x[i] = (ph % 1 < 0.12 ? 1 : 0) * Math.sin(Math.PI * t / 0.42); }
    return scale(filt(filt(x, "bp", 750, 2.5), "hp", 300), 1.4);
  },
  topple: () => { const x = sum(scale(knock(1100, 55), 0.9), scale(thud(170, 80, 0.1), 0.7)); const y = new Float32Array(x.length + 9000); y.set(x); const b = scale(knock(1300, 80), 0.35); for (let i = 0; i < b.length; i++) y[5200 + i] += b[i]; const r = scale(filt(Float32Array.from({ length: 6000 }, (_, i) => noise() * Math.exp(-i / 2500)), "bp", 1800, 1.5), 0.15); for (let i = 0; i < r.length; i++) y[7000 + i] += r[i]; return y; },
  tap: () => sum(scale(knock(4200, 170), 0.5), (() => { const x = mono(0.12); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = Math.sin(TAU * (880 + 1400 * t) * t) * Math.exp(-t * 30) * 0.35; } return x; })()),
  open: () => sum(scale(whoosh(0.4, 700, 5200, 1.1), 0.55), scale(bell(1318.5, 0.7), 0.16), scale(bell(1975.5, 0.5), 0.08)),
  zoom: () => { const x = scale(whoosh(1.0, 250, 7000, 0.9), 1); for (let i = 0; i < x.length; i++) x[i] *= (i / x.length) ** 1.4; return x; },
  hit: () => sum(scale(kick(1.4), 0.9), scale(crash(1.2, 1.1), 0.35), scale(boom(1.0, 70), 0.4)),
  memIn: () => sum(PULL(scale(crash(1.1, 0.8), 0.6), 1), PULL(scale(whoosh(1.1, 400, 3000, 1.2), 0.3), 1)),
  memHit: () => sum(scale(boom(1.6, 52), 0.6), scale(thud(110, 45, 0.4), 0.4)),
  memOut: () => sum(scale(whoosh(0.45, 500, 4500, 1.0), 0.5), scale(thud(120, 50, 0.2), 0.4)),
  part: () => scale(whoosh(0.3, 900, 7000, 0.9), 0.55),
};
const hmade = {};
const hcue = (name, t, v, pan = 0, wet = 0) => { const x = (hmade[name] ??= HSFX[name]()); put(fxBus, x, t, v, pan); if (wet) put(fxSend, x, t, v * wet, pan); };
/** a pen writing: little strokes of scratch, a few a second */
function scribble(dur) {
  const x = mono(dur + 0.1); let e = 0, k = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    if (i % 1100 === 0) { k = rand() < 0.75 ? 1 : 0.15; }
    e += ((k * (0.5 + 0.5 * Math.sin(TAU * 11 * t))) - e) * 0.004;
    x[i] = noise() * e * Math.min(1, t / 0.03, (dur - t) / 0.05 + 0.0001);
  }
  return scale(filt(filt(x, "bp", 4200, 0.9), "hp", 1800), 1.6);
}
/** the hall's own timings, worked out the way src/battle/direct.ts does (keep the two the same) */
function hallTimes() {
  const fighter = (side) => tl.fighters.find((f) => f.side === side);
  const writes = [];
  for (const k of tl.poses.filter((q) => q.pose === "write")) {
    const own = tl.plies.filter((p) => !p.flash && fighter(p.color).id === k.who && land(p) < k.t + 1.2).at(-1);
    if (!own) continue;
    const tap = Math.max(k.t, land(own) + 0.28), w0 = tap + 0.42;
    writes.push({ tap, w0, w1: w0 + 0.3 + own.san.length * 0.2, side: fighter(own.color).side });
  }
  return { writes, fb: tl.flashback, clip: tl.clip, resign: tl.fx.find((f) => f.type === "resign"), tap: tl.props?.phone?.tap,
    review: tl.poses.find((q) => q.pose === "review"), phone: tl.poses.find((q) => q.pose === "phone") };
}
function hallEffects() {
  const H = hallTimes(), fill = H.clip?.fill ?? Infinity;
  for (const p of tl.plies) {
    const wet = p.flash ? 0.6 : 0.12, pan = p.color === "w" ? -0.12 : 0.12;
    hcue("pick", p.t0 + 0.2 * (p.t1 - p.t0), 0.5, pan, wet);
    if (p.captured && !p.flash) hcue("take", land(p) - 0.12, 0.6, pan, wet);
    hcue("place", land(p) - 0.005, p.flash ? 0.75 : 0.85, pan, wet);
    if (p.captured && p.flash) cue("shatter", land(p) + 0.01, 0.4, 0, 0.5);
    if (p.badge) cue(p.badge.startsWith("!") ? "brilliant" : "blunder", land(p) + 0.05, 0.55, 0, 0.4);
  }
  for (const w of H.writes) { hcue("clock", w.tap - 0.01, 0.85, w.side === "w" ? -0.1 : 0.1, 0.1); put(fxBus, scribble(w.w1 - w.w0), w.w0, 0.4, -0.05); }
  if (H.review) {
    hcue("paper", H.review.t + 0.25, 0.7, -0.1, 0.1);
    const back = tl.poses.find((q) => q.who === H.review.who && q.t > H.review.t);
    if (back) hcue("paper", back.t + 0.15, 0.45, -0.1, 0.1);
  }
  if (H.fb) { hcue("memIn", H.fb[0] - 1.1 + 0.02, 0.7, 0, 0.5); hcue("memHit", H.fb[0], 0.7, 0, 0.4); hcue("memOut", H.fb[1] - 0.12, 0.6, 0, 0.3); }
  if (H.resign) { hcue("take", H.resign.t, 0.4, 0.1); hcue("topple", H.resign.t + 0.3, 0.9, 0.1, 0.2); }
  if (H.phone) { hcue("creak", H.phone.t + 0.05, 0.5, -0.05); hcue("cloth", H.phone.t + 0.3, 0.55, -0.1); }
  if (H.tap !== undefined) { hcue("tap", H.tap, 0.7); hcue("open", H.tap + 0.08, 0.6, 0, 0.3); }
  if (H.clip) {
    hcue("zoom", fill - 1.0, 0.7, 0, 0.2); hcue("hit", fill, 0.75, 0, 0.25);
    H.clip.parts.slice(1).forEach((q, i, all) => hcue(i === all.length - 1 ? "hit" : "part", q.t - (i === all.length - 1 ? 0 : 0.12), i === all.length - 1 ? 0.55 : 0.5, 0, 0.2));
  }
  // a soft swish on the cuts (the flashback and the phone have their own sounds)
  tl.shots.forEach((s, i) => { if (i && s.t < fill - 1 && !(H.fb && Math.abs(s.t - H.fb[0]) < 0.05) && !(H.fb && Math.abs(s.t - H.fb[1]) < 0.05)) cue("cut", s.t - 0.04, 0.1); });
  // the room: a low hum of air and people being quiet, gone in the flashback and under the app
  const room = bus();
  { let a = 0, b = 0;
    for (let i = 0; i < LEN; i++) {
      const t = i / SR, g = (1 - ramp(t, fill - 0.6, fill)) * (H.fb ? 1 - 0.85 * ramp(t, H.fb[0] - 0.1, H.fb[0]) * (1 - ramp(t, H.fb[1], H.fb[1] + 0.3)) : 1) * ramp(t, 0, 0.3);
      a = a * 0.995 + noise() * 0.005; b = b * 0.97 + noise() * 0.03;
      room.L[i] = (a * 3 + b * 0.25) * g * 0.5; room.R[i] = (a * 3 - b * 0.25) * g * 0.5;
    } }
  // no rumble a phone can't play anyway: the room lives between 150 Hz and the air
  for (const c of ["L", "R"]) { filt(room[c], "hp", 150); filt(room[c], "hp", 150); }
  mixInto(fxBus, room, 1.6);
}

/** a plucked synth note: a bright saw that closes fast */
function pluck(f, dur = 0.35) {
  const x = mono(dur + 0.1); let a = 0, b = rand();
  for (let i = 0; i < x.length; i++) { const t = i / SR; a += f / SR; b += (f * 1.005) / SR; x[i] = (((a % 1) * 2 - 1) + ((b % 1) * 2 - 1)) * 0.5 * Math.exp(-t * 7) * Math.min(1, t / 0.003) * Math.min(1, (dur + 0.1 - t) / 0.05); }
  return filt(x, "lp", (t) => 600 + 5200 * Math.exp(-t * 14));
}
function hallMusic() {
  const H = hallTimes(), fill = H.clip?.fill ?? tl.duration * 0.6;
  const last = H.clip?.parts.at(-1)?.t ?? tl.duration - 3;
  // bars of about 105 bpm, a whole number of them before the screen fills, so the groove starts on a downbeat
  const BAR = fill / Math.max(1, Math.round(fill / 2.3)), STEP = BAR / 16, tb = (b) => b * BAR;
  const near = Math.round(last / BAR) * BAR, END = Math.abs(near - last) < 0.3 ? near : last;
  const fb0 = H.fb?.[0] ?? Infinity, fb1 = H.fb?.[1] ?? Infinity;
  const D = { D2: 73.42, F2: 87.31, A2: 110, Bb1: 58.27, C2: 65.41, F1: 43.65, D1: 36.71, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880 };
  const CH = [[146.83, 174.61, 220, 293.66], [116.54, 146.83, 174.61, 233.08], [174.61, 220, 261.63, 349.23], [130.81, 164.81, 196, 261.63]];
  const ROOT = [D.D1 * 2, D.Bb1, D.F1 * 2, D.C2];
  const drums = bus(), low = bus(), keys = bus(), send = bus(), mem = bus(), free = bus(), kicks = [];
  const sec = (t) => t >= END - 0.01 ? "end" : t >= fill - 0.01 ? "drop" : t >= fb0 - 0.05 && t < fb1 ? "memory" : t >= fill - BAR - 0.01 ? "build" : t >= fb1 ? "tense2" : "tense";
  // the drone under the tense part: D and A, a slow swell
  { const len = Math.min(fill, LEN / SR), x = mono(len); let p1 = 0, p2 = 0, p3 = 0;
    for (let i = 0; i < x.length; i++) { const t = i / SR; p1 += D.D2 / SR; p2 += D.A2 / SR; p3 += (D.D2 * 0.5) / SR;
      x[i] = (Math.sin(TAU * p1) * 0.5 + Math.sin(TAU * p2) * 0.25 + ((p3 % 1) * 2 - 1) * 0.18) * (0.7 + 0.3 * Math.sin(t * 0.9)) * Math.min(1, t / 0.4) * Math.min(1, (len - t) / 0.15); }
    put(free, filt(filt(x, "lp", 520), "hp", 55), 0, 0.55); }
  const motif = [["D5", 0], ["F5", 6], ["E5", 10], ["A4", 14]];
  for (let b = 0; tb(b) < tl.duration; b++) {
    const t0 = tb(b), s = sec(t0 + 0.01);
    if (s === "end") break;
    if (s === "tense" || s === "tense2") {
      // the clock: tick-tock on the eighths (sixteenths once the game is over), a heartbeat on one and the "and" of two
      const every = s === "tense2" ? 1 : 2;
      for (let st = 0; st < 16; st += every) { const t = t0 + st * STEP; if (t >= fb0 - 0.05 && t < fb1) continue; put(drums, knock(st % 4 === 0 ? 2300 : 1800, 120), t, (st % 4 === 0 ? 0.22 : 0.13) * (s === "tense2" ? 1.1 : 1), st % 2 ? 0.3 : -0.3); }
      for (const [st, g] of [[0, 0.9], [3, 0.55]]) { const t = t0 + st * STEP; if (t >= fb0 - 0.05 && t < fb1) continue; put(low, thud(78, 38, 0.32), t, g * 0.8); }
      for (const [n, st] of motif) { const t = t0 + st * STEP; if (b % 2 || (t >= fb0 - 0.05 && t < fb1)) continue; const x = filt(bell(D[n], 1.6), "lp", 2600); put(keys, x, t, 0.12, 0.1); put(send, x, t, 0.14); }
    }
    if (s === "memory") {
      // the memory: the motif slowed, dark, drowned in the room; a wobbling pad
      for (const [n, st] of motif) { const x = filt(bell(D[n] / 2, 2.4), "lp", 1100); put(mem, x, t0 + st * STEP * 1.5, 0.16); }
    }
    if (s === "build") {
      put(free, scale(riser(BAR), 0.8), t0, 0.5);
      put(free, reverseCymbal(Math.min(1.4, BAR)), fill - Math.min(1.4, BAR), 0.4);
      for (let st = 0; st < 16; st += st < 8 ? 2 : 1) put(drums, clap(), t0 + st * STEP, 0.08 + 0.32 * (st / 15), 0.1 * Math.sin(st));
      for (let st = 0; st < 16; st += 4) put(low, thud(78, 38, 0.32), t0 + st * STEP, 0.6 + 0.3 * (st / 12));
    }
    if (s === "drop") {
      const c = (b - Math.round(fill / BAR)) % 4;
      for (const st of [0, 3, 8, 10]) { const t = t0 + st * STEP; if (t >= END - 0.01) continue; put(drums, kick(st === 0 ? 1.3 : 1), t, st === 0 ? 0.95 : 0.75); kicks.push(t); }
      for (const st of [4, 12]) { const t = t0 + st * STEP; if (t < END - 0.01) { put(drums, clap(), t, 0.5); put(send, clap(), t, 0.3); } }
      for (let st = 0; st < 16; st += 2) { const t = t0 + st * STEP; if (t < END - 0.01) put(drums, hat(st % 4 === 2), t, st % 4 === 2 ? 0.14 : 0.2, 0.3); }
      for (const [st, len] of [[0, 3], [3, 2], [8, 2], [10, 5]]) { const t = t0 + st * STEP; if (t < END - 0.01) put(low, bass(ROOT[c], len * STEP, 2.0), t, 0.7); }
      for (let st = 0; st < 16; st++) { const t = t0 + st * STEP; if (t >= END - 0.01) continue; const n = CH[c][[0, 1, 2, 3, 2, 1][st % 6]] * 2, x = pluck(n, STEP * 1.6); put(keys, x, t, st % 4 === 0 ? 0.2 : 0.13, st % 2 ? 0.25 : -0.25); put(send, x, t, 0.12); }
      put(keys, pad(CH[c], BAR + 0.2, 1500), t0, 0.12);
    }
  }
  // the memory's pad, under the whole flashback
  if (Number.isFinite(fb0)) { const len = fb1 - fb0 + 0.6, x = pad([146.83 * 0.99, 174.61 * 1.01, 220, 261.63], len, 700); for (let i = 0; i < x.length; i++) x[i] *= 1 + 0.15 * Math.sin(TAU * 5.5 * i / SR); put(mem, x, fb0 - 0.1, 0.3); }
  // the end: one hit as the logo lands, then a chord that rings out
  put(drums, kick(1.5), END, 0.9); put(drums, crash(2.4), END, 0.35); put(low, bass(D.D1 * 2, 1.4, 2.4), END, 0.8);
  put(free, pad(CH[0], Math.max(1, tl.duration - END + 0.2), 1600), END, 0.2); put(keys, pluck(CH[0][3] * 2, 0.8), END, 0.25); put(send, pluck(CH[0][3] * 2, 0.8), END, 0.4);
  kicks.sort((a, b) => a - b);
  { let k = 0; scaleBy(keys, (i) => { const t = i / SR; while (k + 1 < kicks.length && kicks[k + 1] <= t) k++; const d = kicks.length && kicks[k] <= t ? t - kicks[k] : 9; return 1 - 0.35 * Math.exp(-d / 0.09); }); }
  // the tense part sits low; the groove opens up when the app takes the screen
  for (const b of [drums, low, keys, free]) scaleBy(b, (i) => { const t = i / SR; return t < fill - BAR ? 0.6 : 1; });
  const music = bus();
  mixInto(music, drums); mixInto(music, low); mixInto(music, keys); mixInto(music, free);
  mixInto(music, reverb(send, 0.8, 0.3), 1.0);
  mixInto(music, reverb(mem, 0.9, 0.2), 2.2); mixInto(music, mem, 0.5);
  scaleBy(music, (i) => ramp(i / SR, 0, 0.05) * (1 - ramp(i / SR, tl.duration - 0.8, tl.duration)));
  return { music, HUSH: undefined, D0: undefined, info: `hall: ${(240 / BAR).toFixed(1)} bpm, bar ${BAR.toFixed(3)} s; the groove from ${fill.toFixed(2)} s, the end hit ${END.toFixed(2)} s` };
}

if (HALL) hallEffects();
else {
for (const p of tl.plies) {
  cue("lift", p.t0 - 0.02, 0.35, p.color === "w" ? -0.2 : 0.2);
  cue(p.mate ? "mate" : "slam", land(p) - 0.01, p.mate ? 1 : 0.6, 0, p.mate ? 0.5 : 0.15);
  if (p.captured) cue("shatter", land(p) + 0.01, 0.55, 0, 0.2);
  if (p.badge) cue(p.badge.startsWith("!") ? "brilliant" : "blunder", land(p) + 0.05, 0.5, 0, 0.3);
}
tl.shots.forEach((s, i) => { if (i) cue("cut", s.t - 0.04, 0.16); });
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
if (tl.ask) cue("swoosh", tl.ask.t - 0.06, 0.45); // the comment sticker pops in
}
// the gags' own sounds, in either set (scripts/gags.mjs: made from code, in time with their stickers)
for (const f of tl.fx) if (f.type === "gag") { put(fxBus, gagSound(f.icon), f.t, 1); put(fxSend, gagSound(f.icon), f.t, 0.15); }

// ------------------------------------------------------------------ the music (the park: an original phonk-style beat)
function parkMusic() {
const fxAt = (type) => tl.fx.find((f) => f.type === type)?.t;
const mate = tl.plies.find((p) => p.mate);
const D0 = tl.domain?.[0] ?? fxAt("domain"), D1 = tl.domain?.[1] ?? fxAt("undomain"), M = mate ? land(mate) : undefined, POWER = fxAt("power");
// the beat ends with a hit as the last word ends; only the hit's tail and a pad ring on into the loop
const END = Math.min(tl.beats.at(-1).t1 + 0.04, tl.duration - 0.2);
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
// the last hit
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
  return { music, HUSH, D0, info: `beat: ${(240 / BAR).toFixed(1)} bpm, bar ${BAR.toFixed(3)} s from ${O.toFixed(3)} s${D0 !== undefined ? `; drop ${D0.toFixed(2)} s` : ""}${M !== undefined ? `, mate ${M.toFixed(2)} s` : ""}` };
}
const score = HALL ? hallMusic() : parkMusic();
const { music, HUSH, D0 } = score;

// ------------------------------------------------------------------ or the owner's own track
// battles/<id>.json "sound": { "file": "own-music/track.mp3", "start": 6.5 } puts a file the owner has the rights to
// under the reel instead of the beat, from its second `start` at the reel's first frame. Or "drop": 61.4 instead of
// "start": that second of the track lands on the domain's drop. "gain" sets its level (1 = as loud as the beat).
// It dips through the hush before the domain and plays on to the end. Nobody downloads songs for this: the owner
// adds the file (own-music/ is ignored by git, so it never reaches the repository).
const own = JSON.parse(readFileSync(`battles/${id}.json`, "utf8")).sound ?? {};
if (own.file) {
  if (!existsSync(own.file)) throw new Error(`${own.file} isn't there: put the track in own-music/ or remove "file" from "sound"`);
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", own.file, "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
  if (r.status || !r.stdout?.length) throw new Error(`ffmpeg couldn't read ${own.file}`);
  const f = new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length));
  const shift = Math.round((own.start !== undefined ? -own.start : (D0 ?? 0) - (own.drop ?? 0)) * SR), frames = f.length / 2;
  const fadeIn = shift < 0 ? 0.3 : 0.03; // the song plays on to the end and fades out quickly with the video
  for (let i = 0; i < LEN; i++) {
    const j = i - shift, t = i / SR;
    const g = j < 0 || j >= frames ? 0 : ramp(t, 0, fadeIn) * (HUSH !== undefined && t >= HUSH && t < D0 ? 0.3 : 1) * (1 - ramp(t, tl.duration - 0.8, tl.duration));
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
console.log(score.info);
finish(mix, "out/mix-raw.wav", `public/${id}/mix.wav`);
finish(dry, "out/mix-dry-raw.wav", `public/${id}/mix-dry.wav`);
finish(music, "out/music-raw.wav", `public/music/${id}.wav`);
