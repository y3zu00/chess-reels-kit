// A battle reel's script -> voices + timeline. node scripts/battle-build.mjs <id> [--dry]
// --dry (npm run battle:check) does everything but the voice: no key, no internet, made-up word times.
// 1. replays the line with chess.js (an illegal move, or a beat that disagrees with the line, stops the build)
// 2. voices every line: ElevenLabs when the key is set and the speaker has an `eleven` voice, otherwise the free local
//    voice (Kokoro + faster-whisper, scripts/local-voice.py). Both are cached: only changed words cost anything.
// 3. places every word, move, shot, pose and effect in time -> src/data/battles/<id>.json
import { Chess } from "chess.js";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { key, speak } from "./eleven.mjs";
import { dims } from "./glb-dims.mjs";

const id = process.argv.slice(2).find((a) => !a.startsWith("--")), dry = process.argv.includes("--dry");
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("usage: node scripts/battle-build.mjs <id>   (battles/<id>.json)");
const script = JSON.parse(readFileSync(`battles/${id}.json`, "utf8"));
if (script.id !== id) throw new Error(`battles/${id}.json says its id is ${script.id}`);
const fail = (m) => { throw new Error(`${id}: ${m}`); };
const round = (x) => Math.round(x * 1000) / 1000;
const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}+#-]/gu, "").replace(/[+#]$/, "");
const sq = (s) => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const LEAD = 0.12, GAP = 0.1, TAIL = 0.6, MOVE = 0.95, AFTER_CAPTURE = 0.3, CARD_MIN = 3.2;

// ---- what the script may say, checked before any voice is made
const SHOTS = ["face", "hero", "over", "board", "clash", "piece", "reveal", "drop", "top", "pin", "versus"];
const POSES = ["idle", "cane", "cross", "point", "cast", "summon", "laugh", "shock", "defeat"];
const FX = ["banner", "technique", "impact", "mark", "power", "hush", "domain", "undomain", "counter", "stamp", "beam", "cta"];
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
  for (const f of b.fx ?? []) { one(f.type, FX, `beat ${i}: fx`); one(f.who, who, `beat ${i}: fx who`); }
  for (const m of b.moves ?? []) one(m.badge, ["??", "!!", "!", "?", "?!"], `beat ${i}: badge`);
  for (const [w, h] of Object.entries(b.hot ?? {})) one(h, ["good", "bad", "gold"], `beat ${i}: hot "${w}"`);
  if ((b.show ?? b.say).split(" ").length !== b.say.split(" ").length) fail(`beat ${i}: say and show have different word counts`);
  for (const w of (b.show ?? b.say).split(" ")) if (w.length > 16) fail(`beat ${i}: "${w}" is too long for a caption`);
}

