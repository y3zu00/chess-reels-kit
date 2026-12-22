// The background music, played by us to fit one video: node scripts/music-turca.mjs <id> [out.wav]
// Mozart's Rondo alla Turca (Piano Sonata in A, K. 331, 3rd movement, 1783; public domain). The notes are the Mutopia Project
// edition (no. 108, Mutopia-2015/08/13-108, typeset by Rune Zedeler and Chris Sawer from an IMSLP source, placed in the public
// domain), parsed from its MIDI into the strings below; its one trill (bar 7 of the second A-minor strain), which that MIDI
// leaves out, is played as the score marks it. Solo piano from MuseScore's MIT soundfont. The A-minor theme and the A-major
// march speed up gently and land the march's closing chord exactly on the word "checkmate", then the theme tiptoes back
// under the last lines and ends on a soft chord under the comment sticker (with no mate, the march's chord is the ending, there).
// Which strains play, and how fast, is worked out from the timeline: see PLANS and TAILS. A third argument writes the wav there, with its .mid and
// -raw.wav beside it, instead of public/music/ and out/ (to try it without touching the video's music).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const id = process.argv[2];
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("the id is lowercase letters, numbers and dashes, like queen-blunder");
const tl = JSON.parse(readFileSync(`src/data/${id}.json`, "utf8"));
const out = process.argv[3] ?? `public/music/${id}.wav`, stem = process.argv[3] ? out.replace(/\.wav$/i, "") : `out/${id}-music`;
const mate = tl.moves.find((m) => m.mate), said = mate && tl.beats[mate.beat].words.find((w) => w.key.startsWith("checkmate"));
const END = tl.duration - 1.15, T = mate ? Math.max(mate.t1, said?.t0 ?? 0) : END;
const JANISSARY = true; // a soft bass drum and cymbal under the checkmate chord, like the "Turkish" stop on pianos of Mozart's day

