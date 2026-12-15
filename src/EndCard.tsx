// The last card of every format, drawn like the site's hero: the mark and the name, the chunky headline with the
// "??" that slams onto "blunders" and the "!!" that answers it, Rep, and the address as a chunky button that gets
// pressed. Everything comes from brand.json; the timing follows the words of the closing line.
import { loadFont } from "@remotion/google-fonts/Nunito";
import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useVideoConfig } from "remotion";
import brand from "../brand.json";
import { ramp } from "./anim";
import { key } from "./phrases";

const nunito = loadFont("normal", { weights: ["800", "900"], subsets: ["latin"] }); // the brand's font

type Word = { key: string; t0: number };
type Tone = { face: string; rim: string; ink: string };
const C = brand.card;
const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** the slope of the wipe and its ribbon, like the crossing banners on the site */
const TILT = 4;

/** a round annotation badge (??, !!): one flat face, a darker lower lip */
const Badge: React.FC<{ glyph: string; tone: Tone; size: number }> = ({ glyph, tone, size }) => {
  const lip = size / 11;
  return (
    <span style={{ display: "inline-grid", placeItems: "center", width: size, height: size, borderRadius: "50%", background: tone.face, color: tone.ink, boxShadow: `inset 0 -${lip}px 0 ${tone.rim}, 0 3px 6px rgba(9,11,14,0.45)`, paddingBottom: lip * 0.6, fontWeight: 900, fontSize: Math.round(size * 0.6), letterSpacing: "-0.04em", lineHeight: 1, textShadow: "none" }}>
      <span style={{ transform: "translateY(0.045em)" }}>{glyph}</span>
    </span>
  );
};

