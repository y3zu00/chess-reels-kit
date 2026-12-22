// A video's script -> voiceover + timeline. node scripts/build.mjs <id>
// --dry (npm run check) does everything but the voice: no key, no internet, no credits, with made-up word times -> out/dry/<id>.json
// 1. replays the line with chess.js (any illegal move, or a beat that disagrees with the line, stops the build)
// 2. generates the narration with ElevenLabs (cached: only a changed text or voice costs credits)
// 3. places every beat, word, move, arrow and camera shot in time -> src/data/<id>.json
// The hook and the ending have their own rules (scripts/hooks.mjs, scripts/comment.mjs): checked before any voice is made.
import { Chess } from "chess.js";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { speak } from "./eleven.mjs";
import { checkGagShots, placeAsk } from "./gag-check.mjs";
import { checkGags, GAGS } from "./gags.mjs";
import { askTime, checkEnding } from "./comment.mjs";
import { checkHook, checkPace } from "./hooks.mjs";

const id = process.argv[2], dry = process.argv.includes("--dry");
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("the id is lowercase letters, numbers and dashes, like queen-blunder");
const script = JSON.parse(readFileSync(`openings/${id}.json`, "utf8"));
if (script.id !== id) throw new Error(`openings/${id}.json says its id is ${script.id}`);
const GAP = 0.14, LEAD = 0.12, TAIL = 0.5, MOVE_GAP = 0.3, ARROW = 0.34; // every move is announced by an arrow first
const round = (x) => Math.round(x * 1000) / 1000;
const fail = (m) => { throw new Error(`${id}: ${m}`); };
const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}+#-]/gu, "").replace(/[+#]$/, "");
const sq = (s) => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const note = (m) => console.log(`note: ${m}`);

// ---- the script's fields, checked before any voice is made (a typo here would otherwise only show up as a broken render)
const one = (v, allowed, what) => { if (v !== undefined && !allowed.includes(v)) fail(`${what} is ${allowed.map((x) => `"${x}"`).join(" or ")}, not "${v}"`); };
one(script.format, ["coach", "duel"], "format");
one(script.side, ["w", "b"], "side");
one(script.music, ["mountain-king", "turca"], "music");
if (script.opponent !== undefined) {
  if (script.format !== "duel") fail("an opponent sits at the desk in a duel only: add \"format\": \"duel\"");
  if (!/^[a-z0-9-]+$/.test(script.opponent) || !existsSync(`public/opponents/${script.opponent}.glb`)) fail(`opponent: there's no public/opponents/${script.opponent}.glb (scripts/make-opponent.py makes one)`);
}
for (const [i, b] of script.beats.entries()) {
  one(b.mood, Object.keys(JSON.parse(readFileSync("brand.json", "utf8")).moods), `beat ${i}: mood`);
  one(b.stampTone, ["good", "bad"], `beat ${i}: stampTone`);
  for (const m of b.moves ?? []) { one(m.badge, ["??", "!!", "!", "?"], `beat ${i}: badge`); one(m.punch, [true, false], `beat ${i}: punch`); }
  for (const g of b.gags ?? []) {
    if (!g.icon) fail(`beat ${i}: a gag needs an icon: ${GAGS.join(", ")}`);
    one(g.icon, GAGS, `beat ${i}: gag icon`);
    if (g.on !== undefined && !/^[a-h][1-8]$/.test(g.on)) fail(`beat ${i}: a gag's "on" is a square like "f7", not "${g.on}"`);
  }
  for (const a of b.arrows ?? []) one(a.tone, ["white", "black", "danger"], `beat ${i}: arrow tone`);
  for (const [w, h] of Object.entries(b.hot ?? {})) one(h, ["good", "bad", "gold"], `beat ${i}: hot "${w}"`);
  if (b.grey && !b.greyEnd) fail(`beat ${i}: grey needs a greyEnd word`);
  one(b.ask, [true], `beat ${i}: ask`);
  one(b.solo, [true], `beat ${i}: solo`);
  for (const w of (b.show ?? b.say).split(" ")) if (w.length > 24) fail(`beat ${i}: "${w}" is too long for a caption line`);
}
if (script.beats.every((b) => b.solo)) fail(`"solo" is for a line or two (like the hook): the rest is one take, so it flows`);
if (script.beats.filter((b) => b.ask).length > 1) fail(`"ask" goes on one beat: the comment sticker pops once and stays to the end`);
// the hook and the ending (scripts/hooks.mjs, scripts/comment.mjs)
const ask = checkEnding(script, `openings/${id}.json`, fail);
checkHook(script, `openings/${id}.json`, script.format === "duel" ? "duel" : "coach", fail, note);