// Each strain is 16 quarter beats, from its upbeat to its last note on beat 15: [right hand, left hand], each note
// "onset:notes:length" in sixteenths from the upbeat; "g" = grace notes leading into that onset, "t" = trill.
const S = {
  a: ["0:B4:1 1:A4:1 2:G#4:1 3:A4:1 4:C5:2 8:D5:1 9:C5:1 10:B4:1 11:C5:1 12:E5:2 16:F5:1 17:E5:1 18:D#5:1 19:E5:1 20:B5:1 21:A5:1 22:G#5:1 23:A5:1 24:B5:1 25:A5:1 26:G#5:1 27:A5:1 28:C6:4 32:A5:2 34:C6:2 36:G5,A5:g 36:B5:2 38:F#5,A5:2 40:E5,G5:2 42:F#5,A5:2 44:G5,A5:g 44:B5:2 46:F#5,A5:2 48:E5,G5:2 50:F#5,A5:2 52:G5,A5:g 52:B5:2 54:F#5,A5:2 56:E5,G5:2 58:D#5,F#5:2 60:E5:4",
    "4:A3:2 6:C4,E4:2 8:C4,E4:2 10:C4,E4:2 12:A3:2 14:C4,E4:2 16:C4,E4:2 18:C4,E4:2 20:A3:2 22:C4,E4:2 24:A3:2 26:C4,E4:2 28:A3:2 30:C4,E4:2 32:C4,E4:2 34:C4,E4:2 36:E3:2 38:B3,E4:2 40:B3,E4:2 42:B3,E4:2 44:E3:2 46:B3,E4:2 48:B3,E4:2 50:B3,E4:2 52:E3:2 54:B3,E4:2 56:B2:2 58:B3:2 60:E3:4"],
  b: ["0:C5,E5:2 2:D5,F5:2 4:E5,G5:2 6:E5,G5:2 8:A5:1 9:G5:1 10:F5:1 11:E5:1 12:B4:2 12:D5:4 14:G4:2 16:C5,E5:2 18:D5,F5:2 20:E5,G5:2 22:E5,G5:2 24:A5:1 25:G5:1 26:F5:1 27:E5:1 28:B4,D5:4 32:A4,C5:2 34:B4,D5:2 36:C5,E5:2 38:C5,E5:2 40:F5:1 41:E5:1 42:D5:1 43:C5:1 44:G#4:2 44:B4:4 46:E4:2 48:A4,C5:2 50:B4,D5:2 52:C5,E5:2 54:C5,E5:2 56:F5:1 57:E5:1 58:D5:1 59:C5:1 60:G#4,B4:4",
    "4:C3:2 6:C4:2 8:E3:2 10:E4:2 12:G3:4 20:C3:2 22:C4:2 24:E3:2 26:E4:2 28:G3:4 36:A2:2 38:A3:2 40:C3:2 42:C4:2 44:E3:4 52:A2:2 54:A3:2 56:C3:2 58:C4:2 60:E3:4"],
  aa: ["0:B4:1 1:A4:1 2:G#4:1 3:A4:1 4:C5:2 8:D5:1 9:C5:1 10:B4:1 11:C5:1 12:E5:2 16:F5:1 17:E5:1 18:D#5:1 19:E5:1 20:B5:1 21:A5:1 22:G#5:1 23:A5:1 24:B5:1 25:A5:1 26:G#5:1 27:A5:1 28:C6:2 32:A5:2 34:B5:2 36:C6:2 38:B5:2 40:A5:2 42:G#5:2 44:A5:2 46:E5:2 48:F5:2 50:D5:2 52:C5:4 56:B4:3t 59:A4:0.5 59.5:B4:0.5 60:A4:4",
    "4:A3:2 6:C4,E4:2 8:C4,E4:2 10:C4,E4:2 12:A3:2 14:C4,E4:2 16:C4,E4:2 18:C4,E4:2 20:A3:2 22:C4,E4:2 24:A3:2 26:C4,E4:2 28:F3:2 30:A3,D#4:2 32:A3,D#4:2 34:A3,D#4:2 36:E3:2 38:A3,E4:2 40:D3:2 42:F3,B3:2 44:C3:2 46:E3,A3:2 48:D3:2 50:F3,B3:2 52:E3,A3:2 54:E3,A3:2 56:E3,G#3:2 58:E3,G#3:2 60:A2,A3:4"],
  c: ["0:A4,A5:2 2:B4,B5:2 4:C#5,C#6:4 8:A4,A5:2 10:B4,B5:2 12:C#5,C#6:2 14:B4,B5:2 16:A4,A5:2 18:G#4,G#5:2 20:F#4,F#5:2 22:G#4,G#5:2 24:A4,A5:2 26:B4,B5:2 28:G#4,G#5:2 30:E4,E5:2 32:A4,A5:2 34:B4,B5:2 36:C#5,C#6:4 40:A4,A5:2 42:B4,B5:2 44:C#5,C#6:2 46:B4,B5:2 48:A4,A5:2 50:G#4,G#5:2 52:F#4,F#5:2 54:B4,B5:2 56:G#4,G#5:2 58:E4,E5:2 60:A4,A5:4",
    "4:A2,C#3,E3:g 4:A3:2 6:A3:2 8:A3:2 10:A3:2 12:A2,C#3,E3:g 12:A3:2 14:A3:2 16:A3:2 18:A3:2 20:D2,F#2,A2:g 20:D3:2 22:D3:2 24:D#2,F#2,A2:g 24:D#3:2 26:D#3:2 28:E2,G#2,B2:g 28:E3:2 30:E3:2 32:E3:2 34:E3:2 36:A2,C#3,E3:g 36:A3:2 38:A3:2 40:A3:2 42:A3:2 44:A2,C#3,E3:g 44:A3:2 46:A3:2 48:A3:2 50:A3:2 52:D2,F#2,A2:g 52:D3:2 54:D3:2 56:E2,G#2,B2:g 56:E3:2 58:E3:2 60:A2:4"],
  // the march again with the right hand in broken octaves, as the score's last return of it (bar 89 on)
  co: ["0:A4:1 1:A5:1 2:B4:1 3:B5:1 4:C#5:1 5:C#6:1 8:A4:1 9:A5:1 10:B4:1 11:B5:1 12:C#5:1 13:C#6:1 14:B4:1 15:B5:1 16:A4:1 17:A5:1 18:G#4:1 19:G#5:1 20:F#4:1 21:F#5:1 22:G#4:1 23:G#5:1 24:A4:1 25:A5:1 26:B4:1 27:B5:1 28:G#4:1 29:G#5:1 30:E4:1 31:E5:1 32:A4:1 33:A5:1 34:B4:1 35:B5:1 36:C#5:1 37:C#6:1 40:A4:1 41:A5:1 42:B4:1 43:B5:1 44:C#5:1 45:C#6:1 46:B4:1 47:B5:1 48:A4:1 49:A5:1 50:G#4:1 51:G#5:1 52:F#4:1 53:F#5:1 54:B4:1 55:B5:1 56:G#4:1 57:G#5:1 58:E4:1 59:E5:1 60:A4,A5:4",
    "4:A2,C#3,E3:g 4:A3:2 6:A3:2 8:A3:2 10:A3:2 12:A2,C#3,E3:g 12:A3:2 14:A3:2 16:A3:2 18:A3:2 20:D2,F#2,A2:g 20:D3:2 22:D3:2 24:D#2,F#2,A2:g 24:D#3:2 26:D#3:2 28:E2,G#2,B2:g 28:E3:2 30:E3:2 32:E3:2 34:E3:2 36:A2,C#3,E3:g 36:A3:2 38:A3:2 40:A3:2 42:A3:2 44:A2,C#3,E3:g 44:A3:2 46:A3:2 48:A3:2 50:A3:2 52:D2,F#2,A2:g 52:D3:2 54:D3:2 56:E2,G#2,B2:g 56:E3:2 58:E3:2 60:A2:4"],
};
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, pitch = (n) => 12 * (+n.at(-1) + 1) + PC[n[0]] + (n[1] === "#" ? 1 : 0);
const parse = (s) => s.split(" ").map((tok) => { const [on, ns, len] = tok.split(":"); return { on: on / 4, ps: ns.split(",").map(pitch), len: parseFloat(len) / 4, grace: len === "g", trill: len.endsWith("t") }; });
const NOTES = Object.fromEntries(Object.entries(S).map(([k, hands]) => [k, hands.map(parse)]));
for (const [k, hands] of Object.entries(NOTES)) for (const h of hands) if (h.some((it) => !(it.on >= 0 && it.on < 16) || it.ps.some(isNaN))) throw new Error(`strain ${k} has a bad note`);
if (NOTES.a[0].slice(0, 5).map((it) => it.ps[0]).join() !== "71,69,68,69,72") throw new Error("the theme should open B4 A4 G#4 A4 C5");

