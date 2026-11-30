import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile } from "remotion";
import * as THREE from "three";
import brand from "../brand.json";
import { Anim, FOV, SCREEN_LIFT, ramp } from "./anim";
import { BRAND } from "./ChessScene";
import type { Beat, Hot, Mood, Word } from "./types";

const clampOpt = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const HOT: Record<Hot, string> = { good: BRAND.good, bad: BRAND.bad, gold: BRAND.gold };
const MOOD = brand.moods as Record<Mood, { ring: string; label: string }>;
const key = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}+#-]/gu, "").replace(/[+#]$/, "");

export type Phrase = { words: Word[]; t0: number; t1: number; beat: Beat; stamp: boolean };
/** what the coach says, a few words at a time: cut at punctuation, and in half when a piece is still too long to read at a glance */
export const phrases = (anim: Anim): Phrase[] => {
  const out: Phrase[] = [];
  anim.tl.beats.forEach((beat) => {
    if (beat.card) return;
    const cut: Word[][] = [[]];
    for (const w of beat.words) { cut.at(-1)!.push(w); if (/[.,!?…]$/.test(w.text)) cut.push([]); }
    const len = (ws: Word[]) => ws.map((w) => w.text).join(" ").length;
    const split = (ws: Word[]): Word[][] => {
      if (len(ws) <= 28) return [ws];
      let best = 1;
      for (let i = 1; i < ws.length; i++) if (Math.abs(len(ws.slice(0, i)) - len(ws.slice(i))) < Math.abs(len(ws.slice(0, best)) - len(ws.slice(best)))) best = i;
      return [...split(ws.slice(0, best)), ...split(ws.slice(best))];
    };
    // a lone word joins its neighbour: "Now, give up your queen!", "Queen a5, check"
    const segs: Word[][] = [];
    const text = (ws: Word[]) => ws.map((w) => w.text).join(" ");
    for (const ws of cut.filter((c) => c.length)) {
      const prev = segs.at(-1);
      if (prev && /,$/.test(prev.at(-1)!.text) && (prev.length === 1 || ws.length === 1) && text(ws) !== beat.stamp && text([...prev, ...ws]).length <= 28) prev.push(...ws);
      else segs.push(ws);
    }
    for (const ws of segs.flatMap(split)) out.push({ words: ws, t0: ws[0].t0 - 0.05, t1: 0, beat, stamp: beat.stamp === ws.map((w) => w.text).join(" ") });
  });
  const card = anim.tl.beats.find((b) => b.card)?.t0 ?? anim.tl.duration;
  out.forEach((p, i) => { p.t1 = Math.min(out[i + 1]?.t0 ?? Infinity, card - 0.1); if (p.stamp) p.t1 = Math.min(p.t1, p.words.at(-1)!.t1 + 1.1); }); // each line stays up until the next one
  return out;
};

export const Captions: React.FC<{ anim: Anim; t: number; font: string }> = ({ anim, t, font }) => {
  const all = React.useMemo(() => phrases(anim), [anim]);
  const p = all.find((q) => t >= q.t0 && t < q.t1);
  return (
    <AbsoluteFill style={{ fontFamily: font }}>
      {p?.stamp ? <Stamp text={p.words.map((w) => w.text).join(" ").replace(/[.]$/, "")} u={t - p.t0} left={p.t1 - t} id={`s${Math.round(p.t0 * 100)}`} /> : p ? <Coach mood={p.beat.mood} phrase={p} t={t} /> : null}
    </AbsoluteFill>
  );
};

