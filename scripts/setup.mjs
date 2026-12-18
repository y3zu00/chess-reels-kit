// npm run setup: makes elevenlabs.env, downloads the free assets, and checks the tools. npm run doctor: only checks.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { key, online } from "./eleven.mjs";

const only = process.argv.includes("--check");
if (!only) online("npm run setup");
let missing = 0;
const line = (good, what, fix) => { if (!good) missing++; console.log(`${good ? "ok     " : "MISSING"} ${what}${good || !fix ? "" : `\n          → ${fix}`}`); };
const hash = async (f, algo) => { const h = createHash(algo); for await (const c of createReadStream(f)) h.update(c); return h.digest("hex"); };

async function get(url, file, algo, sum) {
  if (existsSync(file)) return;
  if (only) return;
  mkdirSync(dirname(file), { recursive: true });
  process.stdout.write(`downloading ${file}\n`);
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(`${file}.part`));
  if (sum && (await hash(`${file}.part`, algo)) !== sum) { rmSync(`${file}.part`); throw new Error(`${file}: the download doesn't match its checksum`); }
  renameSync(`${file}.part`, file);
}

// ---- tools
const mac = process.platform === "darwin", win = process.platform === "win32";
const install = { ffmpeg: ["brew install ffmpeg", "sudo apt install ffmpeg", "winget install Gyan.FFmpeg"], fluidsynth: ["brew install fluid-synth", "sudo apt install fluidsynth", "choco install fluidsynth"],
  stockfish: ["brew install stockfish", "sudo apt install stockfish", "download from stockfishchess.org and add it to PATH"], "whisper-cli": ["brew install whisper-cpp", "build whisper.cpp and add whisper-cli to PATH", "download whisper.cpp's release and add whisper-cli to PATH"] };
const has = (cmd) => !spawnSync(cmd, [cmd.startsWith("ff") ? "-version" : "--help"], { input: "quit\n", timeout: 8000 }).error;
line(Number(process.versions.node.split(".")[0]) >= 20, `Node ${process.versions.node} (20 or newer)`, "nodejs.org");
for (const [cmd, how] of Object.entries(install)) line(has(cmd), cmd, how[mac ? 0 : win ? 2 : 1]);
line(existsSync("node_modules/remotion"), "npm packages", "npm install");

// ---- the API key slot
if (!existsSync("elevenlabs.env") && !only) { copyFileSync("elevenlabs.env.example", "elevenlabs.env"); console.log("made elevenlabs.env: paste your ElevenLabs key after ELEVENLABS_API_KEY="); }
for (const f of [".env", ".env.local"]) if (existsSync(f) && /ELEVENLABS_API_KEY\s*=\s*\S/.test(readFileSync(f, "utf8"))) line(false, `the key is in ${f}`, `move it to elevenlabs.env and delete it from ${f}`);
line(!!key(), "ElevenLabs key in elevenlabs.env", "open elevenlabs.env and paste it after ELEVENLABS_API_KEY=");

// ---- free assets: Poly Haven (CC0), MuseScore's soundfont (MIT), the whisper model (MIT)
const api = async (a) => (await fetch(`https://api.polyhaven.com/files/${a}`, { headers: { "User-Agent": "Mozilla/5.0" } })).json();
// the chess set
const MODELS = { chess_set: "2k" }, done = (m) => `public/models/${m}/.complete`;
for (const [m, res] of Object.entries(MODELS)) {
  if (only || existsSync(done(m))) continue;
  const dir = `public/models/${m}`, g = (await api(m)).gltf[res].gltf;
  await get(g.url, `${dir}/${m}.gltf`, "md5", g.md5);
  for (const [k, v] of Object.entries(g.include)) {
    const f = resolve(dir, k);
    if (!f.startsWith(resolve(dir) + sep)) throw new Error(`unexpected path ${k}`);
    await get(v.url, f, "md5", v.md5);
  }
  writeFileSync(done(m), "");
}
if (!only && !existsSync("public/hdri/lythwood_room.hdr")) { const h = (await api("lythwood_room")).hdri["2k"].hdr; await get(h.url, "public/hdri/lythwood_room.hdr", "md5", h.md5); }
// the wood of the tournament table in the hall promos (battle reels with "set": "hall")
const WOOD = { Diffuse: "diff", nor_gl: "nor", Rough: "rough" }, wood = (s) => `public/textures/walnut_veneer_02_${s}.jpg`;
if (!only && Object.values(WOOD).some((s) => !existsSync(wood(s)))) {
  const w = await api("walnut_veneer_02");
  for (const [k, s] of Object.entries(WOOD)) { const f = w[k]["2k"].jpg; await get(f.url, wood(s), "md5", f.md5); }
}
await get("https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf3", "downloads/MuseScore_General.sf3", "sha256", "5b85b6c2c61d10b2b91cddd41efcce7b25cd31c8271d511c73afafbef20b6fa3");
await get("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin", "downloads/ggml-base.en.bin", "sha256", "a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002");
// the gags' sounds are made from code here (free, nothing to download)
if (!only) { const { writeGagFiles } = await import("./gags.mjs"); writeGagFiles(); }
line(existsSync(done("chess_set")), "3D chess set", "npm run setup");
line(existsSync("public/hdri/lythwood_room.hdr"), "lighting (HDRI)", "npm run setup");
line(Object.values(WOOD).every((s) => existsSync(wood(s))), "wood for the hall's table", "npm run setup");
line(existsSync("downloads/MuseScore_General.sf3"), "soundfont for the music", "npm run setup");
line(existsSync("downloads/ggml-base.en.bin"), "whisper model for the voice check", "npm run setup");
line(existsSync("public/gags/version.txt"), "the gags' sounds", "npm run setup");
line(existsSync("public/sfx") && readdirSync("public/sfx").length >= 11, "sound effects", "npm run sfx   (once, with your key; a few hundred ElevenLabs credits)");

// battle reels can speak with a free voice that runs on this computer (Kokoro); it's big, so it only comes when asked for
if (!only && process.argv.includes("--kokoro")) {
  await get("https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx", "downloads/kokoro/kokoro-v1.0.onnx", "sha256", "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5");
  await get("https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin", "downloads/kokoro/voices-v1.0.bin", "sha256", "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d");
}
const kokoro = existsSync("downloads/kokoro/kokoro-v1.0.onnx") && existsSync("downloads/kokoro/voices-v1.0.bin");
console.log(`${kokoro ? "ok     " : "-      "} free local voice for battle reels (optional)${kokoro ? "" : "\n          → npm run setup -- --kokoro   (about 340 MB), and: pip install kokoro-onnx soundfile faster-whisper"}`);

if (!only && !existsSync("src/data/battles/index.ts")) { mkdirSync("src/data/battles", { recursive: true }); writeFileSync("src/data/battles/index.ts", 'import type { BattleTimeline } from "../../battle/types";\nexport const battles: BattleTimeline[] = [];\n'); }
if (!only && !existsSync("src/data/index.ts")) { mkdirSync("src/data", { recursive: true }); writeFileSync("src/data/index.ts", 'import type { Timeline } from "../types";\nexport const timelines: Timeline[] = [];\n'); }
console.log(missing ? `\n${missing} thing${missing > 1 ? "s" : ""} to fix above.` : "\nReady: npm run video -- queen-blunder");
