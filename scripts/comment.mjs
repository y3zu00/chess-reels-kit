// The ending of a Coach Rep reel (a hall promo ends on the app instead). There's no end card and no sales line: the
// owner's numbers showed half the viewers still watching at the card, and three of every four of them gone by the end
// of it. A reel ends on its payoff and a sticker asks for a comment ("Comment LIVER"); the owner's auto-DM sends what
// the sticker promises: the whole line (the moves, from the script) or the free scan, with a link tagged for the DM.
// scripts/build.mjs checks the script with it (scripts/promo-build.mjs only its number); the captions checks write the DM
// section.
import { Chess } from "chess.js";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

/** the sticker stays up at least this long before the video ends, so its six to eight words are read (twice, at a
 *  skim): longer only means popping it on an earlier line, over the payoff */
export const ASK_MIN = 2.2;
/** the longest hold after the last word, in seconds: a still frame at the end is where people swipe away */
export const TAIL_MAX = 1;
const SENDS = ["line", "scan"], STYLES = ["a", "b", "c"];
/** neighbouring videos: the ones within this many episode numbers never promise the same gift */
const NEAR = 2;
/** the numbers of episodes made in a format the kit no longer has: nobody gets them again */
const RETIRED = { 5: "fishing-pole-trap (the duel)", 6: "wrong-grandma (the anime battle)" };
/** the site, said aloud ("Blunder Rep", "blunderrep", "dot com") */
export const SAYS_SITE = /blunder[\s-]*rep|\bdot\s+com\b|\.com\b/i;
const PAID = /\b(pro|premium|price|prices|discount|paid|subscription|trial)\b|[$€£]/i;
const brand = JSON.parse(readFileSync("brand.json", "utf8"));

export const words = (s) => (s ?? "").split(/\s+/).filter(Boolean);
const plain = (s) => words(s).map((w) => w.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "")).filter(Boolean);

/** every other episode: openings/*.json and promos/*.json, but not `file` itself */
export function others(file) {
  const out = [];
  for (const dir of ["openings", "promos"]) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".json") || `${dir}/${f}` === file) continue;
      try { out.push({ file: `${dir}/${f}`, s: JSON.parse(readFileSync(`${dir}/${f}`, "utf8")) }); } catch { /* a broken script is its own build's problem */ }
    }
  }
  return out;
}

/** two lines that are the same line: the same words, or the same first four */
export function sameLine(a, b) {
  const x = plain(a), y = plain(b);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  return x.length >= 4 && y.length >= 4 && x.slice(0, 4).join(" ") === y.slice(0, 4).join(" ");
}

/** the sticker's wording (src/Ask.tsx): the script's "style", else it turns with the episode number, so the video
 *  before and the one after always end in other words (from the id when there's no number) */
export const styleOf = (s) => s.comment?.style ?? STYLES[Number.isInteger(s.number) ? s.number % 3 : [...(s.id ?? "")].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 3];

/** The episode's number: 1 or more, and its own (a coach reel's, a promo's or a retired episode's is taken). */
export function checkNumber(script, file, fail) {
  if (!Number.isInteger(script.number) || script.number < 1) fail(`"number" is the episode's number, 1 or more: the next one after the last video posted`);
  if (RETIRED[script.number]) fail(`"number": ${script.number} was ${RETIRED[script.number]}'s: every episode keeps its own, so take the next free one`);
  for (const o of others(file)) if (o.s.number === script.number) fail(`"number": ${script.number} is ${o.file}'s already: every episode has its own`);
}

/** The script's ending: no card, the site never said aloud, a short last line of its own, a short hold after it, and a
 *  `comment` the auto-DM can keep, that the videos around it don't repeat. Returns { word, gift, send, style, place }
 *  (place only if the script says: the build picks it otherwise). A promo ends on the app instead: it isn't checked here,
 *  and the coach reels aren't checked against it. */
