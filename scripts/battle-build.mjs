// A battle reel's script -> voices + timeline. node scripts/battle-build.mjs <id> [--dry] [--look]
// --dry (npm run battle:check) does everything but the voice: no key, no internet, made-up word times.
// --look (with --dry) also writes that made-up timeline where the renderer reads it, so battle:stills can show the look
//        before any voice is paid for (the next real build replaces it).
// 1. replays the line with chess.js (an illegal move, or a beat that disagrees with the line, stops the build)
// 2. voices every line: ElevenLabs when the key is set and the speaker has an `eleven` voice, otherwise the free local
//    voice (Kokoro + faster-whisper, scripts/local-voice.py). Both are cached: only changed words cost anything.
// 3. places every word, move, shot, pose and effect in time -> src/data/battles/<id>.json
// The hook and the ending have their own rules (scripts/hooks.mjs, scripts/comment.mjs), and the captions file gets
// its DM section from the script.
import { Chess } from "chess.js";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { key, speak } from "./eleven.mjs";
import { dims } from "./glb-dims.mjs";
import { checkGagShots, placeAsk } from "./gag-check.mjs";
import { checkGags, GAGS } from "./gags.mjs";
import { askTime, checkEnding, syncCaptions } from "./comment.mjs";
import { checkHook, checkPace } from "./hooks.mjs";

const id = process.argv.slice(2).find((a) => !a.startsWith("--")), dry = process.argv.includes("--dry"), look = dry && process.argv.includes("--look");
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("usage: node scripts/battle-build.mjs <id>   (battles/<id>.json)");
const script = JSON.parse(readFileSync(`battles/${id}.json`, "utf8"));
if (script.id !== id) throw new Error(`battles/${id}.json says its id is ${script.id}`);
const fail = (m) => { throw new Error(`${id}: ${m}`); };
const note = (m) => console.log(`note: ${m}`);
const round = (x) => Math.round(x * 1000) / 1000;
const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}+#-]/gu, "").replace(/[+#]$/, "");
const sq = (s) => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const LEAD = 0.12, GAP = 0.1, TAIL = 0.5, MOVE = 0.95, AFTER_CAPTURE = 0.3;
// in the hall a hand moves the pieces: a little slower than a piece flying; a remembered move is quicker
const HALL_MOVE = 0.9, FLASH_MOVE = 0.75;

// ---- what the script may say, checked before any voice is made
const set = script.set ?? "park";
if (!["park", "hall"].includes(set)) fail(`set is "park" or "hall", not "${set}"`);
const hall = set === "hall";
const SHOTS = ["face", "hero", "over", "board", "clash", "piece", "reveal", "drop", "top", "pin", "versus",
  ...(hall ? ["hand", "clock", "sheet", "review", "flashback", "medium", "table", "phone"] : [])];
