// Sound effects, generated once with ElevenLabs and kept: node scripts/sfx.mjs
// Each file is trimmed so the hit lands on its first sample, then peak-normalised.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { eleven } from "./eleven.mjs";

mkdirSync("sfx-src", { recursive: true });
mkdirSync("public/sfx", { recursive: true });
const list = [
  ["place-1", "A single heavy wooden chess piece placed firmly on a wooden board, one clean close-up knock, dry studio foley, no music", 0.6],
  ["place-2", "One felted wooden chess piece set down on a hardwood chessboard, single soft solid thock, close-up foley, dry", 0.6],
  ["place-3", "One weighted wood chess piece tapped down on a solid wood board, short crisp clack, close-up foley, dry", 0.6],
  ["capture", "One wooden chess piece sharply knocks another off the board, hard wood-on-wood clack then one short tumble, close-up foley, dry", 1.0],
  ["whoosh", "Soft airy fast whoosh transition, smooth, subtle, no impact", 0.9],
  ["rewind", "Fast tape rewind whirr, short, clean, rising pitch, subtle", 1.1],
  ["check", "Short low tension hit, single deep soft dramatic pulse, cinematic, dry tail", 1.0],
  ["mate", "Deep cinematic impact boom, single powerful low hit with a short tail, no music", 2.0],
  ["sparkle", "Light confetti pop with a short bright shimmer, celebratory, subtle, no voices", 1.6],
  ["topple", "A wooden chess king tips over and falls on a wooden board, one knock and a tiny roll, close-up foley, dry", 1.2],
  ["tick", "Very short soft user interface tick, warm, muted, single", 0.5],
];
for (const [name, text, secs] of list) {
  const raw = `sfx-src/${name}.mp3`;
  if (!existsSync(raw)) {
    const buf = await eleven("/v1/sound-generation?output_format=mp3_44100_128", { text, duration_seconds: secs, prompt_influence: 0.5 }, "bytes");
    writeFileSync(raw, buf);
  }
  const trim = /whoosh|rewind/.test(name) ? "" : "silenceremove=start_periods=1:start_threshold=-32dB:start_silence=0.004,";
  const det = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", `${trim}volumedetect`, "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const peak = Number(det.match(/max_volume: (-?[\d.]+)/)[1]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", `${trim}volume=${(-3 - peak).toFixed(2)}dB,afade=t=in:d=0.002,areverse,afade=t=in:d=0.08,areverse`, "-ar", "48000", `public/sfx/${name}.wav`]);
  const dur = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `public/sfx/${name}.wav`], { encoding: "utf8" }).trim();
  console.log(name.padEnd(10), "source peak", peak, "dB, length", dur);
}
