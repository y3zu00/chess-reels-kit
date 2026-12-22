// Everything readable in a promo, drawn crisp over the 3D: the captions (big, word by word, the words that matter
// coloured), move badges pinned to the piece that earned them, and the video spliced in at the end (./Clip.tsx).
import React from "react";
import { AbsoluteFill, Easing, interpolate } from "remotion";
import * as THREE from "three";
import { clamp, ramp } from "../anim";
import { key } from "../phrases";
import { cameraAt, ClipLayer } from "./Clip";
import { TALL, type Director } from "./direct";
import type { Line } from "./types";

const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const HOT = { good: "#5cf0b0", bad: "#ff4b3e", gold: "#ffd23f" } as const;
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const darker = (hex: string, k: number) => { const c = new THREE.Color(hex).multiplyScalar(k); return `#${c.getHexString()}`; };
const ink = (w: number, c = "#05060a") => ({ WebkitTextStroke: `${w}px ${c}`, paintOrder: "stroke fill" as const });

type Phrase = { words: Line["words"]; t0: number; t1: number; line: Line };
/** the narration, a few words at a time: cut at punctuation, and in two when it's still long */
export function cut(lines: Line[]): Phrase[] {
  const out: Phrase[] = [], MAX = 20;
  for (const line of lines) {
    // a long first line gets longer phrases, so the very first frame already says what this is
    const M = out.length ? MAX : 28;
    const parts: Line["words"][] = [[]];
    for (const w of line.words) { parts.at(-1)!.push(w); if (/[.,!?…]$/.test(w.text)) parts.push([]); }
    const len = (ws: Line["words"]) => ws.map((w) => w.text).join(" ").length;
    const split = (ws: Line["words"]): Line["words"][] => {
      if (len(ws) <= M || ws.length < 2) return [ws];
      let best = 1, cost = Infinity;
      for (let i = 1; i < ws.length; i++) { const c = Math.abs(len(ws.slice(0, i)) - len(ws.slice(i))) + (/^(a|an|the|is|to|on|of|in|at|and|her|his)$/i.test(ws[i - 1].text) ? 6 : 0); if (c < cost) { cost = c; best = i; } }
      return [...split(ws.slice(0, best)), ...split(ws.slice(best))];
    };
    const segs: Line["words"][] = [];
    for (const ws of parts.filter((p) => p.length)) {
      const prev = segs.at(-1);
      if (prev && prev.length + ws.length <= 3 && len([...prev, ...ws]) <= 14 && prev.at(-1)!.text.endsWith(",")) prev.push(...ws);
      else segs.push(...split(ws));
    }
    for (const ws of segs) out.push({ words: ws, t0: ws[0].t0 - 0.06, t1: 0, line });
  }
  if (out[0]) out[0].t0 = 0;
  // each phrase stays up until the next one, but not long after its last word
  out.forEach((p, i) => { p.t1 = Math.min(out[i + 1]?.t0 ?? Infinity, p.words.at(-1)!.t1 + 0.9); });
  return out;
}

export const PromoOverlay: React.FC<{ d: Director; t: number; fps: number; font: string; width: number; height: number }> = ({ d, t, fps, font, width, height }) => {
  const phrases = React.useMemo(() => cut(d.tl.beats), [d]);
  const p = phrases.find((q) => t >= q.t0 && t < q.t1);
  return (
    <AbsoluteFill style={{ fontFamily: font }}>
      <ClipLayer d={d} t={t} fps={fps} width={width} height={height} />
      <Badges d={d} t={t} width={width} height={height} />
      {p ? <Caption d={d} p={p} t={t} /> : null}
    </AbsoluteFill>
  );
};

