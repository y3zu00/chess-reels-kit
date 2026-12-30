// Makes sure every gag is seen. As it pops, it sits on what it's about (nudged at most PUSH px to keep clear of the
// captions, the bubble and the apps' buttons), and for its first SEEN seconds it stays on screen inside that safe area:
// the camera doesn't move away from it. It runs the overlay's own placement code (src/gagPlace.ts), frame by frame.
// scripts/build.mjs calls it. On its own: node scripts/gag-check.mjs <id or timeline.json> [--trace]
import { build } from "esbuild";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const W = 1080, H = 1920, FPS = 30;
/** how far (px at size 1) a gag may be off its subject as it pops (off its spot on a piece, off the rim of a head), or
 *  outside the safe area while it has to be seen, before it no longer reads as about its subject (or is hidden) */
export const PUSH = 60;
/** how long a gag has to be seen whole: every one has its main bit (the glance and blink, the drop's slide, the shakes,
 *  the puffs) in its first 1.1 s; after that it may go with its subject as the camera moves on */
export const SEEN = 1.1;
let mod;
/** The overlays' placement code, bundled. esbuild is handed every file by this plugin, so it never looks through the
 *  folders itself (on Windows it can trip over a locked folder above the kit, such as the system's temp folder). */
async function load() {
  if (mod) return mod;
  const kit = process.cwd(), isFile = (f) => { try { return statSync(f).isFile(); } catch { return false; } };
  const entry = [`export { Anim } from "./src/anim";`, `export { coachGagAt, coachAskCovers } from "./src/gagPlace";`, `export { GAG_FADE, GAG_LIFE } from "./src/gagSpot";`].join("\n");
  const files = { name: "kit-files", setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => {
      if (a.kind === "entry-point") return { path: "entry", namespace: "kit" };
      const base = a.path === "three" ? join(kit, "node_modules/three/build/three.module.js") : resolve(a.importer === "entry" ? kit : dirname(a.importer), a.path);
      const path = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`].find(isFile);
      return path ? { path, namespace: "kit" } : { errors: [{ text: `can't find "${a.path}" (from ${a.importer})` }] };
    });
    b.onLoad({ filter: /.*/, namespace: "kit" }, (a) => a.path === "entry" ? { contents: entry, loader: "ts" }
      : { contents: readFileSync(a.path, "utf8"), loader: a.path.endsWith(".json") ? "json" : a.path.endsWith(".js") ? "js" : a.path.endsWith(".tsx") ? "tsx" : "ts" });
  } };
  const r = await build({ entryPoints: ["entry"], bundle: true, format: "esm", platform: "node", write: false, logLevel: "silent", plugins: [files] });
  const out = join(mkdtempSync(join(tmpdir(), "chess-gags-")), "m.mjs");
  writeFileSync(out, r.outputFiles[0].text);
  return (mod = await import(pathToFileURL(out)));
}

/** each gag's report: where it's nudged as it pops, and how long it's seen whole */
export async function gagReport(tl) {
  const cues = tl.gags ?? [];
  if (!cues.length) return [];
  const m = await load(), d = new m.Anim(tl);
  return cues.map((g) => {
    const life = m.GAG_LIFE[g.icon], at = (t) => m.coachGagAt(d, g, t, W, H), first = at(g.t);
    // in whole frames: seen for n frames is n / FPS seconds
    const frames = Math.round((life - m.GAG_FADE) * FPS);
    let n = 0;
    while (n < frames) { const s = at(g.t + n / FPS); if (!s || s.push > PUSH) break; n++; }
    return { g, name: `beat ${g.beat}: the ${g.icon} gag on ${g.on} at ${g.t.toFixed(2)} s`, push0: first ? first.push0 : Infinity, seen: n / FPS, subject: g.on };
  });
}

/** where each gag is, frame by frame (for looking into a failure): t, the anchor, the sticker, its size, the push */
export async function gagTrace(tl) {
  const m = await load(), d = new m.Anim(tl), out = [];
  for (const g of tl.gags ?? []) for (let t = g.t; t < g.t + m.GAG_LIFE[g.icon]; t += 1 / FPS) {
    const s = m.coachGagAt(d, g, t, W, H);
    out.push({ gag: g.icon, t: t.toFixed(2), ...(s ? { ax: Math.round(s.ax), ay: Math.round(s.ay), x: Math.round(s.x), y: Math.round(s.y), k: s.k.toFixed(2), push: Math.round(s.push) } : { gone: true }) });
  }
  return out;
}

export async function checkGagShots(tl, fail) {
  for (const r of await gagReport(tl)) {
    if (r.push0 === Infinity) fail(`${r.name}: the camera doesn't show ${r.subject} as it pops. Put it on a line whose shot shows ${r.subject}`);
    if (r.push0 > PUSH) fail(`${r.name}: ${r.subject} is off the picture or too near its edge (under the captions or the apps' buttons), so the gag would end up ${Math.round(r.push0)} px off it (most allowed: ${PUSH}). Put it on a line whose shot has ${r.subject} nearer the middle`);
    if (r.seen < SEEN - 1e-9) fail(`${r.name}: the camera moves off ${r.subject} ${r.seen.toFixed(2)} s after it pops, and it has to be seen for ${SEEN} s. Give it an earlier "at" word, or put it on a longer line`);
  }
}

/** Where the comment sticker goes (src/askBox.ts): the script's "place" if it says, else low, else high; never over what
 *  the end is about while it's up (the mated king and the escape squares). It writes the spot into the timeline, and
 *  stops the build if neither spot is clear. */
export async function placeAsk(tl, wanted, fail) {
  if (!tl.ask) return;
  const m = await load(), seen = new m.Anim(tl);
  const covers = (place) => m.coachAskCovers(seen, W, H, place);
  if (seen.plain && !wanted) { // the plain look: just under or just over the web address on the board's edge, if there's a clear spot
    const tops = [...Array.from({ length: 8 }, (_, i) => 1276 + i * 18), ...Array.from({ length: 16 }, (_, i) => 1258 - i * 18)];
    const top = tops.find((y) => !m.coachAskCovers(seen, W, H, "low", y, true));
    if (top !== undefined) { tl.ask.place = "low"; tl.ask.top = top; return; }
  }
  const hits = [];
  for (const place of wanted ? [wanted] : ["low", "high"]) {
    const hit = covers(place);
    if (!hit) { tl.ask.place = place; return; }
    hits.push(`${place}, it would cover ${hit.what} at ${hit.t.toFixed(2)} s`);
  }
  fail(`the comment sticker has nowhere clear to go (${hits.join("; ")}). ${wanted ? `Take "place" out of "comment" so the build can pick, or g` : "G"}ive the last line a shot that leaves that part of the board clear of the top or the bottom of the screen`);
}

if (process.argv[1].endsWith("gag-check.mjs")) {
  const id = process.argv[2], f = [id, `src/data/${id}.json`].find((p) => p.endsWith(".json") && existsSync(p));
  if (!f) throw new Error(`no timeline for ${id}: build it first`);
  if (process.argv[3] === "--trace") console.table(await gagTrace(JSON.parse(readFileSync(f, "utf8"))));
  else console.table((await gagReport(JSON.parse(readFileSync(f, "utf8")))).map((r) => ({ gag: r.name, "pushed px": Math.round(r.push0), "seen s": r.seen.toFixed(2) })));
}