const POSES = hall ? ["sit", "write", "think", "review", "phone", "slump"] : ["idle", "cane", "cross", "point", "cast", "summon", "laugh", "shock", "defeat"];
const FX = ["banner", "technique", "impact", "mark", "power", "hush", "domain", "undomain", "counter", "stamp", "beam", "cta", "gag", ...(hall ? ["resign", "tap"] : [])];
const fighters = script.fighters ?? fail("no fighters");
const who = Object.keys(fighters);
if (who.length !== 2 || new Set(who.map((w) => fighters[w].side)).size !== 2) fail("two fighters, one playing White (side w) and one Black (side b)");
for (const [w, f] of Object.entries(fighters)) {
  if (!existsSync(`public/opponents/${f.model}.glb`)) fail(`${w}: there's no public/opponents/${f.model}.glb`);
  if (!/^#[0-9a-f]{6}$/i.test(f.color ?? "")) fail(`${w}: color is a hex colour like #57e6a5`);
}
const one = (v, allowed, what) => { if (v !== undefined && !allowed.includes(v)) fail(`${what} is ${allowed.map((x) => `"${x}"`).join(" or ")}, not "${v}"`); };
for (const [i, b] of script.beats.entries()) {
  one(b.by, ["narrator", ...who], `beat ${i}: by`);
  for (const s of b.shots ?? []) { one(s.type, SHOTS, `beat ${i}: shot type`); one(s.who, who, `beat ${i}: shot who`); }
  for (const p of b.poses ?? []) { one(p.who, who, `beat ${i}: pose who`); one(p.pose, POSES, `beat ${i}: pose`); }
  for (const f of b.fx ?? []) {
    one(f.type, FX, `beat ${i}: fx`); one(f.who, who, `beat ${i}: fx who`);
    if (f.type === "gag") {
      if (!f.icon) fail(`beat ${i}: a gag needs an icon: ${GAGS.join(", ")}`);
      one(f.icon, GAGS, `beat ${i}: gag icon`);
      if (f.square !== undefined && !/^[a-h][1-8]$/.test(f.square)) fail(`beat ${i}: a gag's "square" is a square like "f7", not "${f.square}"`);
      if (f.square && f.who) fail(`beat ${i}: a gag goes on a square or on a fighter ("who"), not both`);
    }
  }
  for (const m of b.moves ?? []) { one(m.badge, ["??", "!!", "!", "?", "?!"], `beat ${i}: badge`); if (m.flash && !script.flashback) fail(`beat ${i}: ${m.san} is a flashback move, but there's no "flashback"`); }
  for (const [w, h] of Object.entries(b.hot ?? {})) one(h, ["good", "bad", "gold"], `beat ${i}: hot "${w}"`);
  if ((b.show ?? b.say).split(" ").length !== b.say.split(" ").length) fail(`beat ${i}: say and show have different word counts`);
  for (const w of (b.show ?? b.say).split(" ")) if (w.length > 16) fail(`beat ${i}: "${w}" is too long for a caption`);
}
if (script.beats.flatMap((b) => b.fx ?? []).filter((f) => f.type === "cta").length > 1) fail(`one "cta": it pops the comment sticker, once, and it stays to the end`);
// the hook and the ending (scripts/hooks.mjs, scripts/comment.mjs); a promo in the hall ends on the app instead
const ask = checkEnding(script, `battles/${id}.json`, fail);
checkHook(script, `battles/${id}.json`, hall ? "hall" : "battle", fail, note);
if (hall && script.beats.some((b) => (b.fx ?? []).some((f) => f.type === "cta"))) fail(`"cta" is the park's comment sticker: a promo in the hall ends on the app`);

// ---- chess: every ply, with stable piece ids ("wNb1" = the piece that started on b1)
// "played": moves made before the reel starts (on the board and the scoresheets at the first frame, castling allowed);
// "line": the moves the reel shows. A "flashback" is another game on its own pieces ("-fb" ids), shown in memory colours.
const words = (x) => (x ?? "").split(/\s+/).filter(Boolean);
function replay(fen, played, line, tag, flash) {
  const game = new Chess(fen);
  const before = [];
  for (const san of words(played)) { const m = game.move(san); if (m.san !== san) fail(`${tag}: write ${san} as ${m.san}`); before.push(san); }
  const ids = {}, pieces = [], plies = [];
  for (const row of game.board()) for (const p of row) if (p) { const pid = `${p.color}${p.type}${p.square}${flash ? "-fb" : ""}`; ids[p.square] = pid; pieces.push({ id: pid, type: p.type, color: p.color, home: sq(p.square), ...(flash ? { flash: true } : {}) }); }
  for (const san of words(line)) {
    const m = game.move(san);
    if (m.san !== san) fail(`${tag}: write ${san} as ${m.san}`);
    if (m.promotion) fail("promotion isn't supported yet");
    if (m.isKingsideCastle() || m.isQueensideCastle()) fail("castling isn't supported in the shown moves yet (it's fine in \"played\")");
    const capSq = m.captured ? (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) : null;
    const ply = { san, color: m.color, type: m.piece, piece: ids[m.from], from: m.from, to: m.to, captured: capSq ? ids[capSq] : null, check: game.inCheck(), mate: game.isCheckmate(), ...(flash ? { flash: true } : {}) };
    if (capSq) delete ids[capSq];
    ids[m.to] = ids[m.from]; delete ids[m.from];
    if (ply.check) { ply.king = game.findPiece({ type: "k", color: game.turn() })[0]; ply.checkers = game.attackers(ply.king, m.color); }
    plies.push(ply);
  }
  return { game, before, pieces, plies };
}
const main = replay(script.fen, script.played, script.line, "line", false);
const fb = script.flashback ? replay(script.flashback.fen, script.flashback.played, script.flashback.line, "flashback", true) : null;
if (fb) for (const san of words(script.flashback.after)) { const m = fb.game.move(san); if (m.san !== san) fail(`flashback after: write ${san} as ${m.san}`); }
const pieces = [...main.pieces, ...(fb?.pieces ?? [])], plies = main.plies;
if (!hall && (script.played || fb)) fail(`"played" and "flashback" are for the hall ("set": "hall")`);

// ---- voices: one take per line
const speakerOf = (b) => (b.by && b.by !== "narrator" ? fighters[b.by].voice : script.narrator.voice);
const useEleven = !dry && !!key();
const takes = [];
if (!dry) { mkdirSync(`voice-cache/${id}`, { recursive: true }); mkdirSync(`public/${id}`, { recursive: true }); }
const jobs = script.beats.map((b, i) => {
  const v = speakerOf(b), words = b.say.split(" ");
  // an ElevenLabs voice's "tempo" speeds its take up afterwards (pitch kept), so it isn't part of the take: changing it costs nothing
  const { tempo = 1, ...eleven } = (useEleven && v.eleven) || {};
  const hash = createHash("sha1").update(JSON.stringify([b.say, eleven.id ? eleven : { local: v.local, speed: v.speed }])).digest("hex").slice(0, 10);
  return { i, text: b.say, words, voice: v.local, speed: v.speed ?? 1, eleven: eleven.id ? eleven : false, tempo: eleven.id ? tempo : 1, out: `voice-cache/${id}/${hash}` };
});
// made-up word times, fitted to the real ElevenLabs takes of episodes 6 and 7 (four voices, 21 lines: off by 0.3 s a
// line, 0.7 at worst, and each whole video within 0.1 s): a line's letters at its voice's tempo, a breath of 0.63 s, and
// 0.54 s for each full stop in it, 0.32 for each comma
if (dry) for (const j of jobs) {
  const v = speakerOf(script.beats[j.i]), pace = v.eleven?.tempo ?? v.speed ?? 1;
  const n = j.text.length, rate = (0.755 * n * 0.068 / pace + 0.631) / n;
  let c = 0;
  const words = j.words.map((w) => { const t0 = c; c += w.length * rate; const t1 = c; c += rate + (/[.!?]$/.test(w) ? 0.54 : /,$/.test(w) ? 0.321 : 0); return [t0, t1]; });
  takes[j.i] = { duration: words.at(-1)[1], words };
}
else {
  for (const j of jobs.filter((j) => j.eleven && !existsSync(`${j.out}.json`))) {
    console.log(`ElevenLabs: ${j.text}`);
    const r = await speak(j.text, j.eleven);
    writeFileSync(`${j.out}.mp3`, Buffer.from(r.audio_base64, "base64"));
    const al = r.alignment, S = al.character_start_times_seconds, E = al.character_end_times_seconds;
    let c = 0;
    const words = j.words.map((w) => { const a = c, b = c + [...w].length - 1; c = b + 2; return [S[a], E[b]]; });
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${j.out}.mp3`, "-ar", "24000", `${j.out}.wav`]);
    writeFileSync(`${j.out}.json`, JSON.stringify({ duration: E.at(-1) + 0.05, words }));
  }
  const local = jobs.filter((j) => !j.eleven && !existsSync(`${j.out}.json`));
  if (local.length) {
    const kdir = process.env.KOKORO_DIR ?? "downloads/kokoro";
    if (!existsSync(`${kdir}/kokoro-v1.0.onnx`)) fail(`the free local voice needs Kokoro's model in ${kdir} (see .agents/skills/chess-reel/references/battle.md), or set an ElevenLabs voice for every speaker`);
    writeFileSync(`voice-cache/${id}/jobs.json`, JSON.stringify(local));
    const py = process.env.BATTLE_PYTHON ?? "python";
    const r = spawnSync(py, ["-I", "scripts/local-voice.py", `voice-cache/${id}/jobs.json`, kdir], { stdio: "inherit" });
    if (r.status) fail("the local voice failed (see above)");
  }
  for (const j of jobs) {
    const tk = JSON.parse(readFileSync(`${j.out}.json`, "utf8")), k = 1 / j.tempo;
    takes[j.i] = { duration: tk.duration * k, words: tk.words.map(([a, b]) => [a * k, b * k]) };
  }
}

// ---- timeline
let t = LEAD, ply = 0, fply = 0, free = 0;
const beats = [], moves = [], shots = [], poses = [], fx = [];
let clipTl;
for (const [i, b] of script.beats.entries()) {
  const tk = takes[i], said = b.say.split(" "), shown = (b.show ?? b.say).split(" ");
  const words = said.map((w, k) => ({ text: shown[k], key: norm(w), t0: round(t + tk.words[k][0]), t1: round(t + tk.words[k][1]) }));
  const file = `${id}/vo-${String(i).padStart(2, "0")}.wav`;
  if (!dry) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${jobs[i].out}.wav`, "-af", `${jobs[i].tempo !== 1 ? `atempo=${jobs[i].tempo},` : ""}afade=t=in:d=0.01,areverse,afade=t=in:d=0.04,areverse`, "-ar", "48000", `public/${file}`]);
  let cursor = 0;
  const at = (word, what) => {
    if (word === undefined) return t;
    const k = words.findIndex((w, n) => n >= cursor && w.key === norm(word));
    if (k < 0) fail(`beat ${i}: no word "${word}" for ${what}`);
    cursor = k;
    return words[k].t0;
  };
  // moves start on their word, one at a time; a capture clears the board before the next move
  for (const m of b.moves ?? []) {
    const p = m.flash ? fb.plies[fply] : plies[ply];
    if (!p || p.san !== m.san) fail(`beat ${i}: expected ${p?.san}${m.flash ? " (flashback)" : ""}, the script says ${m.san}`);
    const prev = moves.at(-1);
    const t0 = round(Math.max(at(m.at, m.san) - 0.12, free + (prev?.captured ? AFTER_CAPTURE : 0.12)));
    const dur = p.mate ? 1.5 : m.flash ? FLASH_MOVE : hall ? HALL_MOVE : MOVE; // the last blow takes its time
    // a flashback's plies are numbered from 100, so they never share a number with the game's
    moves.push({ ...p, ply: m.flash ? 100 + fply : ply, beat: i, t0, t1: round(t0 + dur), ...(m.badge ? { badge: m.badge } : {}) });
    free = t0 + dur; if (m.flash) fply++; else ply++;
  }
  const end = Math.max(t + tk.duration, (b.moves?.length ? free + 0.15 : 0));
  cursor = 0;
  for (const [k, s] of (b.shots ?? []).entries()) {
    let st = s.at ? at(s.at, "shot") - 0.1 : t - 0.1;
    const first = moves.find((m) => m.beat === i && m.t0 >= st - 0.01);
    if (k === 0 && first && ["board", "clash"].includes(s.type)) st = Math.min(st, first.t0 - 0.5);
    const { at: _a, ...rest } = s;
    shots.push({ ...rest, beat: i, t: round(Math.max(0, st)) });
  }
  cursor = 0;
  // `lead`: start that many seconds early (say, to have a prop up before the cut that shows it)
  for (const p of b.poses ?? []) poses.push({ who: p.who, pose: p.pose, t: round(Math.max(0, at(p.at, "pose") - 0.2 - (p.lead ?? 0))) });
  cursor = 0;
  for (const f of b.fx ?? []) {
    const { at: _a, after, ...rest } = f;
    let ft = f.after !== undefined ? t + tk.duration + after : at(f.at, f.type);
    // a gag: on a fighter ("who"), or on a square (the one the beat's last move lands on, unless it says); it pops as
    // that move lands unless it has its own word
    if (f.type === "gag") {
      const last = moves.filter((m) => m.beat === i).at(-1);
      if (!f.who && !f.square) rest.square = last?.to ?? fail(`beat ${i}: say where the ${f.icon} gag goes ("square": "f7", or "who"): this beat has no move`);
      if (f.at === undefined && f.after === undefined && last) ft = last.t0 + 0.88 * (last.t1 - last.t0) + 0.03;
    }
    fx.push({ ...rest, beat: i, t: round(ft) });
  }
  // the spliced video: the screen fills the frame on its word; each part starts on its word (or after the line)
  if (script.clip && (script.clip.beat ?? script.beats.length - 1) === i) {
    const c = script.clip;
    cursor = 0;
    const fill = round(at(c.fill, "clip") - 0.04), lead = c.lead ?? 1.0;
    const parts = c.parts.map((q, n) => {
      const pt = n === 0 ? fill - lead : q.after !== undefined ? t + tk.duration + q.after : at(q.at, "clip part") - 0.04;
      return { t: round(pt), from: round(q.fillAt !== undefined ? q.fillAt - lead : q.from) };
    });
    clipTl = { src: c.src, t0: round(fill - lead), fill, parts, end: c.hold !== undefined ? round(parts.at(-1).t + c.hold) : undefined };
  }
  for (const h of Object.keys(b.hot ?? {})) if (!words.some((w) => norm(w.text) === h || w.key === h)) fail(`beat ${i}: no word "${h}" to colour`);
  beats.push({ i, by: b.by ?? "narrator", t0: round(t), t1: round(end), audio: file, words, hot: b.hot ?? {} });
  t = end + GAP + (b.pause ?? 0);
}
if (ply !== plies.length) fail(`the beats stop at ply ${ply} of ${plies.length}`);
if (fb && fply !== fb.plies.length) fail(`the beats stop at flashback ply ${fply} of ${fb.plies.length}`);
// the end: the last line, a short hold, and the video loops back into the hook
let duration = round(t - GAP + (script.tail ?? TAIL));
// the comment sticker: on the "cta" effect's word, or the last line (the end holds a little longer if it must, to read
// it). The domain ends in a white flash (src/battle/direct.ts: it peaks FLASH_PEAK after "undomain"): a sticker that
// would pop under it pops at its peak instead, so the park comes back with the sticker already on it.
const FLASH_PEAK = 0.12, undoAt = fx.find((f) => f.type === "undomain")?.t;
const afterFlash = (t) => (undoAt !== undefined && t > undoAt - 0.1 && t < undoAt + FLASH_PEAK ? undoAt + FLASH_PEAK : t);
let askAt;
if (ask) { const a = askTime(beats, duration, fx.find((f) => f.type === "cta")?.t, fail, afterFlash); askAt = round(a.t); duration = round(a.duration); }
// a badge shows over its piece for 1.9 s from the landing (src/battle/Overlay.tsx); every gag is over before the sticker
checkGags(fx.filter((f) => f.type === "gag").map((f) => ({ icon: f.icon, on: f.square, t: f.t, beat: f.beat })),
  moves.filter((m) => m.badge).map((m) => { const land = m.t0 + 0.88 * (m.t1 - m.t0); return { san: m.san, badge: m.badge, on: m.to, t0: land, t1: land + 1.9 }; }),
  askAt ?? duration, fail);
// the story gets going right after the hook (a promo in the hall takes its time on purpose)
if (!hall) checkPace({ firstMove: moves[0]?.t0, dry }, fail, note);
// a clip that holds past the last line sets the length (its last part plays out)
if (clipTl?.end !== undefined) { if (clipTl.end < round(t - GAP)) fail(`the clip's hold ends before the last line does`); duration = clipTl.end; }
if (clipTl) {
  const c = script.clip, src = `public/${c.src}`;
  if (!existsSync(src)) fail(`the clip ${src} isn't there: put the video in public/${c.src.split("/").slice(0, -1).join("/")}/ (see the battle docs)`);
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=width,height", "-of", "json", src], { encoding: "utf8" });
  const info = JSON.parse(r.stdout || "{}"), len = Number(info.format?.duration), v = info.streams?.find((x) => x.width);
  if (v && (v.width * 16 !== v.height * 9)) fail(`the clip is ${v.width}x${v.height}: it has to be 9:16`);
  clipTl.parts.forEach((q, n) => {
    const until = n + 1 < clipTl.parts.length ? clipTl.parts[n + 1].t : duration;
    if (until <= q.t) fail(`clip part ${n + 1} starts after the next one`);
    if (Number.isFinite(len) && q.from + (until - q.t) > len + 0.05) fail(`clip part ${n + 1} runs past the end of the video (${(q.from + until - q.t).toFixed(2)} s of ${len.toFixed(2)} s)`);
  });
  delete clipTl.end;
}
// the flashback is the "flashback" shot
const fbShot = shots.find((s) => s.type === "flashback"), fbEnd = fbShot ? shots.find((s) => s.t > fbShot.t)?.t ?? duration : undefined;
// the props: the sheets carry the games' moves, the clock runs for the side to move, the phone opens on "tap"
function props() {
  const P = script.props;
  if (!P) return undefined;
  const whoOk = (w, what) => { if (!who.includes(w)) fail(`props.${what}.who is ${who.map((x) => `"${x}"`).join(" or ")}`); };
  const out = {};
  if (P.sheet) { whoOk(P.sheet.who, "sheet"); out.sheet = { ...P.sheet, moves: main.before }; }
  if (P.oldSheet) {
    whoOk(P.oldSheet.who, "oldSheet");
    if (!fb) fail("props.oldSheet needs a \"flashback\" (its moves are the flashback's game)");
    const all = [...fb.before, ...fb.plies.map((p) => p.san), ...words(script.flashback.after)];
    const bad = moves.find((m) => m.flash && m.badge === "??");
    const mark = P.oldSheet.mark ? { ply: bad ? fb.before.length + (bad.ply - 100) : all.length - 1, note: P.oldSheet.mark.note ?? "" } : undefined;
    out.oldSheet = { ...P.oldSheet, moves: all, ...(mark ? { mark } : {}) };
  }
  if (P.clock) out.clock = { w: P.clock.w, b: P.clock.b, running: main.before.length % 2 ? "b" : "w" };
  if (P.phone) { whoOk(P.phone.who, "phone"); const tap = fx.find((f) => f.type === "tap"); out.phone = { who: P.phone.who, ...(tap ? { tap: tap.t } : {}) }; }
  return out;
}
const domain = fx.find((f) => f.type === "domain"), undomain = fx.find((f) => f.type === "undomain");
const tl = {
  id, title: script.title, duration, format: "battle",
  fighters: who.map((w) => ({ id: w, model: fighters[w].model, name: fighters[w].name, title: fighters[w].title, color: fighters[w].color, side: fighters[w].side, props: fighters[w].props ?? [], dims: dims(`public/opponents/${fighters[w].model}.glb`) })),
  pieces, plies: moves, beats, shots, poses, fx,
  ...(domain ? { domain: [domain.t, undomain?.t ?? duration + 1] } : {}),
  ...(hall ? { set: "hall", props: props() } : {}),
  ...(fbShot ? { flashback: [fbShot.t, fbEnd] } : {}),
  ...(clipTl ? { clip: clipTl } : {}),
  ...(ask ? { ask: { t: askAt, ...ask } } : {}),
};
// the captions file: its DM section written from the script, and the keyword asked for in the TikTok and Instagram captions
for (const problem of syncCaptions(`battles/${id}.captions.txt`, script, ask)) fail(problem);
// every gag seen on what it's about: in the shot, not cut away from too soon, not under a stamp or a banner
await checkGagShots(tl, fail);
// the comment sticker goes where it covers no one's face
await placeAsk(tl, script.comment?.place, fail);
if (dry) {
  mkdirSync("out/dry", { recursive: true }); writeFileSync(`out/dry/${id}.json`, JSON.stringify(tl));
  console.log(`${id} (dry): about ${Math.round(duration)}s, ${moves.length} moves, ${beats.length} lines`);
  if (!look) process.exit(0);
  console.log("--look: made-up word times, for battle:stills only (build for real before rendering)");
}
mkdirSync("src/data/battles", { recursive: true });
writeFileSync(`src/data/battles/${id}.json`, JSON.stringify(tl, null, 1));
const all = readdirSync("src/data/battles").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
writeFileSync("src/data/battles/index.ts", `// generated by scripts/battle-build.mjs\nimport type { BattleTimeline } from "../../battle/types";\n` +
  all.map((n, k) => `import b${k} from "./${n}.json";\n`).join("") + `\nexport const battles = [${all.map((_, k) => `b${k}`).join(", ")}] as unknown as BattleTimeline[];\n`);
console.log(`${id}: ${duration}s, ${moves.length} moves, ${beats.length} lines`);
for (const b of beats) console.log(b.t0.toFixed(2).padStart(6), b.t1.toFixed(2).padStart(6), (b.by === "narrator" ? "" : `[${b.by}] `) + b.words.map((w) => w.text).join(" "), "|", moves.filter((m) => m.beat === b.i).map((m) => `${m.san}@${m.t0}`).join(" "));
