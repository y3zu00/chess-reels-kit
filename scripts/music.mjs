// The background music, played by us to fit one video: node scripts/music.mjs <id>
// Grieg's "In the Hall of the Mountain King" (1875, public domain), notes from the public-domain Mutopia edition (no. 1888,
// University Society 1918), played with MuseScore's MIT soundfont. It speeds up as in the score and lands its big chord
// exactly on the word "checkmate", then plays quietly under the last lines and ends under the comment sticker. Needs fluidsynth. Your own track works too: put it at
// public/music/<id>.wav and run the video with --keep-music.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const id = process.argv[2];
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("the id is lowercase letters, numbers and dashes, like queen-blunder");
const tl = JSON.parse(readFileSync(`src/data/${id}.json`, "utf8"));
// a script can ask for another piece: "music": "turca" plays Mozart's Rondo alla Turca instead
if (JSON.parse(readFileSync(`openings/${id}.json`, "utf8")).music === "turca") {
  execFileSync(process.execPath, ["scripts/music-turca.mjs", ...process.argv.slice(2)], { stdio: "inherit" });
  process.exit(0);
}
const mate = tl.moves.find((m) => m.mate), said = mate && tl.beats[mate.beat].words.find((w) => w.key.startsWith("checkmate"));
const big = mate ?? tl.moves.filter((m) => m.badge === "!!").at(-1) ?? tl.moves.at(-1); // no mate: the chord lands on the best move
const T = Math.max(big.t1, said?.t0 ?? 0), END = tl.duration - 1.15;
// each phrase is four bars of eight eighths: [semitone, length in eighths]
const A = [[0,1],[2,1],[3,1],[5,1],[7,1],[3,1],[7,2], [6,1],[2,1],[6,2],[5,1],[1,1],[5,2], [0,1],[2,1],[3,1],[5,1],[7,1],[3,1],[7,1],[12,1], [10,1],[7,1],[3,1],[7,1],[10,4]];
const AE = [...A.slice(0, 21), [7,1],[3,1],[7,1],[12,1],[0,4]];
const B = [[7,1],[9,1],[11,1],[12,1],[14,1],[11,1],[14,2], [15,1],[11,1],[15,2],[14,1],[11,1],[14,2], [7,1],[9,1],[11,1],[12,1],[14,1],[11,1],[14,2], [15,1],[11,1],[15,2],[14,4]];
const bassA = [[0,7,0,7],[0,7,0,7],[0,7,0,7],[3,10,3,10]], bassB = [[-5,2,-5,2],[-9,-1,-5,2],[-5,2,-5,2],[-9,-1,-5,2]];
const chordA = [[7,12,15],[7,12,15],[7,12,15],[10,15,19]], chordB = [[7,11,14],[11,15,18],[7,11,14],[11,15,18]];
for (const p of [A, AE, B]) if (p.reduce((s, [, n]) => s + n, 0) !== 32) throw new Error("a phrase isn't four bars");

const ev = []; // [seconds, bytes]
const note = (ch, n, t, d, v) => { ev.push([t, [0x90 | ch, n, Math.round(v)]], [t + d, [0x80 | ch, n, 0]]); };
const PROG = { 0: 45, 1: 70, 2: 45, 3: 48, 4: 47, 5: 61, 6: 68, 7: 72 }, PAN = { 0: 74, 1: 56, 2: 48, 3: 64, 4: 64, 5: 78, 6: 70, 7: 44 };
for (const ch in PROG) ev.push([0, [0xc0 | ch, PROG[ch]]], [0, [0xb0 | ch, 10, PAN[ch]]], [0, [0xb0 | ch, 7, 100]]);
const B2 = 47, B1 = 35;

// a steady speeding-up from the start to the checkmate
// a short video plays fewer phrases (the last ones, rising from quiet to full) so the tempo stays musical
const FULL = [["A", 0], ["A", 1], ["B", 1], ["B", 2], ["A", 3], ["A", 4], ["A", 5], ["AE", 6]];
const n = Math.max(2, Math.min(8, Math.round((T * 165) / 60 / 16)));
const PH = n === 8 ? FULL : FULL.slice(-n).map(([k], i) => [k, Math.round(1 + (5 * i) / (n - 1))]), beats = PH.length * 16;
const avg = (beats / T) * 60, b0 = Math.max(118, avg * 0.8);
let lo = avg, hi = 400;
const at = (b1, x) => { const k = (b1 - b0) / beats; return Math.abs(k) < 1e-9 ? (x * 60) / b0 : (60 / k) * Math.log((b0 + k * x) / b0); };
for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (at(m, beats) > T) lo = m; else hi = m; }
const b1 = (lo + hi) / 2, time = (x) => at(b1, x);

