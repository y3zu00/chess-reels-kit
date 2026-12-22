// What's on screen when: the narration cut into captions. Pure (no React), so scripts/verify.mjs checks the same phrases the video shows.
import type { Beat, Timeline, Word } from "./types";

/** a word as the scripts match it: lower case, no punctuation ("Knight," → "knight", "Qd8+" → "qd8") */
export const key = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}+#-]/gu, "").replace(/[+#]$/, "");
/** the longest caption line: Coach Rep's bubble holds two lines of up to 28 characters; a duel's word tiles, 24 */
export const maxLine = (tl: Timeline) => (tl.format === "duel" ? 24 : 28);
/** the hook is on screen whole from the first frame, in smaller type when it's long: the bubble holds three lines of it,
 *  a duel's tiles three rows (scripts/hooks.mjs keeps it to this) */
export const hookMax = (tl: Timeline) => (tl.format === "duel" ? 48 : 52);

/** `hook`: the first line, shown whole (a longer phrase than the others, in smaller type) */
export type Phrase = { words: Word[]; t0: number; t1: number; beat: Beat; stamp: boolean; hook?: boolean };
/** what's said, a few words at a time: cut at punctuation, and in half when a piece is still too long to read at a glance */
export const phrases = (tl: Timeline): Phrase[] => {
  const out: Phrase[] = [], MAX = maxLine(tl);
  tl.beats.forEach((beat) => {
    // the hook stays whole: the first frame (the thumbnail, and what a scroller sees first) says the whole stake at once
    if (beat.i === 0 && beat.words.length && !beat.stamp && beat.words.map((w) => w.text).join(" ").length <= hookMax(tl)) {
      out.push({ words: beat.words, t0: 0, t1: 0, beat, stamp: false, hook: true });
      return;
    }
    const cut: Word[][] = [[]];
    for (const w of beat.words) { cut.at(-1)!.push(w); if (/[.,!?…]$/.test(w.text)) cut.push([]); }
    const len = (ws: Word[]) => ws.map((w) => w.text).join(" ").length;
    const split = (ws: Word[]): Word[][] => {
      if (len(ws) <= MAX || ws.length < 2) return [ws]; // (one word too long for a line: the build stops that)
      // halves of about the same length, but a line doesn't end on a little word ("This knight move / is checkmate…")
      const cost = (i: number) => Math.abs(len(ws.slice(0, i)) - len(ws.slice(i))) + (/^(a|an|the|is|to|on|of|in|at|and|but|or|with|your|his|her|its|so|if|that)$/i.test(ws[i - 1].text) ? 8 : 0);
      let best = 1;
      for (let i = 1; i < ws.length; i++) if (cost(i) < cost(best)) best = i;
      return [...split(ws.slice(0, best)), ...split(ws.slice(best))];
    };
    // a lone word joins its neighbour: "Now, give up your queen!", "Queen a5, check"
    const segs: Word[][] = [];
    const text = (ws: Word[]) => ws.map((w) => w.text).join(" ");
    for (const ws of cut.filter((c) => c.length)) {
      const prev = segs.at(-1);
      if (prev && /,$/.test(prev.at(-1)!.text) && (prev.length === 1 || ws.length === 1) && text(ws) !== beat.stamp && text([...prev, ...ws]).length <= MAX) prev.push(...ws);
      else segs.push(ws);
    }
    for (const ws of segs.flatMap(split)) out.push({ words: ws, t0: ws[0].t0 - 0.05, t1: 0, beat, stamp: beat.stamp === ws.map((w) => w.text).join(" ") });
  });
  if (out[0]) out[0].t0 = 0; // the hook is on screen from the first frame
  // each line stays up until the next one (the last one to the end, under the comment sticker)
  out.forEach((p, i) => { p.t1 = Math.min(out[i + 1]?.t0 ?? Infinity, tl.duration); if (p.stamp) p.t1 = Math.min(p.t1, p.words.at(-1)!.t1 + 1.1); });
  for (const c of tl.countdowns ?? []) for (const p of out) if (p.t0 < c.t0 && p.t1 > c.t0) p.t1 = c.t0; // ...or until a "your turn" timer, so it doesn't flash back after it
  return out;
};
