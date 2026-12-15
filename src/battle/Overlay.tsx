// Everything readable in a battle reel, drawn crisp over the 3D: the captions (big, word by word), the fighters' name
// cards, technique cards, move badges pinned to the piece that earned them, the rating counter, speed lines, the end card.
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile } from "remotion";
import * as THREE from "three";
import brand from "../../brand.json";
import { clamp, ramp } from "../anim";
import { key } from "../phrases";
import type { Director } from "./direct";
import type { Line } from "./types";

const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const HOT = { good: "#5cf0b0", bad: "#ff4b3e", gold: "#ffd23f" } as const;
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const darker = (hex: string, k: number) => { const c = new THREE.Color(hex).multiplyScalar(k); return `#${c.getHexString()}`; };
const ink = (w: number, c = "#05060a") => ({ WebkitTextStroke: `${w}px ${c}`, paintOrder: "stroke fill" as const });

type Phrase = { words: Line["words"]; t0: number; t1: number; line: Line };
/** the narration, a few words at a time: cut at punctuation, and in two when it's still long */
export function cut(lines: Line[], card?: number): Phrase[] {
  const out: Phrase[] = [], MAX = 20;
  for (const line of lines) {
    if (line.card) continue;
    // the hook gets longer phrases, so the very first frame already says what this is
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
  out.forEach((p, i) => { p.t1 = Math.min(out[i + 1]?.t0 ?? Infinity, p.words.at(-1)!.t1 + 0.9, (card ?? Infinity) - 0.1); });
  return out;
}

export const BattleOverlay: React.FC<{ d: Director; t: number; font: string; width: number; height: number }> = ({ d, t, font, width, height }) => {
  const phrases = React.useMemo(() => cut(d.tl.beats, d.card), [d]);
  const p = phrases.find((q) => t >= q.t0 && t < q.t1);
  const cardOn = d.card !== undefined && t >= d.card - 0.25;
  return (
    <AbsoluteFill style={{ fontFamily: font }}>
      <SpeedLines d={d} t={t} />
      {!cardOn ? <Header d={d} t={t} /> : null}
      {d.tl.fx.filter((f) => f.type === "banner").map((f, i) => <Banner key={i} d={d} t={t - f.t} who={f.who!} />)}
      {d.tl.fx.filter((f) => f.type === "technique").map((f, i) => <Technique key={i} d={d} t={t - f.t} who={f.who!} title={f.title ?? ""} name={f.name ?? ""} />)}
      {d.tl.fx.filter((f) => f.type === "counter").map((f, i) => <Counter key={i} d={d} t={t - f.t} end={d.tl.beats[f.beat].t1 + 0.5 - f.t} f={f} />)}
      <Badges d={d} t={t} width={width} height={height} />
      {d.tl.fx.filter((f) => f.type === "stamp").map((f, i) => <Stamp key={i} t={t - f.t} text={f.text ?? ""} />)}
      {p ? <Caption d={d} p={p} t={t} /> : null}
      {d.tl.fx.filter((f) => f.type === "cta").map((f, i) => <Cta key={i} t={t - f.t} end={(d.card ?? d.tl.duration) - f.t} />)}
      <EndCard d={d} t={t} />
    </AbsoluteFill>
  );
};

/** who's fighting, small, under the apps' own buttons */
const Header: React.FC<{ d: Director; t: number }> = ({ d, t }) => {
  const w = d.fighterOf("w"), b = d.fighterOf("b"), a = ramp(t, 0.05, 0.3);
  const name = (f: typeof w) => <span style={{ color: "#fff" }}>{f.name.toUpperCase()}</span>;
  return (
    <div style={{ position: "absolute", top: 196, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: a }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, fontWeight: 900, fontSize: 34, letterSpacing: "0.04em", textShadow: "0 3px 10px rgba(0,0,0,.8)", ...ink(6) }}>
        {name(w)}
        <span style={{ background: `linear-gradient(135deg, ${w.color}, ${b.color})`, color: "#05060a", fontSize: 24, padding: "4px 10px 5px", borderRadius: 8, WebkitTextStroke: "0px", letterSpacing: "0.02em" }}>VS</span>
        {name(b)}
      </div>
    </div>
  );
};

