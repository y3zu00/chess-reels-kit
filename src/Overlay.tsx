import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile } from "remotion";
import * as THREE from "three";
import brand from "../brand.json";
import { Anim, FOV, SCREEN_LIFT, clamp, ramp } from "./anim";
import { BRAND } from "./ChessScene";
import type { Beat, Hot, Word } from "./types";

const clampOpt = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const key = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}+#-]/gu, "").replace(/[+#]$/, "");

export type Phrase = { words: Word[]; t0: number; t1: number; beat: Beat; stamp: boolean };
/** what is said, a few words at a time: cut at punctuation, and in half when a piece is still too long to read at a glance */
export const phrases = (anim: Anim): Phrase[] => {
  const out: Phrase[] = [];
  anim.tl.beats.forEach((beat) => {
    if (beat.card) return;
    const cut: Word[][] = [[]];
    for (const w of beat.words) { cut.at(-1)!.push(w); if (/[.,!?…]$/.test(w.text)) cut.push([]); }
    const len = (ws: Word[]) => ws.map((w) => w.text).join(" ").length;
    const split = (ws: Word[]): Word[][] => {
      if (len(ws) <= 24) return [ws];
      let best = 1;
      for (let i = 1; i < ws.length; i++) if (Math.abs(len(ws.slice(0, i)) - len(ws.slice(i))) < Math.abs(len(ws.slice(0, best)) - len(ws.slice(best)))) best = i;
      return [...split(ws.slice(0, best)), ...split(ws.slice(best))];
    };
    // a lone word joins its neighbour: "Now, give up your queen!", "Queen a5, check"
    const segs: Word[][] = [];
    const text = (ws: Word[]) => ws.map((w) => w.text).join(" ");
    for (const ws of cut.filter((c) => c.length)) {
      const prev = segs.at(-1);
      if (prev && /,$/.test(prev.at(-1)!.text) && (prev.length === 1 || ws.length === 1) && text(ws) !== beat.stamp && text([...prev, ...ws]).length <= 24) prev.push(...ws);
      else segs.push(ws);
    }
    for (const ws of segs.flatMap(split)) out.push({ words: ws, t0: ws[0].t0 - 0.05, t1: 0, beat, stamp: beat.stamp === ws.map((w) => w.text).join(" ") });
  });
  if (out[0]) out[0].t0 = 0; // the hook is on screen from the first frame
  const card = anim.tl.beats.find((b) => b.card)?.t0 ?? anim.tl.duration;
  out.forEach((p, i) => { p.t1 = Math.min(out[i + 1]?.t0 ?? Infinity, card - 0.1); if (p.stamp) p.t1 = Math.min(p.t1, p.words.at(-1)!.t1 + 1.1); }); // each line stays up until the next one
  return out;
};

export const Captions: React.FC<{ anim: Anim; t: number; font: string }> = ({ anim, t, font }) => {
  const all = React.useMemo(() => phrases(anim), [anim]);
  const cd = anim.tl.countdowns?.find((c) => t >= c.t0 && t < c.t1);
  const p = all.find((q) => t >= q.t0 && t < q.t1);
  return (
    <AbsoluteFill style={{ fontFamily: font }}>
      {cd ? <Countdown t={t} c={cd} /> : p?.stamp ? <Stamp text={p.words.map((w) => w.text).join(" ").replace(/[.]$/, "")} u={t - p.t0} left={p.t1 - t} tone={p.beat.stampTone ?? "good"} /> : p ? <Line phrase={p} t={t} /> : null}
    </AbsoluteFill>
  );
};

const BOX: Record<Hot | "plain", { bg: string; ink: string }> = {
  plain: { bg: BRAND.tile, ink: BRAND.tileInk }, good: { bg: BRAND.good, ink: BRAND.goodInk }, bad: { bg: BRAND.bad, ink: BRAND.badInk }, gold: { bg: BRAND.gold, ink: BRAND.goldInk },
};
const TOP = 196; // under the apps' own buttons at the top of the screen