// ---- chess: every ply of the line, with stable piece ids ("wNb1" = the piece that started on b1)
const game = new Chess(script.fen); // a puzzle can start from any position
const ids = {};
const pieces = [];
for (const row of game.board()) for (const p of row) if (p) {
  const pid = `${p.color}${p.type}${p.square}`;
  ids[p.square] = pid;
  pieces.push({ id: pid, type: p.type, color: p.color, home: sq(p.square) });
}
const plies = [];
const states = [{ ...ids }];
for (const san of script.line.split(/\s+/)) {
  const legal = game.moves().length;
  const m = game.move(san);
  if (m.san !== san) fail(`write ${san} as ${m.san}`);
  if (m.promotion) fail("promotion isn't supported yet");
  const capSq = m.captured ? (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) : null;
  const ply = { san, color: m.color, type: m.piece, piece: ids[m.from], from: m.from, to: m.to, captured: capSq ? ids[capSq] : null,
    check: game.inCheck(), mate: game.isCheckmate(), legal };
  if (capSq) delete ids[capSq];
  ids[m.to] = ids[m.from]; delete ids[m.from];
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const r = m.to[1], [rf, rt] = m.isKingsideCastle() ? ["h" + r, "f" + r] : ["a" + r, "d" + r];
    ply.rook = { piece: ids[rf], from: rf, to: rt };
    ids[rt] = ids[rf]; delete ids[rf];
  }
  if (ply.check) {
    const k = game.findPiece({ type: "k", color: game.turn() })[0];
    ply.king = k; ply.checkers = game.attackers(k, m.color);
  }
  plies.push(ply); states.push({ ...ids });
}

// ---- voice
if (!dry) for (const d of [`voice-cache/${id}`, `public/${id}`]) mkdirSync(d, { recursive: true });
const tempo = script.tempo ?? 1;
if (typeof tempo !== "number" || !(tempo >= 0.5 && tempo <= 2)) fail("tempo must be a number from 0.5 to 2");
const takeHash = (text) => createHash("sha1").update(JSON.stringify([text, script.voice])).digest("hex").slice(0, 10);
/** A take already made, in this voice, whose words include `text` whole (a line taken out of a script, or the lines
 *  after a hook made again on its own): its slice of that take, so nothing is paid for twice. */