const Coach: React.FC<{ mood: Mood; phrase: Phrase; t: number }> = ({ mood, phrase, t }) => {
  return (
    <div style={{ position: "absolute", top: 186, left: 44, right: 44, display: "flex", gap: 30, alignItems: "flex-start" }}>
      <Avatar mood={mood} size={138} />
      <div style={{ flex: 1, position: "relative", height: 264, borderRadius: 30, background: BRAND.raised, border: `3px solid ${BRAND.border}`, boxShadow: "0 18px 44px rgba(0,0,0,0.45)", padding: "20px 34px 0" }}>
        <div style={{ position: "absolute", left: -14, top: 52, width: 24, height: 24, background: BRAND.raised, borderLeft: `3px solid ${BRAND.border}`, borderBottom: `3px solid ${BRAND.border}`, transform: "rotate(45deg)" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontWeight: 700, fontSize: 33, color: BRAND.ink, letterSpacing: "-0.01em" }}>
          {brand.coach}<span style={{ background: BRAND.bg, color: MOOD[mood].ring, borderRadius: 999, padding: "3px 18px 5px", fontSize: 27 }}>{MOOD[mood].label}</span>
        </div>
        <div style={{ height: 186, display: "flex", alignItems: "center" }}>
          <div style={{ fontWeight: 800, fontSize: 74, lineHeight: 1.1, letterSpacing: "-0.035em", color: "#f8fafc", textWrap: "balance" }}>
            {phrase.words.map((w, i) => {
              const a = ramp(t, w.t0 - 0.06, w.t0 + 0.06), hot = phrase.beat.hot[key(w.text)], square = /^[a-h][1-8][.,!?]*$/.test(w.text);
              return <span key={i} style={{ display: "inline-block", whiteSpace: "pre", opacity: 0.3 + 0.7 * a, color: hot ? HOT[hot] : square ? BRAND.square : undefined, transform: `translateY(${(1 - a) * 5}px)` }}>{w.text.replace(/'/g, "’").replace(/[.]$/, "") + (i < phrase.words.length - 1 ? " " : "")}</span>;
            }).reduce<React.ReactNode[]>((o, s, i) => (i ? [...o, <wbr key={`b${i}`} />, s] : [s]), [])}
          </div>
        </div>
      </div>
    </div>
  );
};

/** the coach: a knight whose face follows the mood. Swap this drawing for your own mascot. */
const Avatar: React.FC<{ mood: Mood; size: number }> = ({ mood, size }) => {
  const c = MOOD[mood].ring, face = { fill: "none", stroke: "#162536", strokeWidth: 1.7, strokeLinecap: "round" as const }, dot = { fill: "#162536", stroke: "#162536", strokeWidth: 1.7 };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ flex: "none", marginTop: 4, filter: "drop-shadow(0 12px 24px rgba(0,0,0,0.5))" }}>
      <circle cx="32" cy="32" r="30" fill={BRAND.bg} stroke={c} strokeWidth="2.4" />
      <path d="M19 52h33v-6h-5c3-17-1-31-15-37l-3 8-7-2 1 8-12 12 5 6 9-3 5-7c0 8-6 10-8 15h-3z" fill="#d9e6f2" stroke="#13223a" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="m33 11-2 8c11 6 14 16 12 27h4c3-17-1-29-14-35Z" fill="#8397ae" />
      <path d="M20 47h31v5H20z" fill={c} />
      {mood === "idle" ? <g><circle cx="27" cy="26" r="1.8" {...dot} /><path d="m24 22 6 0m-13 15 4-1" {...face} /></g> : null}
      {mood === "good" ? <path d="M24 26q3-5 6 0m-13 11q4 2 7-2" {...face} /> : null}
      {mood === "great" ? <path d="M23 26q4-7 8 0m-14 10q4 5 8-2" {...face} /> : null}
      {mood === "inaccuracy" ? <g><circle cx="27" cy="27" r="1.6" {...dot} /><path d="m23 24 8-4m-14 17 5-2" {...face} /></g> : null}
      {mood === "blunder" ? <g><path d="m24 23 6 6m0-6-6 6" {...face} /><ellipse cx="19" cy="37" rx="2" ry="2.6" {...dot} /></g> : null}
      {mood === "thinking" ? <g><path d="m23 24 6-2m-12 15 5-1" {...face} /><circle cx="27" cy="27" r="1.6" {...dot} /></g> : null}
      {mood === "great" ? <path d="m49 11 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffd16f" stroke="#4d3b21" /> : null}
    </svg>
  );
};

/** the big moments: slanted, gradient, white-edged letters */
const Stamp: React.FC<{ text: string; u: number; left: number; id: string }> = ({ text, u, left, id }) => {
  const s = interpolate(u, [0, 0.12, 0.2, 0.3], [1.7, 0.95, 1.03, 1], { ...clampOpt, easing: Easing.out(Easing.quad) });
  const a = interpolate(u, [0, 0.08], [0, 1], clampOpt) * interpolate(left, [0, 0.18], [0, 1], clampOpt);
  const T = text.toUpperCase(), size = Math.min(158, 980 / (T.length * 0.715));
  const common = { x: 540, y: 372, textAnchor: "middle" as const, fontWeight: 900, fontSize: size, letterSpacing: "0.012em", strokeLinejoin: "round" as const };
  return (
    <svg width={1080} height={560} viewBox="0 0 1080 560" style={{ position: "absolute", top: 0, left: 0, opacity: a, transform: `scale(${s}) rotate(-2.5deg)`, transformOrigin: "540px 330px", filter: "drop-shadow(0 0 26px rgba(46,224,140,0.55)) drop-shadow(0 12px 18px rgba(0,0,0,0.5))" }}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0.12" stopColor="#d9ffee" /><stop offset="0.5" stopColor="#4fe89c" /><stop offset="0.92" stopColor="#0f9f75" /></linearGradient></defs>
      <g transform="translate(540 330) skewX(-11) translate(-540 -330)">
        <text {...common} fill="#071512" stroke="#071512" strokeWidth={30}>{T}</text>
        <text {...common} fill="#f4fff9" stroke="#f4fff9" strokeWidth={11}>{T}</text>
        <text {...common} fill={`url(#${id})`}>{T}</text>
      </g>
    </svg>
  );
};

