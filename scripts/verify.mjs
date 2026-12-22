// Checks a built timeline before (and after) rendering: node scripts/verify.mjs <id> [video.mp4]
import { Chess } from "chess.js";
import { buildSync } from "esbuild";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { visibility } from "./visibility.mjs";
import { syncCaptions } from "./comment.mjs";

const dry = process.argv.includes("--dry"), [id, video] = process.argv.slice(2).filter((a) => a !== "--dry");
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("the id is lowercase letters, numbers and dashes, like queen-blunder");
const dir = mkdtempSync(join(tmpdir(), "chess-"));
buildSync({ entryPoints: ["src/anim.ts"], bundle: true, format: "esm", outfile: `${dir}/anim.mjs`, logLevel: "error" });
const { Anim } = await import(pathToFileURL(`${dir}/anim.mjs`));
buildSync({ entryPoints: ["src/phrases.ts"], bundle: true, format: "esm", outfile: `${dir}/phrases.mjs`, logLevel: "error" });
const { phrases, maxLine, hookMax } = await import(pathToFileURL(`${dir}/phrases.mjs`)); // the captions exactly as the video cuts them
const tl = JSON.parse(readFileSync(dry ? `out/dry/${id}.json` : `src/data/${id}.json`, "utf8"));
const script = JSON.parse(readFileSync(`openings/${id}.json`, "utf8")), brand = JSON.parse(readFileSync("brand.json", "utf8"));
const anim = new Anim(tl);
let bad = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log("FAIL", m); } };

