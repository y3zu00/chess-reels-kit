// ElevenLabs helpers. The key comes from elevenlabs.env (or the ELEVENLABS_API_KEY variable), is read at run time and never
// printed. It is not in .env on purpose: Remotion loads .env into its preview page, where the key could be read.
import { existsSync, readFileSync } from "node:fs";

export const key = () => {
  const file = existsSync("elevenlabs.env") ? readFileSync("elevenlabs.env", "utf8").match(/^\s*ELEVENLABS_API_KEY\s*=\s*["']?([^"'\r\n#]*)/m)?.[1].trim() : "";
  return process.env.ELEVENLABS_API_KEY?.trim() || file || "";
};
const need = () => {
  const k = key();
  if (!k) throw new Error("No ElevenLabs key yet. Open the elevenlabs.env file in this folder and paste your key after ELEVENLABS_API_KEY= (npm run setup makes the file).");
  return k;
};

/** Codex's sandbox has no internet; say so at once instead of failing slowly */
export const online = (cmd) => {
  if (process.env.CODEX_SANDBOX_NETWORK_DISABLED) throw new Error(`Codex's sandbox blocks the internet here. Ask the owner to run this in their own terminal (it costs no agent usage): ${cmd}`);
};

export async function eleven(path, body, accept = "json") {
  online(process.argv[1].endsWith("sfx.mjs") ? "npm run sfx" : `npm run draft -- ${process.argv[2] ?? "<id>"}`);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io${path}`, {
      method: body ? "POST" : "GET",
      headers: { "xi-api-key": need(), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return accept === "json" ? res.json() : Buffer.from(await res.arrayBuffer());
    const text = (await res.text()).slice(0, 400);
    if (attempt < 3 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new Error(`ElevenLabs ${res.status}: ${text}`);
  }
}

export const speak = (text, voice) =>
  eleven(`/v1/text-to-speech/${voice.id}/with-timestamps?output_format=mp3_44100_128`, {
    text,
    model_id: voice.model,
    ...(voice.seed !== undefined ? { seed: voice.seed } : {}),
    ...(voice.settings ? { voice_settings: voice.settings } : {}),
  });
