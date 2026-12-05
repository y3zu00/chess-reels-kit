// The free check: npm run check -- <id>. No key, no internet, no credits, a second or two.
// Everything that can be wrong before the voice exists: the JSON, every move, every "at" word, arrows, marks, captions.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const id = process.argv[2];
if (!/^[a-z0-9-]+$/.test(id ?? "")) throw new Error("usage: npm run check -- <id>");
// a fresh clone has no built videos yet: an empty list lets the app (and tsc) start
if (!existsSync("src/data/index.ts")) { mkdirSync("src/data", { recursive: true }); writeFileSync("src/data/index.ts", 'import type { Timeline } from "../types";\nexport const timelines: Timeline[] = [];\n'); }
for (const a of [["scripts/build.mjs", id, "--dry"], ["scripts/verify.mjs", id, "--dry"]]) {
  const r = spawnSync(process.execPath, a, { encoding: "utf8" });
  const err = r.stderr.match(/^\w*Error: .*$/m)?.[0] ?? r.stderr.trim();
  process.stdout.write(r.stdout);
  if (r.status) { if (err) console.log(err); console.log("NOT READY"); process.exit(1); }
}
const s = JSON.parse(readFileSync(`openings/${id}.json`, "utf8")), words = s.beats.map((b) => b.say).join(" ").split(/\s+/).length;
if (words > 170) console.log(`note: ${words} words is long; 130 to 150 makes about 55 seconds`);
for (const [i, b] of s.beats.entries()) if (b.say.split(/\s+/).length > 17) console.log(`note: beat ${i} is long for one breath: "${b.say}"`);
console.log("READY");