/** the line being said: big, word by word, the words that matter coloured; a fighter's own lines carry their name */
const Caption: React.FC<{ d: Director; p: Phrase; t: number }> = ({ d, p, t }) => {
  const by = p.line.by !== "narrator" ? d.fighter(p.line.by) : null;
  const text = p.words.map((w) => w.text).join(" ").toUpperCase();
  const size = text.length > 26 ? 74 : 86;
  return (
    <div style={{ position: "absolute", top: 1150, left: 70, right: 70, display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "4px 20px", textAlign: "center" }}>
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
            ...ink(13), textShadow: `0 7px 0 rgba(0,0,0,.55)${hot ? `, 0 0 28px ${rgba(HOT[hot], 0.55)}` : ""}` }}>
            {w.text.toUpperCase().replace(/[.,]$/, "").replace(/'/g, "’")}
          </span>
        );
      })}
    </div>
  );
};

/** a fighter's name card: slides in hard, holds, slides out */
const Banner: React.FC<{ d: Director; t: number; who: string }> = ({ d, t, who }) => {
  if (t < -0.05 || t > 2.2) return null;
  const f = d.fighter(who), white = f.side === "w";
  const x = interpolate(t, [-0.05, 0.12, 0.22, 1.8, 2.05], [-1200, 30, 0, 0, 1300], { ...CL, easing: Easing.out(Easing.cubic) });
  const shine = interpolate(t, [0.15, 0.7], [-400, 1300], CL);
  return (
    <div style={{ position: "absolute", top: white ? 300 : 300, left: 0, width: 1080, transform: `translateX(${x}px)` }}>
      <div style={{ position: "relative", marginLeft: -60, width: 900, height: 210, transform: "skewY(-7deg) skewX(-10deg)", overflow: "hidden",
        background: `linear-gradient(100deg, ${darker(f.color, 0.18)} 0%, ${darker(f.color, 0.55)} 46%, ${f.color} 100%)`, borderBottom: `8px solid ${f.color}`, borderTop: "4px solid rgba(255,255,255,.85)", boxShadow: `0 20px 50px rgba(0,0,0,.55), 0 0 60px ${rgba(f.color, 0.35)}` }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(rgba(255,255,255,.16) 2.4px, transparent 2.6px)", backgroundSize: "16px 16px", maskImage: "linear-gradient(90deg, transparent 20%, black 90%)", WebkitMaskImage: "linear-gradient(90deg, transparent 20%, black 90%)" }} />
        <div style={{ position: "absolute", top: 0, bottom: 0, left: shine, width: 120, background: "linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)", transform: "skewX(-20deg)" }} />
        <div style={{ position: "absolute", left: 130, top: 22, fontWeight: 900, fontSize: 40, letterSpacing: "0.16em", color: f.color, textShadow: "0 2px 0 #000" }}>{f.title.toUpperCase()}</div>
        <div style={{ position: "absolute", left: 122, top: 62, fontWeight: 900, fontStyle: "italic", fontSize: 128, lineHeight: 1, letterSpacing: "-0.02em", color: "#fff", ...ink(10), textShadow: "0 8px 0 rgba(0,0,0,.45)" }}>{f.name.toUpperCase()}</div>
      </div>
    </div>
  );
};

/** a technique's name, slammed onto the screen */
const Technique: React.FC<{ d: Director; t: number; who: string; title: string; name: string }> = ({ d, t, who, title, name }) => {
  if (t < -0.05 || t > 2.6) return null;
  const f = d.fighter(who);
  const s = interpolate(t, [-0.05, 0.08, 0.16, 0.26], [2.2, 0.92, 1.04, 1], { ...CL, easing: Easing.out(Easing.quad) });
  const a = interpolate(t, [-0.05, 0.04, 2.3, 2.6], [0, 1, 1, 0], CL);
  const big = name.length > 10 ? 112 : 132;
  return (
    <div style={{ position: "absolute", top: 330, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: a }}>
      <div style={{ transform: `rotate(-6deg) scale(${s})`, position: "relative", padding: "26px 54px 34px", background: `linear-gradient(120deg, rgba(5,6,10,.92), ${rgba(darker(f.color, 0.35), 0.95)})`,
        borderLeft: `14px solid ${f.color}`, borderRadius: 8, boxShadow: `0 0 80px ${rgba(f.color, 0.5)}, 0 24px 50px rgba(0,0,0,.6)` }}>
        <div style={{ fontWeight: 900, fontSize: 40, letterSpacing: "0.2em", color: f.color, marginBottom: 4 }}>{title.toUpperCase()}</div>
        <div style={{ fontWeight: 900, fontStyle: "italic", fontSize: big, lineHeight: 0.95, color: "#fff", letterSpacing: "-0.02em", ...ink(6), textShadow: `0 0 30px ${rgba(f.color, 0.8)}` }}>{name.toUpperCase()}</div>
      </div>
    </div>
  );
};

/** the big word on the big moment */
const Stamp: React.FC<{ t: number; text: string }> = ({ t, text }) => {
  if (t < -0.05 || t > 2.4) return null;
  const s = interpolate(t, [0, 0.08, 0.16, 0.26], [2.6, 0.9, 1.06, 1], { ...CL, easing: Easing.out(Easing.quad) }) * (1 + 0.025 * Math.max(0, t - 0.26));
  const a = interpolate(t, [0, 0.03, 2.1, 2.4], [0, 1, 1, 0], CL);
  const words = text.toUpperCase().split(" ");
  return (
    <div style={{ position: "absolute", top: 520, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", opacity: a, transform: `rotate(-5deg) scale(${s})` }}>
      {words.map((w, i) => (
        <div key={i} style={{ fontWeight: 900, fontStyle: "italic", fontSize: 176, lineHeight: 0.9, color: i ? "#ffd23f" : "#ff3b30", letterSpacing: "-0.03em", ...ink(16), textShadow: `0 12px 0 rgba(0,0,0,.5), 0 0 60px ${i ? "rgba(255,210,63,.6)" : "rgba(255,59,48,.7)"}` }}>{w}</div>
      ))}
    </div>
  );
};

/** the rating counter: what he thought she was, then what she is */
const Counter: React.FC<{ d: Director; t: number; end: number; f: { label?: string; from?: string | number; to?: string | number; tag?: string } }> = ({ t, end, f }) => {
  if (t < -0.1 || t > end) return null;
  const from = Number(f.from ?? 0), to = Number(f.to ?? 0);
  const k = interpolate(t, [0.25, 1.35], [0, 1], { ...CL, easing: Easing.inOut(Easing.cubic) });
  const n = Math.round(from + (to - from) * k), done = t > 1.35;
  const a = interpolate(t, [-0.1, 0.1, end - 0.3, end], [0, 1, 1, 0], CL);
  const tag = interpolate(t, [1.35, 1.45, 1.55], [0, 1.25, 1], CL);
  const jit = !done && k > 0 ? Math.sin(t * 90) * 3 : 0;
  return (
    <div style={{ position: "absolute", top: 430, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", opacity: a }}>
      <div style={{ fontWeight: 900, fontSize: 40, letterSpacing: "0.3em", color: "#fff", ...ink(6) }}>{(f.label ?? "").toUpperCase()}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        <div style={{ fontWeight: 900, fontSize: 190, lineHeight: 1, color: done ? "#ffd23f" : "#ffffff", letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", transform: `translateX(${jit}px)`, ...ink(14),
          textShadow: done ? "0 0 50px rgba(255,210,63,.7), 0 10px 0 rgba(0,0,0,.5)" : "0 10px 0 rgba(0,0,0,.5)" }}>{n}</div>
        {f.tag ? <div style={{ transform: `scale(${tag}) rotate(-8deg)`, background: "linear-gradient(180deg, #ffe680, #f0a81c)", color: "#2a1702", fontWeight: 900, fontSize: 86, padding: "4px 22px 10px", borderRadius: 14, border: "5px solid #fff3c2", boxShadow: "0 0 50px rgba(255,200,60,.7), 0 10px 0 #6b4306" }}>{f.tag}</div> : null}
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
  const on = d.tl.plies.filter((p) => p.badge && t >= d.landing(p) && t < d.landing(p) + 1.9);
  if (!on.length) return null;
  const c = d.camera(t), cam = new THREE.PerspectiveCamera(c.fov, width / height, 0.05, 900);
  cam.position.set(...c.pos); cam.up.set(0, 1, 0).applyAxisAngle(new THREE.Vector3(...c.target).sub(new THREE.Vector3(...c.pos)).normalize(), c.roll); cam.lookAt(...c.target);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  return <>{on.map((p) => {
    const q = d.piece(p.piece, t), tall: Record<string, number> = { q: 1.75, k: 1.9, b: 1.45, n: 1.3, r: 1.1, p: 1 };
    const v = new THREE.Vector3(q.x, q.y + (tall[q.type] + 0.35) * q.s, q.z).project(cam);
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

/** speed lines from the edges, for the power and the big hits */
const SpeedLines: React.FC<{ d: Director; t: number }> = ({ d, t }) => {
  const a = d.speed(t);
  if (a < 0.02) return null;
  const f = Math.floor(t * 30), lines = [];
  for (let i = 0; i < 70; i++) {
    const r = (n: number) => { const x = Math.sin((i * 13.7 + f * 0.31 * (n + 1) + n * 71.3) * 12.9898) * 43758.5453; return x - Math.floor(x); };
    const ang = r(0) * Math.PI * 2, inner = 430 + r(1) * 300, w = 3 + r(2) * 12;
    const cx = 540, cy = 900, x1 = cx + Math.cos(ang) * inner, y1 = cy + Math.sin(ang) * inner * 1.6, x2 = cx + Math.cos(ang) * 1600, y2 = cy + Math.sin(ang) * 2600;
    const nx = -Math.sin(ang) * w, ny = Math.cos(ang) * w;
    lines.push(<polygon key={i} points={`${x1},${y1} ${x2 + nx},${y2 + ny} ${x2 - nx},${y2 - ny}`} fill="#ffffff" opacity={0.35 + r(3) * 0.5} />);
  }
  return <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: a * 0.75, mixBlendMode: "screen" }}>{lines}</svg>;
};

/** the comment ask */
const Cta: React.FC<{ t: number; end: number }> = ({ t, end }) => {
  if (t < -0.1 || t > end) return null;
  const s = interpolate(t, [0, 0.12, 0.22], [0.5, 1.1, 1], CL), a = ramp(t, 0, 0.1) * (1 - ramp(t, end - 0.2, end));
  const bob = Math.sin(t * 7) * 8;
  return (
    <div style={{ position: "absolute", top: 1010, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: a, transform: `translateY(${bob}px) scale(${s})` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, background: "#fff", color: "#07080c", fontWeight: 900, fontSize: 46, padding: "14px 30px 16px", borderRadius: 999, boxShadow: "0 10px 0 rgba(0,0,0,.35), 0 0 40px rgba(255,255,255,.35)" }}>
        <svg width="50" height="50" viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4z" fill="#07080c" /><circle cx="9" cy="10" r="1.4" fill="#fff" /><circle cx="12.5" cy="10" r="1.4" fill="#fff" /><circle cx="16" cy="10" r="1.4" fill="#fff" /></svg>
        COMMENT A NAME
      </div>
    </div>
  );
};

/** the brand's last card */
const EndCard: React.FC<{ d: Director; t: number }> = ({ d, t }) => {
  const b = d.tl.beats.find((q) => q.card);
  if (!b || t < b.t0 - 0.25) return null;
  const c = brand.colors, a = ramp(t, b.t0 - 0.2, b.t0 + 0.3), u = t - b.t0;
  const pop = interpolate(u, [-0.05, 0.28, 0.45, 0.6], [0.72, 1.04, 0.992, 1], { ...CL, easing: Easing.out(Easing.quad) });
  const rise = (k: number) => ({ opacity: ramp(u, k, k + 0.4), transform: `translateY(${(1 - ramp(u, k, k + 0.45)) * 26}px)` });
  const site = (b.words.find((w) => w.key === "at") ?? b.words.at(-4))?.t0 ?? b.t0 + 2;
  const L = 400;
  return (
    <AbsoluteFill style={{ opacity: a, background: `radial-gradient(circle at 50% 33.5%, ${c.card[0]} 0%, ${c.card[1]} 26%, ${c.card[2]} 48%, ${c.card[3]} 80%)` }}>
      <div style={{ position: "absolute", top: 430, left: 540 - L / 2, width: L, height: L, transform: `scale(${pop})`, borderRadius: L * brand.logoCorner, boxShadow: `0 0 ${90 + 14 * Math.sin(t * 2)}px ${rgba(c.logoGlow, 0.42)}, 0 30px 60px rgba(0,0,0,0.5)` }}>
        <Img src={staticFile(brand.logo)} style={{ width: L, height: L, borderRadius: L * brand.logoCorner, display: "block" }} />
      </div>
      <div style={{ position: "absolute", top: 900, left: 0, right: 0, textAlign: "center", fontWeight: 800, fontSize: 128, letterSpacing: "-0.045em", lineHeight: 1, ...rise(0.12) }}>{(brand.name as [string, string][]).map(([p, col]) => <span key={p} style={{ color: col }}>{p}</span>)}</div>
      <div style={{ position: "absolute", top: 1064, left: 0, right: 0, textAlign: "center", fontWeight: 600, fontSize: 60, letterSpacing: "-0.025em", lineHeight: 1.2, color: c.taglineInk, ...rise(0.35) }}>{brand.tagline.map((l) => <div key={l}>{l}</div>)}</div>
      <div style={{ position: "absolute", top: 1270, left: 0, right: 0, display: "flex", justifyContent: "center", ...rise(site - b.t0) }}>
        <div style={{ background: c.accent, color: c.bg, fontWeight: 800, fontSize: 66, letterSpacing: "-0.03em", borderRadius: 30, padding: "24px 58px 28px", lineHeight: 1 }}>{brand.url}</div>
      </div>
    </AbsoluteFill>
  );
};