const ev = []; // [seconds, bytes]
const note = (ch, n, t, d, v) => { ev.push([t, [0x90 | ch, n, Math.max(1, Math.min(127, Math.round(v)))]], [t + d, [0x80 | ch, n, 0]]); };
const PROG = { 0: 0, 1: 0 }, PAN = { 0: 70, 1: 58 }; // right hand, left hand: both the grand piano
for (const ch in PROG) ev.push([0, [0xc0 | ch, PROG[ch]]], [0, [0xb0 | ch, 10, PAN[ch]]], [0, [0xb0 | ch, 7, 100]], [0, [0xb0 | ch, 91, 40]]);

// play the kept beat ranges ([from, to), back to back) of a strain from beat x0 of a clock (beats to seconds), at loudness v growing by cresc
function strain(name, x0, clock, v, { cresc = 0, keep = [[0, 16]] } = {}) {
  const total = keep.reduce((s, [a, b]) => s + b - a, 0), march = name === "c" || name === "co";
  NOTES[name].forEach((list, ch) => list.forEach((it) => {
    let x = null, o = 0;
    for (const [a, b] of keep) { if (it.on >= a && it.on < b) x = x0 + o + it.on - a; o += b - a; }
    if (x === null) return;
    const t = clock(x), span = (k) => clock(x + k) - t; // seconds for k beats from here
    const vv = v + (cresc * (x - x0)) / total + (it.on % 2 === 1 ? 7 : it.on % 1 === 0 ? 3 : 0); // beat 0 is the upbeat, so bars start on odd beats
    if (it.grace) { // quick graces just before the beat; the left hand's rolled ones hold under their note like a spread chord
      const gap = Math.min(0.035, span(0.25) * 0.3);
      it.ps.forEach((p, j) => { const tg = t - (it.ps.length - j) * gap; note(ch, p, tg, ch ? t - tg + span(0.5) * 0.6 : gap * 0.9, vv - (ch ? 6 : 8)); });
    } else if (it.trill) { // from the note above (C over B, as the key has it), in thirty-seconds
      for (let j = 0; j < it.len * 8; j++) note(ch, it.ps[0] + (j % 2 ? 0 : 1), clock(x + j / 8), (clock(x + (j + 1) / 8) - clock(x + j / 8)) * 0.95, vv - (j ? 4 : 0));
    } else {
      const d = span(it.len) * (it.len <= 0.25 ? 0.95 : it.len <= 0.5 ? (ch ? 0.6 : 0.55) : 0.88); // slurred sixteenths, staccato eighths
      const top = Math.max(...it.ps), low = Math.min(...it.ps), down = it.on % 2 === 1;
      it.ps.forEach((p) => note(ch, p, t, d, vv + (ch ? (march ? -4 : -9) + (p === low && down ? 5 : 0) : (p === top ? 4 : -4) + (it.len >= 1 ? 4 : 0))));
    }
  }));
}
const chord = (ns, t, len, v) => ns.forEach((p) => note(p < 60 ? 1 : 0, p, t, len, v - (p < 45 ? 10 : p < 69 ? 6 : 0)));
const BIG = [33, 45, 49, 52, 57, 69, 73, 76, 81], SOFT = [45, 52, 57, 61, 64, 69]; // BIG: the piece's own last chord over a low A