export function checkEnding(script, file, fail) {
  checkNumber(script, file, fail);
  script.beats.forEach((b, i) => {
    if (b.card) fail(`beat ${i}: there's no end card any more: the owner's numbers showed most of the viewers still watching leave on it. End on the payoff, with a "comment" sticker (script.md, "The ending")`);
    if (SAYS_SITE.test(b.say)) fail(`beat ${i}: a reel never says the site's name or address. The board's frame shows it, and the comment DM sends the link`);
  });
  const last = script.beats.at(-1)?.say ?? "";
  if (words(last).length > 12) fail(`the last line is ${words(last).length} words: end short and sharp, 12 words at most ("He took the knight. You took the king.")`);
  if (script.tail !== undefined && !(typeof script.tail === "number" && script.tail >= 0 && script.tail <= TAIL_MAX)) fail(`tail is 0 to ${TAIL_MAX} seconds: a long hold after the last word is where people swipe away`);
  const c = script.comment;
  if (!c || typeof c !== "object") fail(`add "comment": { "word": "LIVER", "gift": "the whole trap" }: the video ends on a sticker asking for that word, and the owner's auto-DM sends the gift (script.md, "The ending")`);
  if (typeof c.word !== "string" || !/^[A-Z][A-Z0-9]{2,11}$/.test(c.word)) fail(`comment.word is one word in capitals, 3 to 12 letters or digits, starting with a letter, like "LIVER"; not "${c.word}"`);
  if (typeof c.gift !== "string" || c.gift.trim() !== c.gift || c.gift.length < 5 || c.gift.length > 24) fail(`comment.gift is what the DM sends, 5 to 24 characters, like "the whole trap" or "a free blunder scan"`);
  if (/[.!?]$/.test(c.gift) || /^[A-Z]/.test(c.gift) && !/^[A-Z][a-z]+'s\b/.test(c.gift)) fail(`comment.gift reads inside a sentence ("I'll send you ${c.gift}"): start it in lower case, no full stop`);
  if (PAID.test(c.gift)) fail(`comment.gift is free: never Pro, a trial or a price`);
  if (c.send !== undefined && !SENDS.includes(c.send)) fail(`comment.send is "line" (the moves) or "scan" (the free scan), not "${c.send}"`);
  if (c.style !== undefined && !STYLES.includes(c.style)) fail(`comment.style is "a", "b" or "c" (src/Ask.tsx), not "${c.style}"`);
  if (c.place !== undefined && !["low", "high"].includes(c.place)) fail(`comment.place is "low" or "high", not "${c.place}"`);
  const style = styleOf(script);
  for (const o of others(file)) {
    if (o.file.startsWith("promos/")) continue;
    if (typeof o.s.comment?.word === "string" && o.s.comment.word.toUpperCase() === c.word) fail(`comment.word ${c.word} is ${o.file}'s already: every video gets its own word, so the auto-DMs never cross`);
    const theirs = (o.s.beats ?? []).filter((b) => !b.card).at(-1)?.say;
    if (theirs && sameLine(last, theirs)) fail(`the last line is too close to ${o.file}'s ("${theirs}"): every video ends its own way`);
    if (!o.s.comment || !Number.isInteger(o.s.number)) continue;
    const apart = Math.abs(o.s.number - script.number);
    if (apart <= NEAR && plain(o.s.comment.gift).join(" ") === plain(c.gift).join(" ")) fail(`comment.gift "${c.gift}" is what ${o.file} (episode ${o.s.number}) promises too: the videos around each other promise different things ("the whole trap", "the trap, move by move", "every move of it", "Morphy's whole game", "a free blunder scan")`);
    if (apart === 1 && styleOf(o.s) === style) fail(`the sticker says it the same way as ${o.file} (episode ${o.s.number}, style ${style}), the video next to it: leave "style" out (it turns with the number) or pick another`);
  }
  return { word: c.word, gift: c.gift, send: c.send ?? "line", style, ...(c.place ? { place: c.place } : {}) };
}

/** When the sticker pops, and how long the video then runs: { t, duration }. It pops on the beat marked "ask", else as
 *  the last line starts. It's up ASK_MIN at least: the end holds a little longer for it if it must (TAIL_MAX after the
 *  last word at most), and only if that's still too short does it pop on an earlier line. `beats` are the built beats,
 *  in order. */
export function askTime(beats, duration, marked, fail) {
  const longest = Math.max(duration, beats.at(-1).t1 + TAIL_MAX), at = (t) => ({ t, duration: Math.max(duration, t + ASK_MIN) });
  if (marked !== undefined) {
    const t = marked;
    if (longest - t < ASK_MIN) fail(`the comment sticker would be up for only ${(longest - t).toFixed(1)} s: ${ASK_MIN} s at least. Put it on an earlier line`);
    return at(t);
  }
  for (let k = beats.length - 1; k >= 0; k--) {
    const t = Math.max(0, beats[k].t0 - 0.05);
    if (longest - t >= ASK_MIN) return at(t);
  }
  return at(0);
}

/** the game's moves as the DM writes them, numbered from the script's first position, with the script's badges
 *  ("9.Qd8+!!"). An opening's hook may play a move before the rewind; the story's own badge is the one kept. */
export function moveList(script) {
  const g = new Chess(script.fen), line = words(script.line), badge = {};
  let ply = script.hookPly ?? 0;
  for (const b of script.beats) {
    if (b.rewind) ply = 0;
    for (const m of b.moves ?? []) { if (m.flash) continue; if (m.badge) badge[ply] = m.badge; else delete badge[ply]; ply++; }
  }
  const [, , , , , full] = g.fen().split(" ");
  let n = Number(full), black = g.turn() === "b";
  const out = [];
  line.forEach((san, i) => {
    const m = g.move(san);
    const text = m.san + (badge[i] ?? "");
    if (!black) out.push(`${n}.${text}`);
    else { out.push(i === 0 ? `${n}...${text}` : text); n++; }
    black = !black;
  });
  return out.join(" ");
}

/** the free scan, tagged with where the click came from (YouTube's pinned comment uses the Shorts link, as in LINKS) */
const link = (id, source, medium = "dm") => `https://${brand.url}/start?src=reel&utm_source=${source}&utm_medium=${medium}&utm_campaign=reels&utm_content=${id}`;
/** the captions file's DM section: what to set up, and the message itself (in an opening, the moves are checked
 *  against the game like every other move in the file) */
export function dmSection(script, ask) {
  const id = script.id;
  const body = ask.send === "line"
    ? [`Here's ${ask.gift}, as promised 👇`, moveList(script), `Find the blunders in your own games, free, no password: ${link(id, "instagram")}`]
    : [`Here's ${ask.gift}, as promised 👇`, `Type your username, no password needed: ${link(id, "instagram")}`];
  return [
    "COMMENT TO DM (SET UP THE AUTO-DM BEFORE POSTING)",
    `Keyword: ${ask.word}`,
    `The video promises: ${ask.gift}`,
    "Instagram DM, sent to everyone who comments the keyword:",
    ...body,
    `TikTok DM: the same message, with this link instead: ${link(id, "tiktok")}`,
    `YouTube has no DMs: pin a comment with the same message and this link: ${link(id, "youtube", "shorts")}`,
  ].join("\n");
}

/** The captions file has the DM section exactly as dmSection() writes it (it's written in if it's missing or out of
 *  date), and the TikTok and Instagram captions both name the keyword. Returns what's wrong (empty when nothing). */
export function syncCaptions(capFile, script, ask) {
  if (!ask || !existsSync(capFile)) return [];
  const raw = readFileSync(capFile, "utf8"), crlf = raw.includes("\r\n");
  let text = raw.replace(/\r\n/g, "\n");
  const want = dmSection(script, ask), HEAD = "COMMENT TO DM (SET UP THE AUTO-DM BEFORE POSTING)";
  const at = text.indexOf(HEAD);
  if (at >= 0) {
    const end = text.indexOf("\n\n\n", at);
    text = text.slice(0, at) + want + (end >= 0 ? text.slice(end) : "\n");
  } else {
    const before = text.search(/^BEFORE POSTING/m);
    text = before >= 0 ? text.slice(0, before) + want + "\n\n\n" + text.slice(before) : text.replace(/\s*$/, "\n\n\n") + want + "\n";
  }
  const problems = [];
  if (text !== raw.replace(/\r\n/g, "\n")) { writeFileSync(capFile, crlf ? text.replace(/\n/g, "\r\n") : text); console.log(`captions: wrote the COMMENT TO DM section into ${capFile} (from the script)`); }
  const section = (name, next) => { const a = text.indexOf(`${name}\n`); if (a < 0) return null; const b = text.indexOf(`\n${next}`, a); return text.slice(a, b < 0 ? undefined : b); };
  for (const [name, next] of [["TIKTOK", "INSTAGRAM / FACEBOOK REELS"], ["INSTAGRAM / FACEBOOK REELS", "YOUTUBE SHORTS TITLE"]]) {
    const s = section(name, next);
    if (s === null) problems.push(`captions: there's no ${name} section`);
    else if (!new RegExp(`\\b${ask.word}\\b`).test(s)) problems.push(`captions: the ${name} caption doesn't ask for the keyword: add "Comment ${ask.word} and I'll send you ${ask.gift} 👇"`);
    else if (!s.toLowerCase().includes(ask.gift.toLowerCase())) problems.push(`captions: the ${name} caption asks for ${ask.word} but doesn't promise what the sticker does, "${ask.gift}": "Comment ${ask.word} and I'll send you ${ask.gift} 👇"`);
  }
  return problems;
}