/** the line being said: big, word by word, the words that matter coloured; a player's own lines carry their name */
const Caption: React.FC<{ d: Director; p: Phrase; t: number }> = ({ d, p, t }) => {
  const by = p.line.by !== "narrator" ? d.fighter(p.line.by) : null;
  const text = p.words.map((w) => w.text).join(" ").toUpperCase();
  const clip = d.tl.clip, up = !!clip && p.t0 >= clip.fill - 0.3;
  const size = up ? (text.length > 18 ? 58 : 66) : text.length > 26 ? 74 : 86;
  return (
    // over the spliced video the line goes up top, on a dark pill of its own, so the video's own words never run into it
    <div style={{ position: "absolute", top: up ? 140 : 1150, left: up ? 0 : 70, right: up ? 0 : 70, display: "flex", justifyContent: "center" }}>
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: up ? "2px 14px" : "4px 20px", textAlign: "center",
      ...(up ? { maxWidth: 960, minWidth: 820, padding: "14px 30px 20px", borderRadius: 30, background: "rgba(6,8,12,.86)", boxShadow: "0 10px 34px rgba(0,0,0,.5), inset 0 0 0 2px rgba(255,255,255,.07)" } : { width: "100%" }) }}>
      {by ? (
        <span style={{ display: "inline-block", background: by.color, color: "#07080c", fontWeight: 900, fontSize: 38, padding: "6px 16px 8px", borderRadius: 10, transform: `rotate(-3deg) scale(${interpolate(t - p.line.t0, [0, 0.1, 0.18], [0.6, 1.1, 1], CL)})`,
          boxShadow: `0 6px 0 ${darker(by.color, 0.45)}, 0 10px 24px rgba(0,0,0,.5)`, letterSpacing: "0.03em" }}>{by.name.toUpperCase()}</span>
      ) : null}
      {p.words.map((w, i) => {
        const u = t - w.t0, a = p.t0 <= 0 ? 1 : ramp(u, -0.05, 0.02);
        const s = p.t0 <= 0 ? 1 : interpolate(u, [-0.05, 0.05, 0.14], [1.35, 0.94, 1], { ...CL, easing: Easing.out(Easing.quad) });
        const hot = p.line.hot[key(w.text)] ?? p.line.hot[w.key];
        return (
          <span key={i} style={{ display: "inline-block", whiteSpace: "pre", fontWeight: 900, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.01em", color: hot ? HOT[hot] : "#ffffff", opacity: a, transform: `scale(${s})`,
            ...ink(up ? 10 : 13), textShadow: `0 ${up ? 5 : 7}px 0 rgba(0,0,0,.55)${hot ? `, 0 0 28px ${rgba(HOT[hot], 0.55)}` : ""}` }}>
            {w.text.toUpperCase().replace(/[.,]$/, "").replace(/'/g, "’")}
          </span>
        );
      })}
    </div>
    </div>
  );
};

const BADGE: Record<string, { bg: string; ink: string; label: string }> = {
  "!!": { bg: "#26c6b0", ink: "#fff", label: "BRILLIANT" }, "!": { bg: "#5b8def", ink: "#fff", label: "GREAT" },
  "?!": { bg: "#f2b33d", ink: "#fff", label: "DUBIOUS" }, "?": { bg: "#f08a2c", ink: "#fff", label: "MISTAKE" }, "??": { bg: "#e5342b", ink: "#fff", label: "BLUNDER" },
};
/** move badges, pinned above the piece that earned them */
const Badges: React.FC<{ d: Director; t: number; width: number; height: number }> = ({ d, t, width, height }) => {
  const on = d.tl.plies.filter((p) => p.badge && t >= d.landing(p) && t < d.landing(p) + 1.9 && (!p.flash || d.inFlash(t)));
  if (!on.length) return null;
  const cam = cameraAt(d, t, width, height);
  return <>{on.map((p) => {
    const q = d.piece(p.piece, t);
    const v = new THREE.Vector3(q.x, q.y + (TALL[q.type] + 0.35) * q.s, q.z).project(cam);
    if (v.z > 1) return null;
    const u = t - d.landing(p), b = BADGE[p.badge!], size = 128;
    const s = interpolate(u, [0, 0.12, 0.24, 0.34], [0, 1.3, 0.92, 1], { ...CL, easing: Easing.out(Easing.quad) }) * (1 - ramp(u, 1.6, 1.9) * 0.6);
    const x = clamp(((v.x + 1) / 2) * width, 120, width - 160), y = clamp(((1 - v.y) / 2) * height, 300, 1500);
    return (
      <div key={p.ply} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, display: "flex", flexDirection: "column", alignItems: "center", transform: `scale(${s})`, opacity: 1 - ramp(u, 1.6, 1.9) }}>
        <div style={{ width: size, height: size, borderRadius: "50%", background: `radial-gradient(circle at 35% 30%, ${b.bg}, ${darker(b.bg, 0.65)})`, border: "6px solid #fff", display: "grid", placeItems: "center",
          color: b.ink, fontWeight: 900, fontSize: 70, letterSpacing: "-0.04em", boxShadow: `0 0 50px ${rgba(b.bg, 0.8)}, 0 10px 0 rgba(0,0,0,.4)` }}>{p.badge}</div>
        <div style={{ marginTop: 8, fontWeight: 900, fontSize: 40, color: b.bg, letterSpacing: "0.04em", ...ink(8) }}>{b.label}</div>
      </div>
    );
  })}</>;
};
