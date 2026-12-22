// The hook: the first line, and the seconds around it. On the owner's 29-second reel a quarter of the viewers were gone
// 2 seconds in, and 40% by second 5, while almost nobody left in the middle. So every hook is short, says what's at
// stake, never greets or names the site, isn't another video's hook again, and the story gets moving right after it.
// The overlays put the whole hook on screen from the first frame and the camera is already moving on it; this checks
// the words. scripts/build.mjs and scripts/battle-build.mjs call it.
import { others, SAYS_SITE, words } from "./comment.mjs";

export const HOOK_WORDS = 12;
/** the whole hook fits on screen at once: the coach's bubble (three lines in smaller type), a duel's word tiles (three
 *  rows), a battle's captions (three lines) */
export const HOOK_CHARS = { coach: 52, duel: 48, battle: 50 };
/** the openers people scroll past: a greeting, throat-clearing, a question that only promises something */
const OPENER = /^(hey|hi|hello|yo|welcome|today|so|ok|okay|alright|guys|in this video|let me|let's|have you ever|did you know|what's up|here's a|here is a)\b/i;
/** a stake: a number, or a word that says something's won, lost or hidden */
const STAKE = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|mate|checkmate|blunder\w*|trap\w*|free|queen|king|lose|loses|lost|win|wins|won|never|don't|wrong|sacrific\w*|hung|hangs|elo|only|every|nobody|grandmaster\w*|challenged)\b/i;
/** how fast the story starts: the rewind by this second, the first move of the story by this one */
const REWIND_BY = 5, MOVE_BY = 8;

const plain = (s) => words(s).map((w) => w.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "")).filter(Boolean);
/** two hooks that are the same hook: the same first three words, or mostly the same words */
export function sameHook(a, b) {
  const x = plain(a), y = plain(b);
  if (x.length >= 3 && y.length >= 3 && x.slice(0, 3).join(" ") === y.slice(0, 3).join(" ")) return true;
  const cx = new Set(x.filter((w) => w.length >= 4)), cy = new Set(y.filter((w) => w.length >= 4));
  if (cx.size < 2 || cy.size < 2) return false;
  const both = [...cx].filter((w) => cy.has(w)).length;
  return both / new Set([...cx, ...cy]).size >= 0.6;
}

/** The hook's words. `kind`: coach, duel, battle or hall (a promo in the hall follows its brief: only notes, and it
 *  mustn't repeat another video's hook). `note` prints advice that doesn't stop the build. */
export function checkHook(script, file, kind, fail, note) {
  const hook = script.beats[0], said = hook?.say ?? "", shown = hook?.show ?? said;
  if (!hook) fail("there are no beats");
  const n = words(said).length, strict = kind !== "hall", say = strict ? fail : note;
  if (n > HOOK_WORDS) say(`the hook is ${n} words: ${HOOK_WORDS} at most, so it's said in about 3 seconds and fits on screen whole ("Never fall for this.", "One wrong king move here, and it's mate in three.")`);
  if (OPENER.test(said.trim())) say(`the hook opens with "${said.match(OPENER)[0]}": open on the stake instead (style.md, "Hooks")`);
  if (strict && SAYS_SITE.test(said)) fail("the hook never says the site");
  if (strict && shown.length > HOOK_CHARS[kind]) fail(`the hook shows ${shown.length} characters: it's on screen whole from the first frame, which holds ${HOOK_CHARS[kind]}. Say it in fewer words`);
  if (!STAKE.test(said)) note(`the hook has no stake in it (a number, mate, a trap, a blunder, the queen…): "${said}"`);
  for (const o of others(file)) {
    const theirs = o.s.beats?.[0]?.say;
    if (theirs && sameHook(said, theirs)) fail(`the hook is too close to ${o.file}'s ("${theirs}"): every video opens its own way. Pick another kind of hook (style.md, "Hooks")`);
  }
  // in an opening, what the hook points at shows by its fourth word: an arrow, a move, a mark or a gag on the board. A
  // duel with an opponent may open on him instead (his face over the board, pushing in: src/anim.ts)
  if (kind === "coach" || kind === "duel") {
    const ats = [...(hook.moves ?? []), ...(hook.arrows ?? []), ...(hook.marks ?? []), ...(hook.gags ?? [])].map((x) => x.at).filter((a) => a !== undefined);
    const key = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}+#-]/gu, "").replace(/[+#]$/, "");
    const idx = ats.map((a) => words(said).findIndex((w) => key(w) === key(a))).filter((i) => i >= 0);
    if (!idx.length && !(kind === "duel" && script.opponent)) fail(`nothing happens on the board in the hook: give it an arrow, a move or a mark on one of its first four words (the king it mates, the piece it's about), so the board moves in the first second`);
    if (idx.length && Math.min(...idx) > 3) fail(`the hook's first arrow, move or mark comes on word ${Math.min(...idx) + 1} ("${words(said)[Math.min(...idx)]}"): put it on one of the first four, so the board moves in the first second`);
  }
}

/** How fast the story gets going after the hook (from the built timeline). Before the voice exists (`dry`), it stops
 *  the build; after, it only warns: the voice is paid for by then. */
export function checkPace({ rewind, firstMove, puzzle, dry }, fail, note) {
  const say = dry ? fail : note;
  if (rewind !== undefined && rewind > REWIND_BY) say(`the rewind starts at ${rewind.toFixed(1)} s: by ${REWIND_BY} s, or the viewers who came for the hook leave while it's set up. Shorten the first two lines`);
  if (!puzzle && firstMove !== undefined && firstMove > MOVE_BY) say(`the story's first move comes at ${firstMove.toFixed(1)} s: by ${MOVE_BY} s. Cut a line before it, or say several moves in one line`);
}
