// A contact sheet of a battle reel, to check the look without rendering it all:
//   npm run battle:stills -- <id> <seconds> …  [--samples=4] [--scale=0.4] [--cols=6]   → out/<id>-stills.png
// Bundles once and keeps one browser open, so a dozen frames take a minute, not ten.
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2), id = args[0], times = args.slice(1).filter((a) => !a.startsWith("--"));
const opt = (k, d) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d);
const samples = opt("samples", 4), scale = opt("scale", 0.4), cols = opt("cols", 6);
if (!/^[a-z0-9-]+$/.test(id ?? "") || !times.length) throw new Error("usage: npm run battle:stills -- <id> 1.5 12 30");
mkdirSync("out/stills", { recursive: true });
const serveUrl = await bundle({ entryPoint: resolve("src/index.ts"), publicDir: resolve("public") });
const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" } });
const inputProps = { samples, audio: false };
const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser });
const files = [];
for (const t of times) {
  const f = `out/stills/${id}-${t}.png`;
  await renderStill({ serveUrl, composition, output: f, frame: Math.min(composition.durationInFrames - 1, Math.round(Number(t) * 30)), scale, inputProps, puppeteerInstance: browser, chromiumOptions: { gl: "angle" }, timeoutInMilliseconds: 180000 });
  files.push(f);
  process.stdout.write(`${t} `);
}
await browser.close({ silent: true });
// a grid, with each frame's time written on it
const rows = Math.ceil(files.length / cols), w = Math.round(1080 * scale), h = Math.round(1920 * scale);
// ffmpeg on Windows has no fontconfig, so name the font file outright
const font = process.platform === "win32" ? "fontfile='C\\:/Windows/Fonts/arialbd.ttf':" : "";
const label = (i) => `drawtext=${font}text='${times[i]}s':x=12:y=12:fontsize=${Math.round(40 * scale * 2)}:fontcolor=white:box=1:boxcolor=black@0.6`;
const inputs = files.flatMap((f) => ["-i", f]);
const chains = files.map((_, i) => `[${i}]${label(i)}[v${i}]`);
const layout = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join("|");
const sheet = `out/${id}-stills.png`;
const graph = files.length > 1 ? `${chains.join(";")};${files.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout}:fill=black` : `[0]${label(0)}`;
const ff = spawnSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", graph, sheet], { stdio: "inherit" });
if (ff.status !== 0) throw new Error("ffmpeg could not make the contact sheet");
console.log(`\n${sheet} (${rows}x${Math.min(cols, files.length)})`);