// ---- chess: every ply, with stable piece ids ("wNb1" = the piece that started on b1)
const game = new Chess(script.fen);
const ids = {}, pieces = [];
for (const row of game.board()) for (const p of row) if (p) { const pid = `${p.color}${p.type}${p.square}`; ids[p.square] = pid; pieces.push({ id: pid, type: p.type, color: p.color, home: sq(p.square) }); }
const plies = [];
for (const san of script.line.split(/\s+/)) {
  const m = game.move(san);
  if (m.san !== san) fail(`write ${san} as ${m.san}`);
  if (m.promotion) fail("promotion isn't supported yet");
  if (m.isKingsideCastle() || m.isQueensideCastle()) fail("castling isn't supported in battles yet");
  const capSq = m.captured ? (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) : null;
  const ply = { san, color: m.color, type: m.piece, piece: ids[m.from], from: m.from, to: m.to, captured: capSq ? ids[capSq] : null, check: game.inCheck(), mate: game.isCheckmate() };
  if (capSq) delete ids[capSq];
  ids[m.to] = ids[m.from]; delete ids[m.from];
  if (ply.check) { ply.king = game.findPiece({ type: "k", color: game.turn() })[0]; ply.checkers = game.attackers(ply.king, m.color); }
  plies.push(ply);
}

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
if (dry) for (const j of jobs) { const per = 0.068 / (j.speed ?? 1); let c = 0; takes[j.i] = { duration: j.text.length * per, words: j.words.map((w) => { const t0 = c * per; c += w.length + 1; return [t0, t0 + w.length * per]; }) }; }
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
let t = LEAD, ply = 0, free = 0;
const beats = [], moves = [], shots = [], poses = [], fx = [];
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
    const p = plies[ply];
    if (!p || p.san !== m.san) fail(`beat ${i}: expected ${p?.san}, the script says ${m.san}`);
    const prev = moves.at(-1);
    const t0 = round(Math.max(at(m.at, m.san) - 0.12, free + (prev?.captured ? AFTER_CAPTURE : 0.12)));
    const dur = p.mate ? 1.5 : MOVE; // the last blow takes its time
    moves.push({ ...p, ply, beat: i, t0, t1: round(t0 + dur), ...(m.badge ? { badge: m.badge } : {}) });
    free = t0 + dur; ply++;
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
  for (const p of b.poses ?? []) poses.push({ who: p.who, pose: p.pose, t: round(Math.max(0, at(p.at, "pose") - 0.2)) });
  cursor = 0;
  for (const f of b.fx ?? []) { const { at: _a, ...rest } = f; fx.push({ ...rest, beat: i, t: round(at(f.at, f.type)) }); }
  for (const h of Object.keys(b.hot ?? {})) if (!words.some((w) => norm(w.text) === h || w.key === h)) fail(`beat ${i}: no word "${h}" to colour`);
  if (b.card && shots.length && shots.at(-1).beat !== i) shots.push({ type: "card", beat: i, t: round(t - 0.25) });
  const tEnd = b.card ? Math.max(end, t + CARD_MIN) : end;
  beats.push({ i, by: b.by ?? "narrator", t0: round(t), t1: round(tEnd), audio: file, words, hot: b.hot ?? {}, ...(b.card ? { card: true } : {}) });
  t = tEnd + GAP + (b.pause ?? 0);
}
if (ply !== plies.length) fail(`the beats stop at ply ${ply} of ${plies.length}`);
const duration = round(t - GAP + TAIL);
const domain = fx.find((f) => f.type === "domain"), undomain = fx.find((f) => f.type === "undomain");
const tl = {
  id, title: script.title, duration, format: "battle",
  fighters: who.map((w) => ({ id: w, model: fighters[w].model, name: fighters[w].name, title: fighters[w].title, color: fighters[w].color, side: fighters[w].side, props: fighters[w].props ?? [], dims: dims(`public/opponents/${fighters[w].model}.glb`) })),
  pieces, plies: moves, beats, shots, poses, fx,
  ...(domain ? { domain: [domain.t, undomain?.t ?? duration + 1] } : {}),
};
if (dry) { mkdirSync("out/dry", { recursive: true }); writeFileSync(`out/dry/${id}.json`, JSON.stringify(tl)); console.log(`${id} (dry): about ${Math.round(duration)}s, ${moves.length} moves, ${beats.length} lines`); process.exit(0); }
mkdirSync("src/data/battles", { recursive: true });
writeFileSync(`src/data/battles/${id}.json`, JSON.stringify(tl, null, 1));
const all = readdirSync("src/data/battles").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
writeFileSync("src/data/battles/index.ts", `// generated by scripts/battle-build.mjs\nimport type { BattleTimeline } from "../../battle/types";\n` +
  all.map((n, k) => `import b${k} from "./${n}.json";\n`).join("") + `\nexport const battles = [${all.map((_, k) => `b${k}`).join(", ")}] as unknown as BattleTimeline[];\n`);
console.log(`${id}: ${duration}s, ${moves.length} moves, ${beats.length} lines`);
for (const b of beats) console.log(b.t0.toFixed(2).padStart(6), b.t1.toFixed(2).padStart(6), (b.by === "narrator" ? "" : `[${b.by}] `) + b.words.map((w) => w.text).join(" "), "|", moves.filter((m) => m.beat === b.i).map((m) => `${m.san}@${m.t0}`).join(" "));
