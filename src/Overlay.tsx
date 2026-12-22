import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile } from "remotion";
import * as THREE from "three";
import brand from "../brand.json";
import { Anim, clamp, ramp } from "./anim";
import { BRAND } from "./ChessScene";
import { Gag } from "./Gag";
import { cameraAt, coachGagAt, TALL } from "./gagPlace";
import { GAG_LIFE } from "./gagSpot";
import { key, phrases, type Phrase } from "./phrases";
import type { Hot, Mood } from "./types";

// The look follows the BlunderRep site (its DESIGN.md): flat fills, chunky pieces that stand on a solid lower edge in
// their rim colour, a white highlight along the top, no glows and no gradients. A phone's 1px is 2.77px here (390 → 1080).
const clampOpt = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const HOT: Record<Hot, string> = { good: BRAND.hotGood, bad: BRAND.hotBad, gold: BRAND.gold };
const MOOD = brand.moods as Record<Mood, { rep: string; ring: string; label: string }>; // Rep's face, the tag colour and the tag
/** Rep, the coach, drawn by the site's own mascot component (public/rep/<mood>.svg, facing right toward what he says) */
const rep = (mood: Mood, facing: "left" | "right" = "right") => staticFile(`rep/${MOOD[mood].rep}${facing === "right" ? "-right" : ""}.svg`);

/** Rep acts like a cartoon, the way the animated chess channels do it: he breathes, bobs on every word he says, and
 *  reacts when his face changes (jumps and shakes at a blunder, hops for a good move, tilts his head while he thinks).
 *  `since` is when the face changed; `talk` is when the last word started. Times are in seconds. */
const act = (mood: Mood, t: number, since: number, talk = -9) => {
  const r = t - since, w = t - talk, ease = (x: number) => Math.exp(-x);
  let x = 0, y = 0, rot = 0, sx = 1, sy = 1;
  // breathing, always
  const br = Math.sin(t * Math.PI * 1.6); sy += 0.025 * br; sx -= 0.015 * br;
  // a little bob on each spoken word
  if (w >= 0 && w < 0.4) { const b = Math.sin(Math.min(w / 0.16, 1) * Math.PI) * ease(w * 6); y -= 14 * b; sy += 0.05 * b; sx -= 0.03 * b; }
  if (since > 0 && r >= 0) {
    if (mood === "blunder") { // jolt up, stretch tall, shake it off
      const j = r < 0.3 ? Math.sin((r / 0.3) * Math.PI) : 0; y -= 70 * j; sy += 0.22 * j; sx -= 0.14 * j;
      x += 16 * Math.sin(r * 58) * ease(r * 4.5); rot += 7 * Math.sin(r * 47) * ease(r * 4.5);
    } else if (mood === "good" || mood === "great") { // a hop (two for a great move), a squash on landing, a happy wiggle
      const hops = mood === "great" ? [[0, 0.36, 96], [0.42, 0.7, 44]] : [[0, 0.34, 64]];
      for (const [a, b, h] of hops) if (r >= a && r < b) { const k = (r - a) / (b - a); y -= h * Math.sin(k * Math.PI); sy += 0.1 * Math.sin(k * Math.PI); sx -= 0.06 * Math.sin(k * Math.PI); }
      for (const [, b] of hops) { const l = r - b; if (l >= 0 && l < 0.3) { const q = Math.sin((l / 0.3) * Math.PI) * ease(l * 3); sy -= 0.16 * q; sx += 0.12 * q; } }
      rot += 9 * Math.sin(r * 16) * ease(r * 3);
    } else if (mood === "inaccuracy") { // a double take
      rot += 14 * Math.sin(r * 11) * ease(r * 2.2); x += 10 * Math.sin(r * 11) * ease(r * 2.2);
    }
  }
  if (mood === "thinking") { rot += 6 * Math.sin(t * 2.4); y += 4 * Math.sin(t * 4.8); }
  if (mood === "inaccuracy") rot += 4 * Math.sin(t * 3);
  return `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${sx}, ${sy})`;
};

