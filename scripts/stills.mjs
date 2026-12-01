// A contact sheet of frames: npm run stills -- <id> <seconds> <seconds> …   → out/<id>-stills.png
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const [id, ...times] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(id ?? "") || !times.length || times.some((t) => !/^\d+(\.\d+)?$/.test(t))) throw new Error("usage: npm run stills -- <id> 1.5 12 30");
if (process.env.CODEX_SANDBOX) { console.log(`Codex's sandbox can't open the browser that renders. Ask the owner to run this in their own terminal (it costs no agent usage): npm run stills -- ${id} ${times.join(" ")}`); process.exit(1); }
mkdirSync("out/stills", { recursive: true });
const files = times.map((t) => {
  const f = `out/stills/${id}-${t}.png`;
  const r = spawnSync(process.execPath, ["node_modules/@remotion/cli/remotion-cli.js", "still", "src/index.ts", id, f, `--frame=${Math.round(Number(t) * 30)}`, "--scale=0.5", '--props={"samples":24}', "--log=error"], { stdio: "inherit" });
  if (r.status) process.exit(r.status);
  return f;
});
const sheet = `out/${id}-stills.png`;
spawnSync("ffmpeg", ["-v", "error", "-y", ...files.flatMap((f) => ["-i", f]), ...(files.length > 1 ? ["-filter_complex", `${files.map((_, i) => `[${i}]`).join("")}hstack=${files.length}`] : []), sheet], { stdio: "inherit" });
console.log(sheet);
