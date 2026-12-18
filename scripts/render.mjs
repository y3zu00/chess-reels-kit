// build → music → verify → render → loudness → verify → videos/: npm run video -- <id>
//   --draft        fast and grainy (a minute or two), for checking timing: out/<id>-draft.mp4
//   --keep-music   use the public/music/<id>.wav that's already there instead of making one
//   --samples=N    samples per frame (default 64; more is smoother and slower)
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";

const args = process.argv.slice(2), id = args.find((a) => !a.startsWith("--")), draft = args.includes("--draft");
if (!/^[a-z0-9-]+$/.test(id ?? "") || !existsSync(`openings/${id}.json`)) throw new Error(`usage: npm run video -- <id>   (openings/<id>.json), e.g. ${readdirSync("openings").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).join(", ")}`);
if (process.env.CODEX_SANDBOX) { console.log(`Codex's sandbox can't open the browser that renders. Ask the owner to run this in their own terminal (it costs no agent usage): npm run ${draft ? "draft" : "video"} -- ${id}`); process.exit(1); }
const samples = Math.trunc(Number(args.find((a) => a.startsWith("--samples="))?.split("=")[1] ?? (draft ? 5 : 64)));
if (!(samples >= 1 && samples <= 512)) throw new Error("--samples must be 1 to 512");
const run = (cmd, a) => { const r = spawnSync(cmd, a, { stdio: "inherit" }); if (r.error) throw r.error; if (r.status) process.exit(r.status); };
const node = (...a) => run(process.execPath, a);
if (!existsSync("public/sfx") || readdirSync("public/sfx").length < 11) throw new Error("the sound effects aren't made yet: npm run sfx");

mkdirSync("out", { recursive: true });
node("scripts/build.mjs", id);
if (!args.includes("--keep-music") || !existsSync(`public/music/${id}.wav`)) node("scripts/music.mjs", id);
node("scripts/verify.mjs", id);
node("scripts/gags.mjs"); // the gags' sounds (free, made from code; only rewritten when they change)
node("node_modules/typescript/bin/tsc");
const raw = `out/${id}-raw.mp4`, out = draft ? `out/${id}-draft.mp4` : `out/${id}.mp4`;
node("node_modules/@remotion/cli/remotion-cli.js", "render", "src/index.ts", id, raw, `--crf=${draft ? 22 : 15}`, "--audio-bitrate=320k", "--color-space=bt709", ...(draft ? [] : ["--concurrency=3"]), `--props={"samples":${samples}}`, "--log=error");

// -14 LUFS, peaks under -1 dB (what TikTok, Reels and Shorts play at): one gain for the whole video and a gentle limiter
const chain = (g) => `volume=${g}dB,alimiter=limit=0.83:attack=3:release=60:level=false`;
const lufs = (g) => Number(spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", `${chain(g)},ebur128`, "-f", "null", "-"], { encoding: "utf8" }).stderr.split("Summary:")[1].match(/I:\s+(-?[\d.]+)/)[1]);
let gain = 0;
for (let i = 0; i < 3; i++) gain = Math.round((gain + (-14 - lufs(gain))) * 100) / 100;
run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-c:v", "copy", "-af", chain(gain), "-ar", "48000", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out]);
rmSync(raw);
node("scripts/verify.mjs", id, out);
if (draft) console.log(`draft: ${out}`);
else {
  const d = JSON.parse(readFileSync(`openings/${id}.json`, "utf8"));
  if (!Number.isInteger(d.number) || d.number < 0 || d.number > 9999) throw new Error("number must be a whole number");
  const name = `${String(d.number).padStart(2, "0")} ${d.title.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").trim()}`;
  mkdirSync("videos", { recursive: true });
  copyFileSync(out, `videos/${name}.mp4`); copyFileSync(`openings/${id}.captions.txt`, `videos/${name} - captions.txt`);
  console.log(`finished: videos/${name}.mp4`);
}