// 1. the 3D board equals the chess position after every move and after the rewind
const boardAt = (t) => {
  const out = {};
  for (const p of tl.pieces) {
    const q = anim.pose(p.id, t);
    if (q.s < 0.02) continue;
    const f = Math.round(q.x + 3.5), r = Math.round(3.5 - q.z), name = String.fromCharCode(97 + f) + (r + 1);
    ok(Math.abs(q.x + 3.5 - f) < 1e-6 && Math.abs(3.5 - q.z - r) < 1e-6 && Math.abs(q.y) < 1e-6 && q.s > 0.999 && Math.abs(q.rx) < 1e-6 && Math.abs(q.rz) < 1e-6, `${p.id} isn't at rest on a square at ${t.toFixed(2)}s`);
    ok(!out[name], `two pieces on ${name} at ${t.toFixed(2)}s`);
    out[name] = p.color + p.type;
  }
  return out;
};
const same = (t, g, what) => {
  const want = {};
  for (const row of g.board()) for (const p of row) if (p) want[p.square] = p.color + p.type;
  const got = boardAt(t);
  const diff = [...new Set([...Object.keys(want), ...Object.keys(got)])].filter((k) => want[k] !== got[k]);
  ok(!diff.length, `${what} at ${t.toFixed(2)}s: ${diff.map((k) => `${k} is ${got[k] ?? "empty"}, should be ${want[k] ?? "empty"}`).join("; ")}`);
};
const line = script.line.trim().split(/\s+/), fens = [new Chess(script.fen)];
for (const san of line) { const g = new Chess(fens.at(-1).fen()); g.move(san); fens.push(g); }
same(0, fens[script.hookPly ?? 0], "opening frame");
for (const m of tl.moves) {
  const next = Math.min(...tl.moves.filter((q) => q.t0 > m.t0).map((q) => q.t0), ...tl.rewinds.filter((r) => r.t0 > m.t0).map((r) => r.t0), anim.toppleAt);
  same(Math.min(next - 0.005, m.t1 + 0.75), fens[m.ply + 1], `after ${m.san}`);
  ok(next >= m.t1 + 0.02, `${m.san} is still moving when the next thing starts`);
  ok(fens[m.ply + 1].isCheckmate() === m.mate && fens[m.ply + 1].inCheck() === m.check, `${m.san} check/mate flags`);
}
for (const r of tl.rewinds) same(r.t1 + 0.01, fens[0], "after the rewind");
// 2. every arrow and mark is true on the board at that moment
for (const a of tl.arrows) {
  const rewound = tl.rewinds.some((r) => r.t0 < a.t0); // before the rewind, the board shows the script's first position
  const ply = tl.moves.filter((m) => m.t0 < a.t0 && !tl.rewinds.some((r) => r.t0 > m.t0 && r.t0 < a.t0)).at(-1)?.ply ?? (rewound ? -1 : (script.hookPly ?? 0) - 1);
  const g = fens[ply + 1], p = g.get(a.from);
  ok(p, `arrow ${a.from}-${a.to} starts on an empty square`);
}
// the captions: every stamp shows as its own big tile, and every line fits
const captionLines = phrases(tl);
for (const b of tl.beats) if (b.stamp) ok(captionLines.some((p) => p.stamp && p.beat.i === b.i), `beat ${b.i}: the stamp "${b.stamp}" never shows (it has to be a whole phrase, cut at . , ! or ?)`);
for (const p of captionLines) { const s = p.words.map((w) => w.text).join(" "); ok(s.length <= (p.hook ? hookMax(tl) : maxLine(tl)), `the caption "${s}" is too long for ${p.hook ? "the hook" : "one line"}`); }
ok(captionLines[0]?.hook === true, "the hook isn't on screen whole from the first frame (scripts/hooks.mjs keeps it short enough)");
// marks from the mating beat on are the king's escape squares
const mateMarks = anim.mate ? tl.marks.filter((m) => m.beat >= anim.mate.beat) : [];
if (anim.mate) for (const m of mateMarks) for (const s of m.squares) {
  const g = new Chess(fens.at(-1).fen());
  g.remove(anim.mate.king); // a line attack reaches the squares behind the king too
  const attackers = g.attackers(s, anim.mate.color);
  ok(attackers.length > 0, `${s} isn't covered by the winning side`);
}
if (anim.mate) {
  const [kf, kr] = [anim.mate.king.charCodeAt(0), Number(anim.mate.king[1])];
  const open = [];
  for (let f = -1; f <= 1; f++) for (let r = -1; r <= 1; r++) if (f || r) {
    const c = String.fromCharCode(kf + f), n = kr + r;
    if (c < "a" || c > "h" || n < 1 || n > 8) continue;
    const p = fens.at(-1).get(c + n);
    if (!p || p.color === anim.mate.color) open.push(c + n);
  }
  const marked = mateMarks.flatMap((m) => m.squares);
  if (marked.length) ok(open.sort().join() === [...marked].sort().join(), `escape squares are ${open}, the video marks ${marked}`);
  ok(anim.toppleRoom > 0.62, `the fallen king has only ${anim.toppleRoom.toFixed(2)} of room`);
}
// 3. timing: narration never overlaps, captions are in order
tl.beats.forEach((b, i) => {
  const dur = dry ? b.t1 - b.t0 : Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `public/${b.audio}`], { encoding: "utf8" }));
  const next = tl.beats[i + 1]?.t0 ?? tl.duration;
  ok(b.t0 + dur <= next + 0.001, `narration ${i} runs ${(b.t0 + dur - next).toFixed(2)}s into the next one`);
  b.words.forEach((w, k) => ok(w.t1 > w.t0 && (!k || w.t0 >= b.words[k - 1].t0 + 0.04) && w.t1 <= b.t0 + dur + 0.35, `caption "${w.text}" in beat ${i}`));
});
// 4. the post captions: every move written in them is legal and follows the line (or a variation of it)
const capFile = `openings/${id}.captions.txt`;
ok(existsSync(capFile), `there's no ${capFile}`);
if (existsSync(capFile)) {
  // the DM section comes from the script (written in if it's missing), and the captions ask for the keyword
  for (const problem of syncCaptions(capFile, script, tl.ask)) ok(false, problem);
  const text = readFileSync(capFile, "utf8").replace(/\r\n/g, "\n"); // a Windows checkout has CRLF line ends
  const SAN = "(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)";
  let played = [], count = 0, full = false;
  const f0 = new Chess(script.fen), BASE = (Number(f0.fen().split(" ")[5]) - 1) * 2 + (f0.turn() === "b" ? 1 : 0);
  const bare = (x) => x.replace(/[+#!?]/g, "");
  const put = (ply, san) => {
    // a game written out from move 1 must be this game; a later start ("If 10...Ke8") may be a side line
    if (ply === 0) full = true;
    else if (played.length !== ply) full = false;
    if (full) ok(bare(san) === bare(line[ply] ?? ""), `captions: move ${Math.floor(ply / 2) + 1} is written ${san}, the game has ${line[ply]}`);
    if (played.length !== ply) played = line.slice(0, ply);
    const g = new Chess(script.fen);
    for (const m of played) g.move(m);
    try { played = [...played, g.move(san).san]; count++; } catch { ok(false, `captions: ${san} isn't legal at ${Math.floor(ply / 2) + 1}${ply % 2 ? "..." : "."}`); }
  };
  for (const m of text.matchAll(new RegExp(`(\\d+)\\.(\\.\\.)?\\s*(${SAN})[+#]?[!?]*(?:[ ]+(${SAN})[+#]?[!?]*(?![\\w]))?`, "g"))) {
    const n = (Number(m[1]) - 1) * 2 + (m[2] ? 1 : 0) - BASE; // plies after the script's first position
    put(n, m[3]);
    if (m[4] && !m[2]) put(n + 1, m[4]);
  }
  ok(count > 0, "captions: no moves found to check");
  const tiktok = text.split("INSTAGRAM / FACEBOOK REELS")[0].replace(/^[\s\S]*?TIKTOK\n/, "").trim(); // the whole section, not just its first line
  ok(tiktok.length <= 2200, `the TikTok caption is ${tiktok.length} characters (limit 2200)`);
  const yt = text.match(/YOUTUBE SHORTS TITLE\n(.+)/)?.[1] ?? "";
  ok(yt.length > 0 && yt.length <= 100, `the YouTube title is ${yt.length} characters (limit 100)`);
  console.log(`captions: ${count} written moves checked`);
}
// 5. the finished video: what's heard, and when, against the captions
if (video) {
  const st = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate,pix_fmt,color_space,sample_rate:format=duration,size", "-of", "compact", video], { encoding: "utf8" });
  console.log(st.trim());
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", video, "-ar", "16000", "-ac", "1", `${dir}/a.wav`]);
  const model = process.env.WHISPER_MODEL ?? "downloads/ggml-base.en.bin";
  const w = existsSync(model) ? spawnSync("whisper-cli", ["-m", model, "-f", `${dir}/a.wav`, "-ml", "1", "-sow", "-oj", "-of", `${dir}/a`, "-np"]) : { error: true };
  if (w.error || !existsSync(`${dir}/a.json`)) console.log("NOT CHECKED: the voice against the captions (whisper-cli or its model is missing: npm run doctor)");
  else {
    const heard = JSON.parse(readFileSync(`${dir}/a.json`, "utf8")).transcription.map((s) => ({ w: s.text.trim().toLowerCase().replace(/[^a-z0-9]/g, ""), t: s.offsets.from / 1000 })).filter((s) => s.w);
    console.log("heard:", heard.map((h) => h.w).join(" "));
    const plain = (x) => x.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
    const shown = tl.beats.flatMap((b) => b.words.map((w) => ({ w: plain(w.text), t: w.t0 })));
    const site = brand.spoken.split(" ").map(plain); // a web address is transcribed as one word
    let j = 0; const off = [], missed = [];
    const alike = (a, b) => a === b || (a === "knight" && b === "night") || (a === site[0] && b.startsWith(site[0]));
    for (const s of shown) { const k = heard.slice(j, j + 5).findIndex((h) => alike(s.w, h.w)); if (k < 0) { missed.push(s.w); continue; } off.push(heard[j + k].t - s.t); j += k + 1; }
    off.sort((a, b) => a - b);
    const mid = off[off.length >> 1];
    console.log(`captions matched ${off.length}/${shown.length}; sync offset median ${(mid * 1000).toFixed(0)}ms; unmatched: ${missed.join(" ") || "none"}`);
    ok(missed.filter((w) => !site.includes(w)).length <= 2, `only ${off.length} of ${shown.length} words were heard`);
    ok(Math.abs(mid) < 0.15, "the captions are out of sync with the voice");
  }
  const loud = spawnSync("ffmpeg", ["-hide_banner", "-i", video, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr.split("Summary:")[1];
  ok(Math.abs(Number(loud.match(/I:\s+(-?[\d.]+)/)[1]) + 14) < 0.7 && Number(loud.match(/Peak:\s+(-?[\d.]+)/)[1]) <= -0.8, "loudness");
  const vis = await visibility(id, video);
  console.table(vis);
  const need = { "black on dark": 50, "black on light": 90, "white on light": 45, "white on dark": 70 };
  for (const [k, v] of Object.entries(vis)) if (v.n > 4) ok(v.gap >= need[k], `pieces are hard to see: ${k} differs by only ${v.gap} (needs ${need[k]})`);
  console.log(spawnSync("ffmpeg", ["-hide_banner", "-i", video, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr.split("Summary:")[1].replace(/\s+/g, " "));
}
console.log(`${checks} checks, ${bad} failed`);
process.exit(bad ? 1 : 0);
