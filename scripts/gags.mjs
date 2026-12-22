// The gags, for the scripts: their sounds, and the rules on where they go. The stickers are drawn by src/Gag.tsx; the
// list of gags and how long each stays on screen is src/gags.json (both sides read it).
// The sounds are little cartoon effects (a stink, a sizzle, a skull's rattle …) made from code. Nothing is downloaded or
// generated online: they cost nothing and come out the same on every computer.
//   import { gagSound } from "./gags.mjs"   one gag's sound, mono at 48 kHz (scripts/battle-audio.mjs mixes it in)
//   node scripts/gags.mjs                    writes public/gags/<name>.wav for the coach and duel videos
//                                            (scripts/render.mjs runs it; the files are only rewritten when this file changes)
// Each sound starts on its first sample, the moment its sticker pops, and keeps time with the sticker's animation
// (src/Gag.tsx): the fly circles at 1.6 turns a second, the eyes glance at 0.06 s and 0.46 s, the salt shakes three times.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** every gag and how long it stays on screen (seconds) */
export const LIFE = JSON.parse(readFileSync(new URL("../src/gags.json", import.meta.url), "utf8"));
export const GAGS = Object.keys(LIFE);
const SR = 48000, TAU = Math.PI * 2;

// every sound has its own random numbers, so one gag never changes another (or anything else in a mix)
function rng(seed) {
  let s = seed | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mono = (sec) => new Float32Array(Math.ceil(sec * SR));
/** mix src into dst at a time (seconds), with a gain */
const add = (dst, src, at = 0, g = 1) => { const j0 = Math.round(at * SR); for (let i = 0; i < src.length && j0 + i < dst.length; i++) dst[j0 + i] += src[i] * g; return dst; };
class Biquad {
  constructor(type, f, q) { this.type = type; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f, q); }
  set(f, q) {
    const w = (TAU * clamp(f, 10, SR * 0.45)) / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
    const [b0, b1, b2] = this.type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : this.type === "hp" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - a) / a0;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
/** filter in place; the cutoff may follow the time (a function of seconds) */
function filt(x, type, f, q = 0.707) {
  const moving = typeof f === "function", b = new Biquad(type, moving ? f(0) : f, q);
  for (let i = 0; i < x.length; i++) { if (moving && i % 32 === 0) b.set(f(i / SR), q); x[i] = b.run(x[i]); }
  return x;
}
/** a short burst of noise through a band: a click, a crackle, a grain */
function click(r, len, f, q, decay) {
  const y = mono(len);
  for (let i = 0; i < y.length; i++) y[i] = (r() * 2 - 1) * Math.exp(-(i / SR) * decay);
  return filt(y, "bp", f, q);
}

const MAKE = {
  /** a wet little "blorp", then a fly circling the smell */
  stink: () => {
    const r = rng(11), x = mono(1.45);
    let ph = 0;
    for (let i = 0; i < 0.26 * SR; i++) {
      const t = i / SR, f = 170 * 0.42 ** (t / 0.24) * (1 + 0.14 * Math.sin(TAU * 27 * t));
      ph += f / SR;
      x[i] += Math.tanh(Math.sin(TAU * ph) * 2.2) * Math.min(1, t / 0.006) * (1 - t / 0.26) ** 1.5 * 0.8;
    }
    const fly = mono(1.3);
    let fp = 0;
    for (let i = 0; i < fly.length; i++) {
      const t = i / SR, f = 205 * (1 + 0.05 * Math.sin(TAU * 1.6 * t) + 0.025 * Math.sin(TAU * 9.3 * t + 1));
      fp += f / SR;
      const near = 0.55 + 0.45 * Math.sin(TAU * 1.6 * t + 0.6); // louder as it comes round the front
      fly[i] = ((fp % 1) * 2 - 1 + (r() * 2 - 1) * 0.15) * clamp(t / 0.15) * clamp((1.3 - t) / 0.35) * near;
    }
    filt(filt(fly, "bp", 1200, 0.6), "hp", 350);
    return add(x, fly, 0.12, 0.9);
  },
  /** fat in a hot pan: a hiss with an uneven grain, and pops, thickest at first */
  sizzle: () => {
    const r = rng(23), x = mono(1.4);
    let grain = 1, want = 1;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      if (i % 240 === 0) want = 0.45 + 0.55 * r();
      grain += (want - grain) * 0.02;
      x[i] = (r() * 2 - 1) * grain * Math.min(1, t / 0.015) * (0.45 + 0.55 * Math.exp(-t * 9)) * clamp((1.4 - t) / 0.45);
    }
    filt(filt(x, "hp", 3200), "lp", 10000);
    for (let k = 0; k < 70; k++) add(x, click(r, 0.006, 2200 + 4500 * r(), 1.4, 900), 1.2 * r() ** 1.6, (0.5 + 0.8 * r()) * 3);
    return x;
  },
  /** bones rattling: a run of dry clicks, each with a hollow knock */
  skull: () => {
    const r = rng(37), x = mono(0.6);
    [0, 0.05, 0.092, 0.13, 0.163, 0.192, 0.218].forEach((at, k) => {
      add(x, click(r, 0.05, 1500 + 900 * r(), 5, 260), at, 3 * 0.8 ** k);
      const f = 720 + 160 * r(), tok = mono(0.05);
      for (let i = 0; i < tok.length; i++) { const t = i / SR; tok[i] = Math.sin(TAU * f * t) * Math.exp(-t * 70); }
      add(x, tok, at, 0.35 * 0.8 ** k);
    });
    return x;
  },
  /** a flame catching: a rising whoosh, a low roar, crackles */
  fire: () => {
    const r = rng(41), x = mono(1.25);
    const w = mono(0.55);
    for (let i = 0; i < w.length; i++) w[i] = (r() * 2 - 1) * Math.sin(Math.PI * (i / w.length) ** 0.6) ** 2;
    add(x, filt(w, "bp", (t) => 250 * 10 ** (t / 0.55), 0.9), 0, 1.8);
    const roar = mono(1.15);
    for (let i = 0; i < roar.length; i++) { const t = i / SR; roar[i] = (r() * 2 - 1) * Math.min(1, t / 0.08) * Math.exp(-t * 2.2); }
    add(x, filt(filt(roar, "lp", 260), "lp", 260), 0.05, 2.2);
    for (let k = 0; k < 26; k++) add(x, click(r, 0.02, 1400 + 2400 * r(), 2, 400), 0.15 + 0.95 * r(), 0.6 + 0.8 * r());
    return x;
  },
  /** two soft blips, one for each glance */
  eyes: () => {
    const x = mono(0.7);
    for (const [at, f0, f1] of [[0.06, 640, 1040], [0.46, 700, 1150]]) {
      const y = mono(0.16);
      let ph = 0;
      for (let i = 0; i < y.length; i++) {
        const t = i / SR, f = f0 + (f1 - f0) * Math.min(1, t / 0.06);
        ph += f / SR;
        y[i] = (Math.sin(TAU * ph) + 0.18 * Math.sin(2 * TAU * ph)) * Math.min(1, t / 0.004) * Math.exp(-t * 28);
      }
      add(x, y, at);
    }
    return x;
  },
  /** a salt shaker, shaken three times */
  salt: () => {
    const r = rng(53), x = mono(0.62);
    for (const at of [0, 0.16, 0.32]) {
      const y = mono(0.09);
      for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (r() < 0.25 ? r() * 2 - 1 : 0) * Math.min(1, t / 0.006) * Math.exp(-t * 38); }
      add(x, filt(filt(y, "bp", 6200, 1.1), "hp", 2800), at, 1.4);
    }
    return x;
  },
  /** one drop: a quick rising plink */
  sweat: () => {
    const x = mono(0.45);
    let ph = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR, f = 1150 + 1300 * (1 - Math.exp(-t * 45));
      ph += f / SR;
      x[i] = (Math.sin(TAU * ph) + 0.25 * Math.sin(TAU * ph * 2.02)) * Math.min(1, t / 0.003) * Math.exp(-t * 16);
    }
    return x;
  },
};
// each sound's level after its peak is set to 0.9: about -24 LUFS each, so they sound about as loud as each other
// (measured with ffmpeg's ebur128; the skull's clicks are short, so it stays at its peak)
const LEVEL = { stink: 0.45, sizzle: 0.66, skull: 1, fire: 0.5, eyes: 0.52, salt: 0.71, sweat: 0.43 };
for (const n of GAGS) if (!MAKE[n] || !LEVEL[n]) throw new Error(`src/gags.json lists "${n}", but scripts/gags.mjs has no sound for it`);