/** a chunky face: fill, a rim-coloured border and lower edge, and a highlight along the top */
const chunk = (face: string, rim: string, depth = 16, border = 5): React.CSSProperties => ({
  background: face, border: `${border}px solid ${rim}`, boxShadow: `inset 0 ${Math.round(depth / 3)}px 0 rgba(255,255,255,0.32), 0 ${depth}px 0 ${rim}`,
});
/** a dark card: night-850, a night-600 border all the way round, a near-black lower edge */
const card = (depth = 16): React.CSSProperties => ({ background: BRAND.card, border: `5px solid ${BRAND.cardEdge}`, boxShadow: `0 ${depth}px 0 ${BRAND.depth}` });

export const Captions: React.FC<{ anim: Anim; t: number; font: string }> = ({ anim, t, font }) => {
  const all = React.useMemo(() => phrases(anim.tl), [anim]);
  const cd = anim.tl.countdowns?.find((c) => t >= c.t0 && t < c.t1);
  const i = all.findIndex((q) => t >= q.t0 && t < q.t1), p = all[i];
  // when the card came up (after a gap, a stamp or the timer) and when Rep's face last changed
  let up = i, face = i;
  while (up > 0 && !all[up - 1].stamp && all[up - 1].t1 >= all[up].t0 - 0.01) up--;
  while (face > up && all[face - 1].beat.mood === p.beat.mood) face--;
  return (
    <AbsoluteFill style={{ fontFamily: font }}>
      {cd ? <Countdown t={t} c={cd} /> : p?.stamp ? <Stamp text={p.words.map((w) => w.text).join(" ").replace(/[.]$/, "")} u={t - p.t0} left={p.t1 - t} tone={p.beat.stampTone ?? "good"} /> : p && anim.tl.format === "duel" ? <Line phrase={p} t={t} /> : p ? <Coach mood={p.beat.mood} phrase={p} t={t} up={all[up].t0} face={face > up ? all[face].t0 : all[up].t0} /> : null}
    </AbsoluteFill>
  );
};

const BOX: Record<Hot | "plain", { face: string; rim: string; ink: string }> = {
  plain: { face: BRAND.tile, rim: BRAND.tileEdge, ink: BRAND.tileInk }, good: { face: BRAND.good, rim: BRAND.goodRim, ink: BRAND.goodInk },
  bad: { face: BRAND.bad, rim: BRAND.badRim, ink: BRAND.badInk }, gold: { face: BRAND.gold, rim: BRAND.goldRim, ink: BRAND.goldInk },
};
const TOP = 196; // under the apps' own buttons at the top of the screen

/** Coach Rep says it: Rep beside a dark card with his name, a tag for his mood, and the line; each word lights up as it's spoken.
 *  The card eases in when it comes back after a gap; Rep pops when his face changes. The hook is lit from the first frame (the thumbnail). */
const Coach: React.FC<{ mood: Mood; phrase: Phrase; t: number; up: number; face: number }> = ({ mood, phrase, t, up, face }) => {
  const u = t - up, a = up <= 0 ? 1 : ramp(u, 0, 0.12), rise = up <= 0 ? 0 : (1 - ramp(u, 0, 0.18)) * 14;
  // the site's "bouncy" spring, sampled: 0 → 1.12 → 1
  const pop = t - face < 0 || face <= 0 ? 1 : interpolate(t - face, [0, 0.1, 0.22, 0.34], [0.84, 1.12, 0.97, 1], { ...clampOpt, easing: Easing.out(Easing.quad) });
  const lit = phrase.t0 <= 0, m = MOOD[mood], talk = phrase.words.filter((w) => w.t0 <= t).at(-1)?.t0 ?? -9;
  // the hook is shown whole: two lines in the usual type, or up to three in smaller type when it's long
  const len = phrase.words.map((w) => w.text).join(" ").length, size = !phrase.hook || len <= 30 ? 74 : len <= 40 ? 64 : 56;
  return (
    <div style={{ position: "absolute", top: 176, left: 22, right: 40, display: "flex", gap: 8, alignItems: "flex-start", opacity: a, transform: `translateY(${rise}px)` }}>
      <div style={{ flex: "none", width: 236, height: 236, marginTop: 24, transform: `scale(${pop})`, transformOrigin: "50% 85%" }}>
        <Img src={rep(mood)} style={{ width: 236, height: 236, display: "block", overflow: "visible", transform: act(mood, t, face, talk), transformOrigin: "50% 92%" }} />
      </div>
      <div style={{ flex: 1, height: 272, borderRadius: 60, padding: "22px 38px 0", ...card() }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontWeight: 800, fontSize: 34, color: BRAND.bubbleInk }}>
          {brand.coach}<span style={{ background: BRAND.pill, color: m.ring, borderRadius: 999, padding: "4px 20px 6px", fontSize: 28, fontWeight: 800 }}>{m.label}</span>
        </div>
        <div style={{ height: 190, display: "flex", alignItems: "center" }}>
          <div style={{ fontWeight: 900, fontSize: size, lineHeight: 1.08, letterSpacing: "-0.01em", color: BRAND.bubbleText, textWrap: "balance" }}>
            {phrase.words.map((w, i) => {
              const a = lit ? 1 : ramp(t, w.t0 - 0.06, w.t0 + 0.06), hot = phrase.beat.hot[key(w.text)], square = /^[a-h][1-8][.,!?]*$/.test(w.text);
              // only the line's own last full stop goes: the hook can be two sentences ("Mate in 2. White to move.")
              const last = i === phrase.words.length - 1, text = w.text.replace(/'/g, "’");
              return <span key={i} style={{ display: "inline-block", whiteSpace: "pre", opacity: 0.3 + 0.7 * a, color: hot ? HOT[hot] : square ? BRAND.square : undefined, transform: `translateY(${(1 - a) * 5}px)` }}>{(last ? text.replace(/[.]$/, "") : text + " ")}</span>;
            }).reduce<React.ReactNode[]>((o, x, i) => (i ? [...o, <wbr key={`b${i}`} />, x] : [x]), [])}
          </div>
        </div>
      </div>
    </div>
  );
};

