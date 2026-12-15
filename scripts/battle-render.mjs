// build → sound → check → render → videos/: npm run battle -- <id>
//   --draft        quick and rough (2 samples a frame), for checking timing: out/<id>-draft.mp4
//   --keep         use the timeline and the mixes already made (no voice or audio rebuild)
//   --samples=N    samples per frame (default 16): each is a whole render of the scene, for motion blur and soft edges
//   --concurrency=N  frames rendered at once (default 3)
// Two videos come out, from one render:
//   videos/<NN> <Title>.mp4                       voices, effects and the original music
//   videos/<NN> <Title> (for in-app sound).mp4    voices and effects only, to post with a sound added in the app
// and the post captions: videos/<NN> <Title> - captions.txt
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";

const args = process.argv.slice(2), id = args.find((a) => !a.startsWith("--")), draft = args.includes("--draft");
const opt = (k, d) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d);
if (!/^[a-z0-9-]+$/.test(id ?? "") || !existsSync(`battles/${id}.json`)) throw new Error(`usage: npm run battle -- <id>   (battles/<id>.json), e.g. ${readdirSync("battles").filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).join(", ")}`);
if (process.env.CODEX_SANDBOX) { console.log(`Codex's sandbox can't open the browser that renders. Ask the owner to run this in their own terminal: npm run battle${draft ? ":draft" : ""} -- ${id}`); process.exit(1); }
const samples = Math.trunc(opt("samples", draft ? 2 : 16)), concurrency = Math.trunc(opt("concurrency", 3));
if (!(samples >= 1 && samples <= 64)) throw new Error("--samples must be 1 to 64");
if (!(concurrency >= 1 && concurrency <= 16)) throw new Error("--concurrency must be 1 to 16");
const run = (cmd, a) => { const r = spawnSync(cmd, a, { stdio: "inherit" }); if (r.error) throw r.error; if (r.status) process.exit(r.status); };
const node = (...a) => run(process.execPath, a);
const script = JSON.parse(readFileSync(`battles/${id}.json`, "utf8"));
if (!existsSync(`battles/${id}.captions.txt`)) throw new Error(`write battles/${id}.captions.txt first (see .agents/skills/chess-reel/references/battle.md)`);

mkdirSync("out", { recursive: true });
if (!args.includes("--keep") || !existsSync(`src/data/battles/${id}.json`)) node("scripts/battle-build.mjs", id);
if (!args.includes("--keep") || !existsSync(`public/${id}/mix.wav`)) node("scripts/battle-audio.mjs", id);
node("node_modules/typescript/bin/tsc");
const tl = JSON.parse(readFileSync(`src/data/battles/${id}.json`, "utf8"));

// the picture, once, without sound; then each soundtrack laid under it
const raw = `out/${id}-picture.mp4`;
const t0 = Date.now();
node("node_modules/@remotion/cli/remotion-cli.js", "render", "src/index.ts", id, raw, "--muted", `--crf=${draft ? 22 : 15}`, "--color-space=bt709", `--concurrency=${concurrency}`, `--props={"samples":${samples},"audio":false}`, "--log=error");
console.log(`rendered in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
const mux = (wav, out) => run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", out]);

// a few checks on what came out: size, frame rate, length, loudness
function check(file) {
  const p = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file], { encoding: "utf8" }).stdout);
  const v = p.streams.find((s) => s.codec_type === "video"), a = p.streams.find((s) => s.codec_type === "audio"), dur = Number(p.format.duration);
  const e = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr.split("Summary:")[1] ?? "";
  const lufs = Number(e.match(/I:\s+(-?[\d.]+)/)?.[1]), peak = Number(e.match(/Peak:\s+(-?[\d.]+)/)?.[1]);
  const problems = [];
  if (v?.width !== 1080 || v?.height !== 1920) problems.push(`picture is ${v?.width}x${v?.height}, not 1080x1920`);
  if (v?.r_frame_rate !== "30/1") problems.push(`frame rate is ${v?.r_frame_rate}`);
  if (!a) problems.push("no sound");
  if (Math.abs(dur - tl.duration) > 0.25) problems.push(`it's ${dur.toFixed(2)} s long, the timeline is ${tl.duration.toFixed(2)} s`);
  if (!(Math.abs(lufs + 14) <= 1)) problems.push(`loudness is ${lufs} LUFS, not -14`);
  if (!(peak <= -0.5)) problems.push(`true peak is ${peak} dBTP`);
  console.log(`${file}: ${v?.width}x${v?.height} ${v?.r_frame_rate} fps, ${dur.toFixed(2)} s, ${lufs} LUFS, true peak ${peak} dBTP${problems.length ? `\n  PROBLEMS: ${problems.join("; ")}` : ""}`);
  if (problems.length) process.exitCode = 1;
}

if (draft) {
  const out = `out/${id}-draft.mp4`;
  mux(`public/${id}/mix.wav`, out); rmSync(raw); check(out);
  console.log(`draft: ${out}`);
} else {
  if (!Number.isInteger(script.number) || script.number < 0 || script.number > 9999) throw new Error("number must be a whole number");
  const name = `${String(script.number).padStart(2, "0")} ${script.title.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").trim()}`;
  mkdirSync("videos", { recursive: true });
  const full = `videos/${name}.mp4`, inApp = `videos/${name} (for in-app sound).mp4`;
  mux(`public/${id}/mix.wav`, full); mux(`public/${id}/mix-dry.wav`, inApp); rmSync(raw);
  copyFileSync(`battles/${id}.captions.txt`, `videos/${name} - captions.txt`);
  check(full); check(inApp);
  console.log(`finished: ${full}\n          ${inApp}${script.sound?.inApp ? `   → add "${script.sound.inApp}" in the app` : ""}`);
}
