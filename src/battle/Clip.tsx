// The spliced video at the end of a promo: it plays on the phone's screen while the camera pushes into it (pinned to the
// screen's four corners as the 3D camera sees them), then fills the frame. Its own sound is off: the reel's mix runs on.
import React from "react";
import { OffthreadVideo, Sequence, staticFile } from "remotion";
import * as THREE from "three";
import { Director, PHONE } from "./direct";

/** the 3D camera of a moment, exactly as the scene sets it up (for pinning things to the world) */
export function cameraAt(d: Director, t: number, width: number, height: number) {
  const c = d.camera(t), cam = new THREE.PerspectiveCamera(c.fov, width / height, 0.05, 900);
  const pos = new THREE.Vector3(...c.pos), target = new THREE.Vector3(...c.target), fwd = target.clone().sub(pos).normalize();
  cam.position.copy(pos);
  cam.up.set(...(c.up ?? [0, 1, 0])).applyAxisAngle(fwd, c.roll);
  cam.lookAt(target);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  return cam;
}

/** the CSS matrix3d that maps a w×h box onto the quad p (top left, top right, bottom right, bottom left), in pixels */
function homography(w: number, h: number, p: [number, number][]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / den, k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3, f = y0;
  const H = [a / w, b / h, c, d / w, e / h, f, g / w, k / h, 1];
  return `matrix3d(${[H[0], H[3], 0, H[6], H[1], H[4], 0, H[7], 0, 0, 1, 0, H[2], H[5], 0, H[8]].map((v) => v.toFixed(9)).join(",")})`;
}

export const ClipLayer: React.FC<{ d: Director; t: number; fps: number; width: number; height: number }> = ({ d, t, fps, width, height }) => {
  const clip = d.tl.clip;
  if (!clip || t < clip.t0 - 0.5) return null;
  // before the screen fills the frame, the video sits on the phone's screen
  let transform = "none", radius = 0;
  if (t < clip.fill) {
    const f = d.phone(t);
    if (!f) return null;
    const cam = cameraAt(d, t, width, height), hw = PHONE.sw / 2, hh = PHONE.sh / 2;
    const corners = ([[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]] as const).map(([x, y]) => {
      const v = new THREE.Vector3(...d.on(f, x, PHONE.sy + y, 0.0009)).project(cam);
      return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height] as [number, number];
    });
    transform = homography(width, height, corners);
    radius = 24;
  }
  const end = Math.round(d.tl.duration * fps);
  const parts = clip.parts.map((p, i) => ({ ...p, f0: Math.round(p.t * fps), f1: i + 1 < clip.parts.length ? Math.round(clip.parts[i + 1].t * fps) : end }));
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width, height, transformOrigin: "0 0", transform, borderRadius: radius, overflow: "hidden", opacity: t < clip.t0 ? 0 : 1 }}>
      {parts.map((p, i) => (
        <Sequence key={i} from={p.f0} durationInFrames={Math.max(1, p.f1 - p.f0)} layout="none">
          <OffthreadVideo src={staticFile(clip.src)} muted trimBefore={Math.round(p.from * fps)} style={{ position: "absolute", inset: 0, width, height, objectFit: "cover" }} />
        </Sequence>
      ))}
    </div>
  );
};