// the arrangement: as much of the score's order as fits, gently speeding up, the march's last chord on the checkmate.
// A strain is a name (all of it) or [name, beat ranges to play]; cuts fall on the score's bar lines.
const N = 126; // the score's Allegretto, quarter notes a minute
const A = ["a", "a", "b", "aa", "b", "aa"], OPEN = ["a", [[0, 8]]], HALF = ["c", [[8, 16]]]; // OPEN: the theme up to its high C, HALF: the march's second phrase
const PLANS = [[HALF], ["c"], [OPEN, "c"], ["a", "c"], ["a", "c", "co"], ["a", "a", "c", "co"], ["a", "b", "aa", "c", "co"], ["a", "a", "b", "aa", "c", "co"], [...A, "c"], [...A, "c", "co"],
  [...A, "c", "a", "co"], [...A, "c", "c", "a", "co"], [...A, "c", "c", "a", "c", "co"], [...A, "c", "c", "a", "a", "c", "co"], [...A, "c", "c", "a", "a", "b", "aa", "c", "co"], [...A, "c", "c", ...A, "c", "co"]]
  .map((p) => p.map((s) => (typeof s === "string" ? [s, [[0, 16]]] : s)));
const len = (keep) => keep.reduce((t, [a, b]) => t + b - a, 0), label = (segs) => segs.map(([s, keep]) => (len(keep) === 16 ? s : `${s}(${keep.map((r) => r.join("-"))})`)).join(" ");
const fits = PLANS.map((plan) => ({ plan, n: plan.reduce((t, [, keep]) => t + len(keep), 0) - 1 })).map((f) => ({ ...f, avg: (60 * f.n) / T })).filter((f) => f.avg >= 0.8 * N && f.avg <= 1.35 * N);
if (!fits.length) throw new Error(`no arrangement fits ${T.toFixed(2)}s between 0.8x and 1.35x of Allegretto`);
const { plan, n, avg } = fits.sort((p, q) => Math.abs(Math.log(p.avg / N)) - Math.abs(Math.log(q.avg / N)))[0]; // closest to the score's tempo on average
let r = 1.2; // last tempo over first, eased toward 1 if 1.2 would leave 0.8x..1.35x
const from = (r) => (r > 1.0001 ? (avg * Math.log(r)) / (r - 1) : avg);
while (r > 1.0001 && (from(r) < 0.8 * N || r * from(r) > 1.35 * N)) r -= 0.01;
const b0 = from(r), b1 = r > 1.0001 ? r * b0 : b0, k = (b1 - b0) / n;
const time = (x) => (Math.abs(k) < 1e-9 ? (60 * x) / b0 : (60 / k) * Math.log((b0 + k * x) / b0));
let x0 = 0;
plan.forEach(([s, keep], i) => { // the last strain stops before its final note: the big chord takes that beat
  const f = i / Math.max(1, plan.length - 1), last = i === plan.length - 1;
  strain(s, x0, time, s === "co" ? 94 : s === "c" ? 86 + 6 * f : 56 + 20 * f, { cresc: last ? 10 : 0, keep: last ? [...keep.slice(0, -1), [keep.at(-1)[0], keep.at(-1)[1] - 1]] : keep });
  x0 += len(keep);
});
if (mate) {
  chord(BIG, T, 1.05, 116);
  if (JANISSARY) { note(9, 36, T, 0.4, 84); note(9, 49, T, 1.5, 60); }
} else chord(BIG, T, 0.9, 104); // no mate: the march's last chord is the ending, under the sticker