export const BrandCard: React.FC<{ t0: number; words: Word[]; t: number }> = ({ t0, words, t }) => {
  const { fps, width, height } = useVideoConfig();
  if (t < t0 - 0.4) return null;
  const u = t - t0;
  const sp = (at: number, config: { stiffness: number; damping: number; mass?: number }) => spring({ frame: Math.max(0, (t - at) * fps), fps, config });
  const bouncy = { stiffness: 420, damping: 15 }, snappy = { stiffness: 520, damping: 34, mass: 0.8 }, slam = { stiffness: 640, damping: 32 };
  const word = (...k: string[]) => words.find((w) => k.includes(w.key))?.t0;

  // when things happen: the "??" on "blunders", the "!!" on "Elo", the button on the address
  const hit = Math.max(t0 + 0.3, word("blunders", "blunder") ?? t0 + 0.45);
  const answer = Math.max(hit + 0.45, word("elo") ?? hit + 0.55);
  const said = key(brand.spoken.split(" ")[0]);
  const site = Math.max(answer + 0.3, (words.find((w) => w.key === "at" && w.t0 > hit) ?? words.find((w) => w.key === said && w.t0 > hit))?.t0 ?? answer + 0.7);
  const press = site + 0.62;

  // the wipe: the card comes up from the bottom behind a green ribbon
  const p = interpolate(t, [t0 - 0.4, t0 + 0.12], [0, 1], { ...CL, easing: (x) => 1 - Math.pow(1 - x, 3) });
  const slope = Math.tan((TILT * Math.PI) / 180) * (width / 2);
  const edge = interpolate(p, [0, 1], [height + slope + 120, -slope - 160]);
  const clip = `polygon(0 ${edge + slope}px, ${width}px ${edge - slope}px, ${width}px ${height}px, 0 ${height}px)`;

  // the mark and the name
  const logo = sp(t0 + 0.02, bouncy), M = 112;
  // the headline: in place at once, like the site's first paint, rising in line by line
  const line = (k: number) => {
    const s = sp(t0 + 0.06 + k * 0.07, snappy);
    return { opacity: Math.min(1, s * 1.6), transform: `translateY(${(1 - s) * 60}px)` };
  };
  const F = 156, BADGE = Math.round(F * 0.7);
  const drop = sp(hit, slam), pop = sp(hit, bouncy);
  const blunderBadge = { opacity: ramp(t, hit, hit + 0.1), transform: `translateY(${(1 - drop) * -160}%) scale(${1.8 - 0.8 * pop}) rotate(${-38 + 46 * pop}deg)` };
  const dip = interpolate(t, [hit + 0.1, hit + 0.24, hit + 0.38, hit + 0.52], [0, 0.07, -0.01, 0], CL);
  const ans = sp(answer, bouncy);
  const eloBadge = { opacity: ramp(t, answer, answer + 0.1), transform: `scale(${ans}) rotate(${30 - 38 * ans}deg)` };
  // Rep comes up with the headline and hops when the "!!" lands
  const rep = sp(t0 + 0.22, bouncy), R = 410;
  const hop = t > answer ? Math.max(0, Math.sin(Math.min(1, (t - answer) / 0.42) * Math.PI)) * 34 : 0;
  // the button: up on the address, then pressed once like a thumb on it
  const btn = sp(site, bouncy);
  const down = interpolate(t, [press, press + 0.07, press + 0.2, press + 0.34], [0, 1, 1, 0], CL);
  const D = 16, pressed = down * D;

  const chunk = (rim: string) => `0 0.055em 0 ${rim}, 0 0.14em 0.24em rgba(0,0,0,0.5)`;
  const ribbon = { face: C.green.face, rim: C.green.rim };
  return (
    <AbsoluteFill style={{ fontFamily: nunito.fontFamily }}>
      <AbsoluteFill style={{ background: C.bg, clipPath: clip }}>
        <div style={{ position: "absolute", top: 178, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: Math.round(M * 0.3), transform: `scale(${0.6 + 0.4 * logo})`, opacity: Math.min(1, logo * 2) }}>
          <Img src={staticFile(brand.mark)} style={{ height: M, width: Math.round(M * brand.markRatio), display: "block" }} />
          <span style={{ fontWeight: 900, fontSize: Math.round(M * 0.68), letterSpacing: "-0.035em", lineHeight: 1, whiteSpace: "nowrap" }}>
            {(brand.name as [string, string][]).map(([s, col]) => <span key={s} style={{ color: col }}>{s}</span>)}
          </span>
        </div>

        <div style={{ position: "absolute", top: 360, left: 0, right: 0, textAlign: "center", fontWeight: 900, fontSize: F, lineHeight: 1.04, letterSpacing: "-0.02em", color: C.headline, textShadow: chunk(C.headlineRim) }}>
          <div style={line(0)}>{brand.headline[0]}</div>
          <div style={{ ...line(1), whiteSpace: "nowrap" }}>
            <span style={{ display: "inline-block", transform: `translateY(${dip}em)` }}>{brand.headline[1]}</span>
            <span style={{ position: "relative", top: "-0.32em", marginLeft: 14, display: "inline-block", verticalAlign: "baseline", textShadow: "none" }}>
              <span style={{ display: "inline-block", ...blunderBadge }}><Badge glyph="??" tone={C.blunder} size={BADGE} /></span>
            </span>
          </div>
          <div style={{ ...line(2), whiteSpace: "nowrap", color: C.green.face, textShadow: chunk(C.green.rim) }}>
            {brand.headline[2]}
            <span style={{ position: "relative", top: "-0.32em", marginLeft: 14, display: "inline-block", verticalAlign: "baseline", textShadow: "none" }}>
              <span style={{ display: "inline-block", ...eloBadge }}><Badge glyph="!!" tone={C.brilliant} size={BADGE} /></span>
            </span>
          </div>
        </div>

        <div style={{ position: "absolute", top: 900, left: width / 2 - R / 2, width: R, height: R, transform: `translateY(${(1 - rep) * 140 - hop}px) scale(${0.7 + 0.3 * rep})`, opacity: Math.min(1, rep * 2), transformOrigin: "50% 90%" }}>
          <Img src={staticFile(brand.mascot)} style={{ width: R, height: R, display: "block" }} />
        </div>

        <div style={{ position: "absolute", top: 1340, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: Math.min(1, btn * 2), transform: `translateY(${(1 - btn) * 50}px) scale(${0.75 + 0.25 * btn})` }}>
          <div style={{ background: C.green.face, color: C.green.ink, border: `5px solid ${C.green.rim}`, borderRadius: 40, padding: "26px 66px 30px", fontWeight: 800, fontSize: 78, letterSpacing: "-0.02em", lineHeight: 1, transform: `translateY(${pressed}px)`, boxShadow: `inset 0 5px 0 rgba(255,255,255,${0.42 - 0.12 * down}), 0 ${D - pressed}px 0 ${C.green.rim}` }}>{brand.url}</div>
        </div>
        <div style={{ position: "absolute", top: 1528, left: 0, right: 0, textAlign: "center", fontWeight: 800, fontSize: 46, color: C.sub, opacity: ramp(t, site + 0.25, site + 0.6), transform: `translateY(${(1 - ramp(t, site + 0.25, site + 0.65)) * 20}px)` }}>{brand.sub}</div>
      </AbsoluteFill>

      {p < 1 && (
        <div style={{ position: "absolute", left: -120, width: width + 240, top: edge - 46, height: 92, transform: `rotate(${-TILT}deg)`, background: ribbon.face, borderBottom: `12px solid ${ribbon.rim}`, boxShadow: "0 18px 36px rgba(0,0,0,0.45)" }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 14, borderTop: "4px dashed rgba(255,255,255,0.55)" }} />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 14, borderTop: "4px dashed rgba(255,255,255,0.4)" }} />
        </div>
      )}
    </AbsoluteFill>
  );
};
