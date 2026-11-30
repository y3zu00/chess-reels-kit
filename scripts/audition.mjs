// Auditions voices on an opening's real narration: node scripts/audition.mjs queen-blunder <name>=<voiceId>[@model] ...
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { speak } from "./eleven.mjs";

const [id, ...voices] = process.argv.slice(2);
const script = JSON.parse(readFileSync(`openings/${id}.json`, "utf8"));
const text = script.beats.map((b) => b.say).join(" ");
console.log(`${text.length} characters`);
mkdirSync("out/auditions", { recursive: true });
for (const v of voices) {
  const [name, rest] = v.split("=");
  const [voiceId, model = "eleven_v4"] = rest.split("@");
  const r = await speak(text, { id: voiceId, model, seed: 7 });
  writeFileSync(`out/auditions/${name}.mp3`, Buffer.from(r.audio_base64, "base64"));
  writeFileSync(`out/auditions/${name}.json`, JSON.stringify(r.alignment));
  console.log(name, model, r.alignment.character_end_times_seconds.at(-1).toFixed(1) + "s");
}