/** a duel's captions: a few words at a time, each word on its own chunky tile; the word that matters is coloured */
const Line: React.FC<{ phrase: Phrase; t: number }> = ({ phrase, t }) => {
  const u = t - phrase.t0, a = phrase.t0 <= 0 ? 1 : ramp(u, 0, 0.07), s = phrase.t0 <= 0 ? 1 : interpolate(u, [0, 0.09, 0.16], [0.9, 1.04, 1], { ...clampOpt, easing: Easing.out(Easing.quad) });
  // the hook is shown whole: up to three rows, in smaller tiles when it's long
  const fs = phrase.hook && phrase.words.map((w) => w.text).join(" ").length > 30 ? 54 : 62;
  return (
    <div style={{ position: "absolute", top: TOP, left: 56, right: 56, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "22px 12px", opacity: a, transform: `scale(${s})`, transformOrigin: "50% 40px" }}>
      {phrase.words.map((w, i) => {
        const hot = phrase.beat.hot[key(w.text)], square = /^[a-h][1-8][.,!?]*$/.test(w.text), c = BOX[hot ?? "plain"];
        return (
          <span key={i} style={{ display: "inline-block", whiteSpace: "pre", color: !hot && square ? BRAND.square : c.ink, fontWeight: 900, fontSize: fs, lineHeight: 1,
            padding: "10px 18px 14px", borderRadius: 22, ...chunk(c.face, c.rim, 11, 4) }}>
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
  const R = 48, C = 2 * Math.PI * R, frac = clamp(left / (c.t1 - c.t0)), beat = 1 + 0.08 * Math.exp(-((u + 0.15) % 1) * 9);
  return (
    <div style={{ position: "absolute", top: TOP - 8, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 26, opacity: a }}>
      <Img src={rep("thinking")} style={{ width: 170, height: 170, overflow: "visible", transform: act("thinking", t, c.t0), transformOrigin: "50% 92%" }} />
      <span style={{ color: BRAND.goodInk, fontWeight: 900, fontSize: 76, lineHeight: 1, padding: "16px 30px 22px", borderRadius: 30, transform: "rotate(-2deg)", ...chunk(BRAND.good, BRAND.goodRim) }}>Your turn</span>
      <div style={{ width: 140, height: 140, borderRadius: "50%", transform: `scale(${beat})`, display: "grid", placeItems: "center", ...card(12) }}>
        <svg width={120} height={120} viewBox="0 0 120 120" style={{ position: "absolute" }}>
          <circle cx={60} cy={60} r={R} fill="none" stroke={BRAND.tile} strokeWidth={11} />
          <circle cx={60} cy={60} r={R} fill="none" stroke={BRAND.good} strokeWidth={11} strokeLinecap="round" strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 60 60)" />
        </svg>
        <span style={{ position: "relative", color: BRAND.tileInk, fontWeight: 900, fontSize: 60, fontVariantNumeric: "tabular-nums" }}>{n}</span>
      </div>
    </div>
  );
};

/** the big moments: a tilted chunky tile */
const Stamp: React.FC<{ text: string; u: number; left: number; tone: "good" | "bad" }> = ({ text, u, left, tone }) => {
  const s = interpolate(u, [0, 0.1, 0.18, 0.28], [1.8, 0.94, 1.05, 1], { ...clampOpt, easing: Easing.out(Easing.quad) });
  const a = interpolate(u, [0, 0.06], [0, 1], clampOpt) * interpolate(left, [0, 0.16], [0, 1], clampOpt);
  const size = Math.min(124, 900 / (text.length * 0.62)), c = BOX[tone];
  return (
    <div style={{ position: "absolute", top: TOP + 12, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: a }}>
      <div style={{ transform: `rotate(-4deg) scale(${s})`, color: c.ink, fontWeight: 900, fontSize: size, lineHeight: 1, padding: "20px 44px 28px", borderRadius: 40, ...chunk(c.face, c.rim, 22, 7) }}>{text}</div>
    </div>
  );
};

/** the site's move marks: a flat solid circle, a bold glyph, a thin darker lip; no gloss, no glow */
const BADGE: Record<string, { face: string; lip: string; ink: string }> = {
  "!!": { face: BRAND.brilliantBadge, lip: BRAND.brilliantBadgeLip, ink: BRAND.brilliantBadgeInk },
  "!": { face: BRAND.goodBadge, lip: BRAND.goodBadgeLip, ink: BRAND.goodBadgeInk },
  "?": { face: BRAND.mistakeBadge, lip: BRAND.mistakeBadgeLip, ink: "#2a1300" },
  "??": { face: BRAND.blunderBadge, lip: BRAND.blunderBadgeLip, ink: "#ffffff" },
};

/** move badges, pinned to the piece that earned them */
export const Badges: React.FC<{ anim: Anim; t: number; width: number; height: number; font: string }> = ({ anim, t, width, height, font }) => {
  const on = anim.badges(t);
  if (!on.length) return null;
  const cam = cameraAt(anim, t, width, height);
  return <>{on.map((b) => {
    const q = anim.pose(b.piece, t), type = anim.tl.pieces.find((p) => p.id === b.piece)!.type;
    const p = new THREE.Vector3(q.x - 0.3, q.y + TALL[type] * 1.04, q.z).project(cam);
    const u = t - b.t0, out = ramp(t, b.end, b.end + 0.2);
    const s = interpolate(u, [0, 0.14, 0.26, 0.36], [0, 1.25, 0.94, 1], { ...clampOpt, easing: Easing.out(Easing.quad) }) * (1 - out * 0.5);
    const k = BADGE[b.kind] ?? BADGE["!"], size = 96;
    return (
      <div key={b.piece + b.t0} style={{ position: "absolute", left: ((p.x + 1) / 2) * width - size / 2, top: ((1 - p.y) / 2) * height - size / 2, width: size, height: size, borderRadius: "50%", display: "grid", placeItems: "center", opacity: 1 - out, transform: `scale(${s})`,
        background: k.face, border: `4px solid ${BRAND.depth}`, boxShadow: `inset 0 -9px 0 ${k.lip}`, color: k.ink, fontFamily: font, fontWeight: 900, fontSize: 52, lineHeight: 1, paddingBottom: 6 }}>{b.kind}</div>
    );
  })}</>;
};

/** The gags (src/Gag.tsx), each on its square (src/gagPlace.ts); a gag whose square is off screen isn't drawn (its sound
 *  still plays, but the build doesn't let that happen) */
export const Gags: React.FC<{ anim: Anim; t: number; width: number; height: number }> = ({ anim, t, width, height }) => {
  const on = (anim.tl.gags ?? []).filter((g) => t >= g.t && t < g.t + GAG_LIFE[g.icon]);
  return <>{on.map((g) => {
    const s = coachGagAt(anim, g, t, width, height);
    return s ? <Gag key={`${g.icon}${g.t}`} icon={g.icon} u={t - g.t} x={s.x} y={s.y} k={s.k} flip={s.flip} /> : null;
  })}</>;
};