/** move badges, pinned to the piece that earned them */
export const Badges: React.FC<{ anim: Anim; t: number; width: number; height: number; font: string }> = ({ anim, t, width, height, font }) => {
  const on = anim.badges(t);
  if (!on.length) return null;
  const c = anim.camera(t), cam = new THREE.PerspectiveCamera(FOV, width / height, 1, 120);
  cam.position.set(...c.pos); cam.lookAt(...c.target);
  cam.setViewOffset(width, height, 0, height * SCREEN_LIFT, width, height);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  return <>{on.map((b) => {
    const q = anim.pose(b.piece, t), type = anim.tl.pieces.find((p) => p.id === b.piece)!.type;
    const tall: Record<string, number> = { q: 1.75, k: 1.9, b: 1.45, n: 1.25, r: 1.1, p: 1 };
    const p = new THREE.Vector3(q.x - 0.3, q.y + tall[type] * 1.04, q.z).project(cam);
    const u = t - b.t0, out = ramp(t, b.end, b.end + 0.2);
    const s = interpolate(u, [0, 0.14, 0.26, 0.36], [0, 1.25, 0.94, 1], { ...clampOpt, easing: Easing.out(Easing.quad) }) * (1 - out * 0.5);
    const good = b.kind.startsWith("!"), size = 92;
    return (
      <div key={b.piece + b.t0} style={{ position: "absolute", left: ((p.x + 1) / 2) * width - size / 2, top: ((1 - p.y) / 2) * height - size / 2, width: size, height: size, borderRadius: "50%", display: "grid", placeItems: "center", opacity: 1 - out, transform: `scale(${s})`,
        background: good ? "linear-gradient(#7dfbc0, #17b47c)" : BRAND.blunderBadge, border: "4px solid #fff", color: good ? "#05261b" : "#fff", fontFamily: font, fontWeight: 900, fontSize: 53, lineHeight: 1, letterSpacing: "-0.02em",
        boxShadow: good ? "0 0 44px rgba(60,235,155,0.75), 0 8px 20px rgba(0,0,0,0.45)" : "0 0 34px rgba(229,83,75,0.55), 0 8px 20px rgba(0,0,0,0.45)" }}><span style={{ transform: good ? "skewX(-9deg)" : undefined }}>{b.kind}</span></div>
    );
  })}</>;
};

/** the last card: the logo, the promise, where to go */
export const EndCard: React.FC<{ anim: Anim; t: number; font: string }> = ({ anim, t, font }) => {
  const b = anim.tl.beats.find((q) => q.card);
  if (!b || t < b.t0 - 0.25) return null;
  const a = ramp(t, b.t0 - 0.2, b.t0 + 0.35), u = t - b.t0;
  const pop = interpolate(u, [-0.05, 0.28, 0.45, 0.6], [0.72, 1.04, 0.992, 1], { ...clampOpt, easing: Easing.out(Easing.quad) });
  const rise = (d: number) => ({ opacity: ramp(u, d, d + 0.4), transform: `translateY(${(1 - ramp(u, d, d + 0.45)) * 26}px)` });
  const site = b.words.find((w) => w.key === "at")?.t0 ?? b.t0 + 2, d = site - b.t0;
  const L = 430;
  return (
    <AbsoluteFill style={{ fontFamily: font, opacity: a, background: "radial-gradient(circle at 50% 33.5%, #1d4a3c 0%, #14231f 26%, #11161b 48%, #0c0f13 80%)" }}>
      <div style={{ position: "absolute", top: 430, left: 540 - L / 2, width: L, height: L, transform: `scale(${pop})`, borderRadius: L * brand.logoCorner, boxShadow: `0 0 ${90 + 14 * Math.sin(t * 2)}px rgba(60,230,155,0.42), 0 30px 60px rgba(0,0,0,0.5)` }}>
        <Img src={staticFile(brand.logo)} style={{ width: L, height: L, borderRadius: L * brand.logoCorner, display: "block" }} />
      </div>
      <div style={{ position: "absolute", top: 928, left: 0, right: 0, textAlign: "center", fontWeight: 800, fontSize: 128, letterSpacing: "-0.045em", color: "#f8fafc", lineHeight: 1, ...rise(0.12) }}>{brand.name.map(([p, c]) => <span key={p} style={{ color: c }}>{p}</span>)}</div>
      <div style={{ position: "absolute", top: 1092, left: 0, right: 0, textAlign: "center", fontWeight: 600, fontSize: 60, letterSpacing: "-0.025em", lineHeight: 1.2, color: "#c9d4df", ...rise(0.35) }}>{brand.tagline.map((l) => <div key={l}>{l}</div>)}</div>
      <div style={{ position: "absolute", top: 1298, left: 0, right: 0, display: "flex", justifyContent: "center", ...rise(d) }}>
        <div style={{ background: BRAND.accent, color: BRAND.bg, fontWeight: 800, fontSize: 66, letterSpacing: "-0.03em", borderRadius: 30, padding: "24px 58px 28px", lineHeight: 1 }}>{brand.url}</div>
      </div>
    </AbsoluteFill>
  );
};