// after the mate: a pause, then the A-minor theme again, softly, slowing into one soft chord under the comment sticker
let ending = "no ending";
if (mate) {
  // it closes with the second strain's cadence ("aa", its last note left to the last chord), whole or with bars left out
  // (always its upbeat and its last bar), after the theme or more of the first section when there's time; longest first
  const a = ["a", [[0, 16]]], b = ["b", [[0, 16]]], aa = (...keep) => ["aa", keep];
  const CLOSES = [aa([0, 15]), aa([0, 5], [7, 15]), aa([0, 5], [9, 15]), aa([0, 5], [11, 15]), aa([0, 5], [13, 15]), aa([0, 3], [13, 15]), aa([0, 1], [13, 15])];
  const TAILS = [[a, a, b, CLOSES[0]], [a, b, CLOSES[0]], ...CLOSES.map((c) => [a, c]), ...CLOSES.map((c) => [c])];
  const R = 0.75, RIT = 2, beatsOf = (segs) => segs.reduce((s, [, keep]) => s + len(keep), 0);
  const eff = (m) => m - RIT + (RIT * Math.log(R)) / (R - 1); // the last two beats slow to 0.75x
  let C0 = T + 1.3, span = END - C0;
  const opts = TAILS.map((segs) => ({ what: label(segs), segs, m: beatsOf(segs), tb: (60 * eff(beatsOf(segs))) / span }));
  let pick = opts.filter((o) => o.tb >= 0.7 * N && o.tb <= 1.2 * N).sort((p, q) => Math.abs(Math.log(p.tb / (0.9 * N))) - Math.abs(Math.log(q.tb / (0.9 * N))))[0];
  if (!pick && opts[0].tb < 0.7 * N) { pick = { ...opts[0], tb: 0.78 * N }; C0 = END - (60 * eff(pick.m)) / pick.tb; } // a long ending: wait longer, then play
  if (pick) {
    const { m, tb } = pick, kk = (R * tb - tb) / RIT, t1 = C0 + (60 * (m - RIT)) / tb;
    const clock2 = (x) => (x <= m - RIT ? C0 + (60 * x) / tb : t1 + (60 / kk) * Math.log((tb + kk * (x - m + RIT)) / tb));
    let x0 = 0;
    for (const [s, keep] of pick.segs) { strain(s, x0, clock2, 56, { keep }); x0 += len(keep); }
    if (Math.abs(clock2(m) - END) > 1e-6) throw new Error("the ending doesn't land on its last chord");
    ending = `${pick.what} from ${C0.toFixed(2)}s at ${tb.toFixed(0)} bpm`;
  }
  if (pick || END - T > 1.2) chord(SOFT, END, 0.9, 76);
}

ev.sort((a, b) => a[0] - b[0] || ((a[1][0] & 0xf0) >= 0xb0 ? 0 : a[1][0]) - ((b[1][0] & 0xf0) >= 0xb0 ? 0 : b[1][0])); // set-up first, then note-offs before note-ons
if (ev[0][0] < 0) throw new Error("a grace note fell before the start");
const vlq = (n) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
const data = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]; let last = 0; // 120 bpm, 480 ppq: 960 ticks a second
for (const [t, b] of ev) { const tk = Math.round(t * 960); data.push(...vlq(tk - last), ...b); last = tk; }
data.push(0, 0xff, 0x2f, 0);
const be = (n, w) => [...Array(w)].map((_, i) => (n >> (8 * (w - 1 - i))) & 255);
mkdirSync(dirname(out), { recursive: true }); mkdirSync(dirname(stem), { recursive: true });
const mid = `${stem}.mid`, raw = `${stem}-raw.wav`;
writeFileSync(mid, Buffer.from([..."MThd"].map((c) => c.charCodeAt(0)).concat(be(6, 4), be(0, 2), be(1, 2), be(480, 2), [..."MTrk"].map((c) => c.charCodeAt(0)), be(data.length, 4), data)));
execFileSync("fluidsynth", ["-niq", "-g", "0.5", "-R", "1", "-C", "0", "-r", "48000", "-F", raw, "downloads/MuseScore_General.sf3", mid], { stdio: "ignore" });
// even it out (a whisper-quiet start would vanish under the voice; a piano wants a little less than the orchestra), then level it
const tame = "highpass=f=45,acompressor=threshold=-26dB:ratio=2.2:attack=15:release=250:makeup=4";
const m = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", `${tame},ebur128`, "-f", "null", "-"], { encoding: "utf8" }).stderr.split("Summary:")[1];
const I = Number(m.match(/I:\s+(-?[\d.]+) LUFS/)[1]);
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", `${tame},volume=${(-18 - I).toFixed(2)}dB,alimiter=limit=0.9:level=false,atrim=0:${tl.duration.toFixed(3)}`, "-ar", "48000", out]);
console.log(`${id}: alla Turca ${label(plan)}, ${b0.toFixed(0)} to ${b1.toFixed(0)} bpm, ${mate ? "big chord" : "last chord"} at ${T.toFixed(2)}s, ending ${ending}, last chord ${END.toFixed(2)}s of ${tl.duration}s`);