function within(text) {
  const dir = `voice-cache/${id}`;
  if (!existsSync(dir)) return null;
  for (const f of readdirSync(dir).filter((f) => /^[0-9a-f]{10}\.json$/.test(f)).sort()) {
    const base = f.slice(0, -5), al = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
    if (!Array.isArray(al.characters)) continue;
    const full = al.characters.join("");
    if (full === text || takeHash(full) !== base) continue; // only takes made with this script's voice
    for (let off = full.indexOf(text); off >= 0; off = full.indexOf(text, off + 1)) {
      const end = off + [...text].length;
      if ((off === 0 || full[off - 1] === " ") && (end === full.length || full[end] === " ")) return { base, off, end, al };
    }
  }
  return null;
}
async function take(text) {
  if (dry) { const n = [...text].length, per = 0.066 / tempo; return { wav: null, silences: [], S: Array.from({ length: n }, (_, i) => i * per), E: Array.from({ length: n }, (_, i) => (i + 1) * per) }; }
  const hash = takeHash(text);
  let cache = `voice-cache/${id}/${hash}`, part = null;
  if (!existsSync(`${cache}.json`) && (part = within(text))) { cache = `voice-cache/${id}/${part.base}`; console.log(`the voiceover is part of an earlier take (${part.base}): no new voice needed`); }
  if (!existsSync(`${cache}.json`)) {
    console.log(`generating the voiceover (${text.length} characters)`);
    const r = await speak(text, script.voice);
    writeFileSync(`${cache}.mp3`, Buffer.from(r.audio_base64, "base64"));
    writeFileSync(`${cache}.json`, JSON.stringify(r.alignment));
  }
  const al = JSON.parse(readFileSync(`${cache}.json`, "utf8"));
  const [o0, o1] = part ? [part.off, part.end] : [0, al.characters.length];
  if (al.characters.slice(o0, o1).join("") !== text) fail("the voice alignment doesn't match the narration");
  // Tighten the delivery (pitch stays the same), then find the real silences: the alignment's ends include trailing air.
  const wav = `${cache}-x${tempo}.wav`;
  if (!existsSync(wav)) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${cache}.mp3`, "-af", `atempo=${tempo}`, "-ar", "48000", wav]);
  const detect = spawnSync("ffmpeg", ["-hide_banner", "-i", wav, "-af", "silencedetect=n=-40dB:d=0.1", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const S = al.character_start_times_seconds.map((x) => x / tempo), E = al.character_end_times_seconds.map((x) => x / tempo);
  // a slice of a longer take: its first line starts after the word before it ends, its last ends before the next one starts
  return { wav, S: S.slice(o0, o1), E: E.slice(o0, o1), floor: o0 > 1 ? E[o0 - 2] + 0.005 : 0, ceil: o1 + 1 < S.length ? S[o1 + 1] : undefined,
    silences: [...detect.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]) };
}
// One take for the whole narration, so it flows. A "solo" line gets a take of its own and stays out of this one, so a
// new hook on an old video pays only for the hook: the other lines are still part of the old take (see within).
const rest = script.beats.filter((b) => !b.solo).map((b) => b.say).join(" ");
const whole = rest ? await take(rest) : null;

// ---- timeline
let pos = 0, t = LEAD, ply = script.hookPly ?? 0;
const beats = [], moves = [], arrows = [], marks = [], rewinds = [], shots = [], greys = [], countdowns = [], gags = [];
let toppleAt;
const hook = script.hookPly !== undefined;
const startState = Object.fromEntries(Object.entries(states[hook ? script.hookPly : 0]).map(([s, p]) => [p, sq(s)]));
let free = 0; // when the board is next free to move
for (const [i, b] of script.beats.entries()) {
  const chars = [...b.say].length;
  const tk = b.solo ? await take(b.say) : whole, { wav: voiceWav, S, E, silences } = tk;
  const first = b.solo ? 0 : pos, last = first + chars - 1;
  if (!b.solo) pos += chars + 1;
  const prevEnd = first ? E[first - 2] : 0;
  const a0 = Math.max(S[first] - 0.05, first ? prevEnd + 0.005 : tk.floor ?? 0);
  const nextStart = last + 2 < S.length ? S[last + 2] : tk.ceil ?? E[last] + 0.4;
  // the quiet after the line starts once its last word has started, so a short last word after a pause ("to... c7.") is kept
  const lastWord = last - [...b.say.split(" ").at(-1)].length + 1;
  const quiet = silences.filter(([s0, s1]) => s0 > Math.max(S[last] - 0.25, S[lastWord]) && s0 < nextStart && s1 > E[last] - 0.2).at(0);
  const a1 = quiet ? Math.min(quiet[0] + 0.1, quiet[1]) : Math.max(E[last], nextStart - 0.02);
  const file = `${id}/vo-${String(i).padStart(2, "0")}.wav`;
  if (!dry) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", voiceWav, "-af",
    `atrim=${a0}:${a1},asetpts=PTS-STARTPTS,afade=t=in:d=0.012,afade=t=out:st=${Math.max(0, a1 - a0 - 0.05)}:d=0.05`, "-ar", "48000", `public/${file}`]);

  const said = b.say.split(" "), shown = (b.show ?? b.say).split(" ");
  if (said.length !== shown.length) fail(`beat ${i}: say and show have different word counts`);
  let c = first;
  const words = said.map((w, k) => {
    const c0 = c, c1 = c + [...w].length - 1;
    c = c1 + 2;
    return { text: shown[k], key: norm(w), t0: round(t + S[c0] - a0), t1: round(t + E[c1] - a0) };
  });
  let cursor = 0;
  const at = (word, what) => {
    const k = words.findIndex((w, n) => n >= cursor && w.key === norm(word));
    if (k < 0) fail(`beat ${i}: no word "${word}" for ${what}`);
    return (cursor = k, words[k].t0);
  };

  if (b.rewind) {
    const t0 = round(Math.max(at(b.rewind, "rewind"), free + 0.1));
    const undo = plies.slice(0, ply).reverse().flatMap((p) => [
      { piece: p.piece, to: p.from, hop: p.type === "n", captured: p.captured },
      ...(p.rook ? [{ piece: p.rook.piece, to: p.rook.from, hop: false, captured: null }] : []),
    ]);
    rewinds.push({ t0, t1: round(t0 + 1.5), undo });
    free = t0 + 1.5; ply = 0;
  }
  cursor = 0;
  const involved = [];
  for (const m of b.moves ?? []) {
    const p = plies[ply];
    if (!p || p.san !== m.san) fail(`beat ${i}: expected ${p?.san}, the script says ${m.san}`);
    const [f, g] = [sq(p.from), sq(p.to)];
    const dist = Math.hypot(f[0] - g[0], f[1] - g[1]);
    const dur = Math.min(0.72, 0.4 + dist * 0.05);
    const t0 = round(Math.max(at(m.at, m.san) - 0.06, free + (plies[ply - 1]?.captured && moves.at(-1)?.ply === ply - 1 ? 0.5 : MOVE_GAP))); // a captured piece clears the board first
    moves.push({ ...p, ply, beat: i, t0, t1: round(t0 + dur), lead: round(Math.max(0, Math.min(ARROW, t0 - free))), ...(m.badge ? { badge: m.badge } : {}), ...(m.punch !== undefined ? { punch: m.punch } : {}) });
    free = t0 + dur; ply++;
    involved.push(p.from, p.to);
  }
  cursor = 0;
  for (const a of b.arrows ?? []) {
    arrows.push({ from: a.from, to: a.to, tone: a.tone ?? "white", t0: round(Math.max(at(a.at, "arrow"), (b.moves ? free - 0.05 : 0))), beat: i });
    involved.push(a.from, a.to);
  }
  cursor = 0;
  for (const m of b.marks ?? []) { marks.push({ squares: m.squares, t0: round(at(m.at, "mark")), beat: i }); involved.push(...m.squares); }
  // a gag: on its word, or as the beat's last move lands; on its square, or the square that move lands on
  cursor = 0;
  for (const g of b.gags ?? []) {
    const last = moves.filter((m) => m.beat === i).at(-1);
    const on = g.on ?? last?.to ?? fail(`beat ${i}: say which square the ${g.icon} gag goes on ("on": "f7"): this beat has no move`);
    gags.push({ icon: g.icon, on, t: round(g.at !== undefined ? at(g.at, "gag") : last ? last.t1 + 0.03 : t), beat: i });
  }

  const end = Math.max(t + a1 - a0, free - 0.02);
  if (b.grey) { cursor = 0; const g0 = at(b.grey, "grey"); greys.push({ t0: g0, t1: round(at(b.greyEnd, "grey end")) }); }
  if (b.topple) toppleAt = round(end + 0.1);
  for (const h of Object.keys(b.hot ?? {})) if (!words.some((w) => norm(w.text) === h)) fail(`beat ${i}: no word "${h}" to colour`);
  if (b.stamp && !words.map((w) => w.text).join(" ").includes(b.stamp)) fail(`beat ${i}: "${b.stamp}" isn't in what's shown`);
  beats.push({ i, t0: round(t), t1: round(end), audio: file, words, mood: b.mood ?? beats.at(-1)?.mood ?? "idle", hot: b.hot ?? {}, ...(b.stamp ? { stamp: b.stamp, ...(b.stampTone ? { stampTone: b.stampTone } : {}) } : {}), ...(b.ask ? { ask: true } : {}) });
  // a beat that opens with a move needs the camera there first
  const firstMove = moves.find((m) => m.beat === i);
  shots.push({ beat: i, t: round(firstMove ? Math.min(t, firstMove.t0 - 0.5) : t), involved, ...(b.cam ?? {}) });
  t = end + GAP + (b.pause ?? 0);
  // "your turn": a silent clock after the question, before the answer
  if (b.countdown) { countdowns.push({ t0: round(t), t1: round(t + b.countdown) }); t += b.countdown + 0.2; }
  for (const a of arrows) if (a.beat === i) a.t1 = round(t - 0.05);
  for (const m of marks) if (m.beat === i) m.t1 = round(t - 0.05);
}
if (ply !== plies.length) fail(`the beats stop at ply ${ply} of ${plies.length}`);
// The end: the last line, then a short hold (the king falling, if it falls after it), and the video loops back to the hook
const mate = moves.find((m) => m.mate);
const falls = mate ? (toppleAt ?? beats.at(-1).t0 - 0.1) + 1.15 : 0; // src/anim.ts: the king takes 1 s to fall
// the comment sticker: on the beat marked "ask", or the last line (the end holds a little longer if it must, to read it)
const asked = askTime(beats, round(Math.max(t - GAP + (script.tail ?? TAIL), falls)), beats.find((b) => b.ask) ? beats.find((b) => b.ask).t0 - 0.05 : undefined, fail);
const askAt = round(asked.t), duration = round(asked.duration);
checkGags(gags, moves.filter((m) => m.badge).map((m) => ({ san: m.san, badge: m.badge, on: m.to, t0: m.t1 - 0.04,
  t1: Math.min(...moves.filter((q) => q.t0 > m.t0 + 1e-3).map((q) => q.t0), ...rewinds.filter((r) => r.t0 > m.t0).map((r) => r.t0), duration) + 0.25 })),
  askAt, fail);
// the story gets going right after the hook
const story = rewinds.length ? moves.find((m) => m.t0 > rewinds[0].t0) : moves.find((m) => m.beat > 0 || script.hookPly === undefined);
checkPace({ rewind: rewinds[0]?.t0, firstMove: story?.t0, puzzle: !!script.beats[0].countdown, dry }, fail, note);

const tl = { id, title: script.title, duration, pieces, startState, beats, moves, arrows, marks, rewinds, shots, greys, ask: { t: askAt, ...ask }, ...(countdowns.length ? { countdowns } : {}), ...(gags.length ? { gags } : {}), ...(script.side === "b" ? { side: "b" } : {}), ...(script.format === "duel" ? { format: "duel" } : {}), ...(script.opponent ? { opponent: script.opponent } : {}), ...(toppleAt ? { toppleAt } : {}) };
// every gag seen on its square: the camera shows it, and doesn't move off it too soon
await checkGagShots(tl, fail);
// the comment sticker goes where it covers nothing the end is about (the mated king, the escape squares)
await placeAsk(tl, script.comment.place, fail);
if (dry) { mkdirSync("out/dry", { recursive: true }); writeFileSync(`out/dry/${id}.json`, JSON.stringify(tl)); console.log(`${id} (dry): about ${Math.round(duration)}s, ${moves.length} moves, ${beats.length} beats, ${script.beats.map((b) => b.say).join(" ").length} characters to speak`); process.exit(0); }
mkdirSync("src/data", { recursive: true });
writeFileSync(`src/data/${id}.json`, JSON.stringify(tl, null, 1));
const all = readdirSync("src/data").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
writeFileSync("src/data/index.ts", `// generated by scripts/build.mjs\nimport type { Timeline } from "../types";\n` +
  all.map((n, k) => `import t${k} from "./${n}.json";\n`).join("") + `\nexport const timelines = [${all.map((_, k) => `t${k}`).join(", ")}] as unknown as Timeline[];\n`);
console.log(`${id}: ${duration}s, ${moves.length} moves, ${beats.length} beats`);
for (const b of beats) console.log(b.t0.toFixed(2).padStart(6), b.words.map((w) => w.text).join(" "), "|", moves.filter((m) => m.beat === b.i).map((m) => `${m.san}@${m.t0}`).join(" "));