/** what's being said, a few words at a time, each word on its own tile; the word that matters is coloured */
const Line: React.FC<{ phrase: Phrase; t: number }> = ({ phrase, t }) => {
  const u = t - phrase.t0, a = phrase.t0 <= 0 ? 1 : ramp(u, 0, 0.07), s = phrase.t0 <= 0 ? 1 : interpolate(u, [0, 0.09, 0.16], [0.9, 1.03, 1], { ...clampOpt, easing: Easing.out(Easing.quad) });
  return (
    <div style={{ position: "absolute", top: TOP, left: 60, right: 60, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "12px 10px", opacity: a, transform: `scale(${s})`, transformOrigin: "50% 40px" }}>
      {phrase.words.map((w, i) => {
        const hot = phrase.beat.hot[key(w.text)], square = /^[a-h][1-8][.,!?]*$/.test(w.text), c = BOX[hot ?? "plain"];
        return (
          <span key={i} style={{ display: "inline-block", whiteSpace: "pre", background: c.bg, color: !hot && square ? BRAND.square : c.ink, fontWeight: 800, fontSize: 62, lineHeight: 1, letterSpacing: "-0.025em",
            padding: "10px 15px 14px", borderRadius: 10, boxShadow: "0 8px 22px rgba(10,14,18,0.25)" }}>
            {w.text.replace(/'/g, "’").replace(/[.]$/, "")}
          </span>
        );
      })}
    </div>
  );
};

/** "your turn": the clock runs while the viewer looks for the move */
const Countdown: React.FC<{ t: number; c: { t0: number; t1: number } }> = ({ t, c }) => {
  const u = t - c.t0, left = c.t1 - t, n = Math.max(1, Math.ceil(left - 0.15)), a = ramp(u, 0, 0.15) * ramp(left, 0, 0.15);
  const R = 50, C = 2 * Math.PI * R, frac = clamp(left / (c.t1 - c.t0)), beat = 1 + 0.08 * Math.exp(-((u + 0.15) % 1) * 9);
  return (
    <div style={{ position: "absolute", top: TOP - 8, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 22, opacity: a }}>
      <span style={{ background: BRAND.good, color: BRAND.goodInk, fontWeight: 900, fontSize: 76, lineHeight: 1, letterSpacing: "-0.03em", padding: "16px 28px 20px", borderRadius: 16, boxShadow: "0 10px 26px rgba(10,14,18,0.3)", transform: "rotate(-2deg)" }}>YOUR TURN</span>
      <svg width={132} height={132} viewBox="0 0 132 132" style={{ transform: `scale(${beat})`, filter: "drop-shadow(0 10px 20px rgba(10,14,18,0.3))" }}>
        <circle cx={66} cy={66} r={62} fill="rgba(13,16,21,0.94)" />
        <circle cx={66} cy={66} r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={10} />
        <circle cx={66} cy={66} r={R} fill="none" stroke={BRAND.good} strokeWidth={10} strokeLinecap="round" strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 66 66)" />
        <text x={66} y={68} textAnchor="middle" dominantBaseline="middle" fill="#f8fafc" fontWeight={900} fontSize={60}>{n}</text>
      </svg>
    </div>
  );
};

/** the big moments: a tilted tile */
const Stamp: React.FC<{ text: string; u: number; left: number; tone: "good" | "bad" }> = ({ text, u, left, tone }) => {
  const s = interpolate(u, [0, 0.1, 0.18, 0.28], [1.8, 0.94, 1.04, 1], { ...clampOpt, easing: Easing.out(Easing.quad) });
  const a = interpolate(u, [0, 0.06], [0, 1], clampOpt) * interpolate(left, [0, 0.16], [0, 1], clampOpt);
  const T = text.toUpperCase(), size = Math.min(124, 900 / (T.length * 0.66)), c = BOX[tone];
  return (
    <div style={{ position: "absolute", top: TOP + 12, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: a }}>
      <div style={{ transform: `rotate(-4deg) scale(${s})`, background: c.bg, color: c.ink, fontWeight: 900, fontSize: size, lineHeight: 1, letterSpacing: "-0.02em", padding: "18px 40px 24px", borderRadius: 18,
        border: "5px solid rgba(255,255,255,0.92)", boxShadow: tone === "good" ? "0 0 60px rgba(34,197,94,0.45), 0 20px 40px rgba(8,12,16,0.4)" : "0 0 60px rgba(229,83,75,0.45), 0 20px 40px rgba(8,12,16,0.4)" }}>{T}</div>
    </div>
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