function phrase(kind, lvl, beat0, clock) {
  const mel = { A, AE, B }[kind], home = (x) => (kind === "AE" ? [...x.slice(0, 3), x[0]] : x), bass = kind === "B" ? bassB : home(bassA), ch = kind === "B" ? chordB : home(chordA); // the last phrase ends at home
  const v = [56, 60, 64, 68, 76, 86, 96, 104][lvl];
  let x = 0;
  mel.forEach(([n, len]) => {
    const t = clock(beat0 + x / 2), d = (clock(beat0 + (x + len) / 2) - t) * (len >= 4 ? 0.85 : 0.5), acc = x % 8 === 0 || (x % 8 === 4 && len === 1) ? 10 : 0;
    const up = lvl >= 4 ? 12 : 0;
    note(1, B2 + n, t, d, v + acc); note(0, B2 + n, t, d, v + acc + 6);
    if (lvl >= 2) note(2, B2 + n + 12, t, d, v - 10 + acc);
    if (lvl >= 3) note(6, B2 + n + 12 + up, t, d, v - 12 + acc);
    if (lvl >= 4) { note(3, B2 + n + 24, t, d * 0.9, v - 14 + acc); }
    if (lvl >= 5) { note(7, B2 + n + 36, t, d, v - 22 + acc); note(3, B2 + n + 12, t, d * 0.9, v - 12); }
    x += len;
  });
  for (let bar = 0; bar < 4; bar++) for (let q = 0; q < 4; q++) {
    const t = clock(beat0 + bar * 4 + q), d = clock(beat0 + bar * 4 + q + 1) - t;
    note(0, B1 + bass[bar][q], t, d * 0.45, v + (q === 0 ? 8 : 0));
    if (lvl >= 3 && q % 2 === 1) for (const c of ch[bar]) note(lvl >= 5 ? 5 : 2, B2 + c + (lvl >= 5 ? 0 : 12), t, d * 0.35, v - (lvl >= 5 ? 26 : 22));
    if (lvl >= 4 && q % 2 === 0) note(4, kind === "B" ? 42 : 47, t, d * 0.8, v - 22);
    if (lvl >= 5 && q === 0) note(9, 36, t, 0.2, v - 24);
    if (lvl >= 6 && q === 0 && bar % 2 === 0) note(9, 49, t, 1, v - 34);
    if (lvl >= 6) note(9, 42, t + d / 2, 0.1, 34);
  }
}
const hit = (t, v, long = 0.32) => {
  for (const n of [23, 35, 47, 54]) note(0, n, t, long, v);
  for (const n of [47, 54, 59, 62, 66, 71]) { note(3, n, t, long, v - 8); note(5, n - (n > 64 ? 12 : 0), t, long, v - 22); }
  note(4, 47, t, long + 0.3, v - 6); note(9, 36, t, 0.3, v - 8);
};
PH.forEach(([k, l], i) => phrase(k, l, i * 16, time));
hit(T, 116, 0.42); note(9, 49, T, 2, 92);
// after the mate: the tune tiptoes back, then closes under the comment sticker
const C0 = T + 1.35, bars = 16, close = 8, span = END - C0, rate = span / (bars + close);
const clock2 = (x) => C0 + x * rate;
if (60 / rate < 100 || 60 / rate > 210) throw new Error(`the ending would be at ${(60 / rate).toFixed(0)} bpm`);
phrase("A", 1, 0, clock2);
{ let x = 0; AE.slice(13).forEach(([n, len]) => { if (x >= 12) return; const t = clock2(bars + x / 2), d = (len / 2) * rate * 0.5; note(0, B2 + n, t, d, 72); note(1, B2 + n, t, d, 66); note(2, B2 + n + 12, t, d, 60); x += len; });
  for (let q = 0; q < 6; q++) note(0, B1 + [0, 7, 0, 7, 0, 7][q], clock2(bars + q), rate * 0.4, 66); }
hit(clock2(bars + 6), 84, 0.2); hit(clock2(bars + 8), 100, 0.5); note(9, 49, clock2(bars + 8), 1.2, 70);

ev.sort((a, b) => a[0] - b[0] || a[1][0] - b[1][0]);
const vlq = (n) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
const data = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]; let last = 0; // 120 bpm, 480 ppq: 960 ticks a second
for (const [t, b] of ev) { const k = Math.round(t * 960); data.push(...vlq(k - last), ...b); last = k; }
data.push(0, 0xff, 0x2f, 0);
const be = (n, w) => [...Array(w)].map((_, i) => (n >> (8 * (w - 1 - i))) & 255);
mkdirSync("public/music", { recursive: true }); mkdirSync("out", { recursive: true });
const mid = `out/${id}.mid`, raw = `out/${id}-music-raw.wav`;
writeFileSync(mid, Buffer.from([..."MThd"].map((c) => c.charCodeAt(0)).concat(be(6, 4), be(0, 2), be(1, 2), be(480, 2), [..."MTrk"].map((c) => c.charCodeAt(0)), be(data.length, 4), data)));
execFileSync("fluidsynth", ["-niq", "-g", "0.5", "-R", "1", "-C", "0", "-r", "48000", "-F", raw, "downloads/MuseScore_General.sf3", mid], { stdio: "ignore" });
// even it out (a whisper-quiet start would vanish under the voice), then level it
const tame = "highpass=f=45,acompressor=threshold=-26dB:ratio=2.6:attack=12:release=260:makeup=4";
const m = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", `${tame},ebur128`, "-f", "null", "-"], { encoding: "utf8" }).stderr.split("Summary:")[1];
const I = Number(m.match(/I:\s+(-?[\d.]+) LUFS/)[1]);
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", `${tame},volume=${(-18 - I).toFixed(2)}dB,alimiter=limit=0.9:level=false,atrim=0:${tl.duration.toFixed(3)}`, "-ar", "48000", `public/music/${id}.wav`]);
console.log(`${id}: ${b0.toFixed(0)} to ${b1.toFixed(0)} bpm, big chord at ${T.toFixed(2)}s, ending ${(60 / rate).toFixed(0)} bpm, last chord ${clock2(bars + 8).toFixed(2)}s of ${tl.duration}s`);
