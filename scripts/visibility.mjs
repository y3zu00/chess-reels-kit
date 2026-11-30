// How clearly the pieces read: samples the finished video around every standing piece and compares the piece's brightness
// with its square's. node scripts/visibility.mjs <id> <video.mp4>   (also used by verify.mjs)
import { buildSync } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const W = 1080, H = 1920;
export async function visibility(id, video) {
  const dir = mkdtempSync(join(tmpdir(), "chess-vis-"));
  writeFileSync(join(dir, "in.ts"), `export * from ${JSON.stringify(process.cwd() + "/src/anim.ts")}; export { PerspectiveCamera, Vector3 } from ${JSON.stringify(process.cwd() + "/node_modules/three/build/three.module.js")};`);
  buildSync({ entryPoints: [join(dir, "in.ts")], bundle: true, format: "esm", outfile: `${dir}/m.mjs`, logLevel: "error", absWorkingDir: process.cwd() });
  const { Anim, FOV, SCREEN_LIFT, PerspectiveCamera, Vector3 } = await import(pathToFileURL(`${dir}/m.mjs`));
  const tl = JSON.parse(readFileSync(`src/data/${id}.json`, "utf8")), anim = new Anim(tl);
  const out = { "black on dark": [], "black on light": [], "white on light": [], "white on dark": [] };
  // quiet moments only: nothing tinted, nothing moving
  const times = [0.05];
  for (const b of tl.beats) times.push(Math.max(0, b.t0 - 0.1));
  for (const t of times) {
    const tint = anim.squareTint(t);
    const raw = execFileSync("ffmpeg", ["-v", "error", "-ss", t.toFixed(3), "-i", video, "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], { maxBuffer: 1e8 });
    const lum = (x, y) => {
      let s = 0, n = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const i = ((y + dy) * W + x + dx) * 3; s += 0.2126 * raw[i] + 0.7152 * raw[i + 1] + 0.0722 * raw[i + 2]; n++; }
      return s / n;
    };
    const c = anim.camera(t), cam = new PerspectiveCamera(FOV, W / H, 1, 120);
    cam.position.set(...c.pos); cam.lookAt(...c.target); cam.setViewOffset(W, H, 0, H * SCREEN_LIFT, W, H); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const px = (x, y, z) => { const p = new Vector3(x, y, z).project(cam); return [Math.round(((p.x + 1) / 2) * W), Math.round(((1 - p.y) / 2) * H)]; };
    for (const p of tl.pieces) {
      const q = anim.pose(p.id, t);
      if (q.s < 0.99 || q.y > 0.001 || anim.pieceTint(p.id, t).k > 0.02) continue;
      const f = Math.round(q.x + 3.5), r = Math.round(3.5 - q.z), name = String.fromCharCode(97 + f) + (r + 1);
      if (tint.has(name)) continue;
      const body = px(q.x, 0.16, q.z + 0.1);
      // the square's own two side strips, beside the base
      const side = [px(q.x - 0.44, 0, q.z + 0.3), px(q.x + 0.44, 0, q.z + 0.3)];
      if ([body, ...side].some(([x, y]) => x < 12 || x > W - 12 || y < 560 || y > H - 120)) continue;
      const key = `${p.color === "w" ? "white" : "black"} on ${(f + r) % 2 ? "light" : "dark"}`;
      // what separates them: the fill, or the line the piece is drawn with
      const sqL = (lum(...side[0]) + lum(...side[1])) / 2;
      let edge = 0;
      for (const s of side) for (let k = 0.2; k < 1; k += 0.01) { const i = (Math.round(body[1] + (s[1] - body[1]) * k) * W + Math.round(body[0] + (s[0] - body[0]) * k)) * 3; edge = Math.max(edge, Math.abs(0.2126 * raw[i] + 0.7152 * raw[i + 1] + 0.0722 * raw[i + 2] - sqL)); }
      out[key].push([lum(...body), sqL, edge]);
    }
  }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { n: v.length, piece: Math.round(med(v.map((x) => x[0]))), square: Math.round(med(v.map((x) => x[1]))), gap: Math.round(med(v.map((x) => Math.max(Math.abs(x[0] - x[1]), x[2])))), fill: Math.round(med(v.map((x) => Math.abs(x[0] - x[1])))) }]));
}
if (process.argv[1].endsWith("visibility.mjs")) console.table(await visibility(process.argv[2], process.argv[3]));
