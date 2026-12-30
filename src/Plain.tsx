// The plain look: what the reels of 5 to 14 December 2026 wore (the Petrov trap, the Englund, "Blunder or Brilliant?").
// A near-black background, one big title for the hook, then a few words at a time, each on a small dark tile, with the
// word that matters in colour. No mascot, no floor, no light rays, no confetti. A script or brand.json picks it ("look").
import React from "react";
import { AbsoluteFill } from "remotion";
import brand from "../brand.json";
import { Anim, clamp, ramp } from "./anim";
import { ASK_BOX } from "./askBox";
import { key, phrases, type Phrase } from "./phrases";
import type { Ask, Hot } from "./types";

const CARD = "rgba(15,19,27,.96)", TILE = "rgba(13,17,22,.9)", WHITE = "#ffffff";
const HOT: Record<Hot, { face: string; ink: string }> = { good: { face: "#22c55e", ink: "#07130b" }, bad: { face: "#e5534b", ink: WHITE }, gold: { face: "#ffcf5c", ink: "#1c1503" } };
const SQUARE = "#a7f3c4"; // a square's name ("e2")
const TOP = 190, SIZE = 62; // clear of the apps' own buttons at the top

const Tile: React.FC<{ text: string; hot?: Hot; size?: number; on?: number }> = ({ text, hot, size = SIZE, on = 1 }) => (
  <span style={{ display: "inline-block", whiteSpace: "pre", fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: "-0.02em", padding: `${size * 0.16}px ${size * 0.25}px ${size * 0.2}px`, borderRadius: 11,
    background: hot ? HOT[hot].face : TILE, color: hot ? HOT[hot].ink : /^[a-h][1-8][.,!?]*$/.test(text) ? SQUARE : WHITE, opacity: 0.42 + 0.58 * on }}>{text}</span>
);
const row: React.CSSProperties = { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10 };

/** the hook, whole, from the first frame: this is the thumbnail */
const Title: React.FC<{ p: Phrase }> = ({ p }) => {
  const text = p.words.map((w) => w.text).join(" "), size = text.length <= 34 ? 88 : text.length <= 42 ? 76 : 66;
  return (
    <div style={{ position: "absolute", left: 54, right: 54, top: 176, minHeight: 170, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "20px 28px 26px", borderRadius: 24, background: CARD }}>
      <div style={{ fontWeight: 900, fontSize: size, lineHeight: 1.03, letterSpacing: "-0.045em", color: WHITE, textWrap: "balance" }}>
        {p.words.map((w, i) => { const h = p.beat.hot[key(w.text)], last = i === p.words.length - 1; return <React.Fragment key={i}><span style={{ color: h ? HOT[h].face : undefined }}>{last ? w.text.replace(/[.]$/, "") : w.text}</span>{last ? null : " "}</React.Fragment>; })}
      </div>
    </div>
  );
};

export const PlainCaptions: React.FC<{ anim: Anim; t: number; font: string }> = ({ anim, t, font }) => {
  const all = React.useMemo(() => phrases(anim.tl), [anim]);
  const cd = anim.tl.countdowns?.find((c) => t >= c.t0 && t < c.t1), p = all.find((q) => t >= q.t0 && t < q.t1);
  const line = cd
    ? <><Tile text="Your turn" /><Tile text={String(Math.max(1, Math.ceil(cd.t1 - t - 0.15)))} hot="gold" /></>
    : p?.words.map((w, i) => {
      const text = i === p.words.length - 1 ? w.text.replace(/[.]$/, "") : w.text;
      return <Tile key={i} text={text} hot={p.stamp ? p.beat.stampTone ?? "good" : p.beat.hot[key(w.text)]} on={ramp(t, w.t0 - 0.06, w.t0 + 0.05)} />;
    });
  return <AbsoluteFill style={{ fontFamily: font }}>{!cd && p?.hook ? <Title p={p} /> : line ? <div style={{ position: "absolute", left: 40, right: 40, top: TOP, ...row }}>{line}</div> : null}</AbsoluteFill>;
};

/** the comment line at the end, in the same type as everything else */
export const PlainAsk: React.FC<{ ask: Ask; t: number; font: string; top: number }> = ({ ask, t, font, top }) => {
  const u = t - ask.t;
  if (u < 0) return null;
  return (
    <div style={{ position: "absolute", top, left: ASK_BOX.left, width: ASK_BOX.width, height: ASK_BOX.height, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: font, opacity: clamp(u / 0.12) }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: "26px 40px 32px", borderRadius: 24, background: CARD, color: WHITE, whiteSpace: "nowrap" }}>
        <div style={{ ...row, flexWrap: "nowrap", alignItems: "center", gap: 18, fontWeight: 900, fontSize: 66, letterSpacing: "-0.04em", lineHeight: 1 }}>Comment<Tile text={ask.word} hot="good" size={62} /></div>
        <div style={{ fontWeight: 800, fontSize: Math.min(42, 1500 / (`and get ${ask.gift}`.length + 8)), letterSpacing: "-0.02em", lineHeight: 1.1, color: "#c9d1d9" }}>and get {ask.gift}</div>
      </div>
    </div>
  );
};

/** the board's colours in this look */
export const PLAIN = { bg: "#010305", pool: "#021a18", frame: "#0b1014", dark: "#5c9150", light: brand.colors.lightSquare };