const made = {};
/** a gag's sound: mono, 48 kHz, its peak at 0.9 times its LEVEL */
export function gagSound(name) {
  if (made[name]) return made[name];
  if (!MAKE[name]) throw new Error(`no gag called "${name}" (there are: ${GAGS.join(", ")})`);
  const x = MAKE[name]();
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = (0.9 / peak) * Math.min(1, LEVEL[name]);
  // a 3 ms fade at each end, so nothing clicks
  const fade = Math.round(0.003 * SR);
  for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, i / fade, (x.length - 1 - i) / fade);
  return (made[name] = x);
}

/** The rules both formats keep, checked by the builds: a few gags, one at a time, never on a square whose piece is
 *  wearing a badge, and gone before `end` (when the comment sticker pops, near the end). `badges`: { san, badge, on, t0, t1 } (the square, and when it shows). */
export function checkGags(gags, badges, end, fail) {
  const all = [...gags].sort((a, b) => a.t - b.t), where = (g) => `the ${g.icon} gag (beat ${g.beat})`;
  if (all.length > 4) fail(`${all.length} gags: 4 at most. They're for the big moments; more and they stop being funny`);
  all.forEach((g, k) => {
    const prev = all[k - 1];
    if (prev && g.t < prev.t + LIFE[prev.icon]) fail(`${where(prev)} is still on screen when ${where(g)} starts: one at a time (${LIFE[prev.icon]} s apart at least)`);
    if (g.t + LIFE[g.icon] > end) fail(`${where(g)} is still on screen when the comment sticker pops at the end: give it an earlier beat`);
    if (g.on) for (const b of badges) if (b.on === g.on && g.t < b.t1 && g.t + LIFE[g.icon] > b.t0)
      fail(`${where(g)} sits on ${g.on} while ${b.san} wears its ${b.badge} badge there: the two would cover each other, so pick one (or another square)`);
  });
}

function writeWav(path, x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(clamp(x[i], -1, 1) * 32767), 44 + i * 2);
  writeFileSync(path, b);
}

/** public/gags/<name>.wav for every gag, rewritten only when this file or the list of gags has changed */
export function writeGagFiles(dir = "public/gags") {
  const version = createHash("sha1").update(readFileSync(fileURLToPath(import.meta.url))).update(JSON.stringify(GAGS)).digest("hex").slice(0, 12);
  const stamp = `${dir}/version.txt`;
  if (existsSync(stamp) && readFileSync(stamp, "utf8").trim() === version && GAGS.every((n) => existsSync(`${dir}/${n}.wav`))) return false;
  mkdirSync(dir, { recursive: true });
  for (const n of GAGS) writeWav(`${dir}/${n}.wav`, gagSound(n));
  writeFileSync(stamp, version + "\n");
  return true;
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === resolve(fileURLToPath(import.meta.url)).toLowerCase()) {
  console.log(writeGagFiles() ? `gag sounds: public/gags/ (${GAGS.join(", ")})` : "gag sounds: up to date");
}
