// The comment sticker that ends every reel (but the hall promos): "Comment LIVER", and what the owner's auto-DM sends.
// It pops as its line starts and stays to the last frame, so the video loops straight back into the hook; no card, no
// sales line. The words come from the script's "comment" (scripts/comment.mjs), in one of three wordings so neighbouring
// videos don't end the same way; the 💬 and 👇 are Noto Emoji like the gags (public/emoji, SIL Open Font License).
import React, { useLayoutEffect, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, Easing, Img, interpolate, staticFile } from "remotion";
import brand from "../brand.json";
import { ASK_BOX } from "./askBox";
import type { Ask as AskCue } from "./types";

export { askTop } from "./askBox";

const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const C = brand.colors;
const emoji = (cp: string, size: number, style: React.CSSProperties = {}) => (
  <Img src={staticFile(`emoji/emoji_u${cp}.svg`)} style={{ width: size, height: size, flex: "none", display: "block", ...style }} />
);

export const Ask: React.FC<{ ask: AskCue; t: number; font: string; top: number }> = ({ ask, t, font, top }) => {
  const u = t - ask.t;
  // A long keyword with a long gift is wider than the box: the card is measured once its font has loaded (the frame
  // waits for it) and shrinks to fit. It's laid out, unseen, from the first frame so it can be measured.
  const card = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const [handle] = useState(() => delayRender("fitting the comment sticker"));
  useLayoutEffect(() => {
    let alive = true;
    Promise.all([60, 42].map((px) => document.fonts.load(`900 ${px}px ${font}`))).then(() => {
      const el = card.current;
      if (alive && el) setFit(Math.min(1, ASK_BOX.width / el.offsetWidth, ASK_BOX.height / el.offsetHeight));
      continueRender(handle);
    }).catch((e) => cancelRender(e));
    return () => { alive = false; };
  }, [font, handle, ask.word, ask.gift, ask.style]);
  const pop = interpolate(u, [0, 0.12, 0.22, 0.32], [0.4, 1.08, 0.97, 1], { ...CL, easing: Easing.out(Easing.quad) });
  const tilt = interpolate(u, [0, 0.3], [-8, -2.5], { ...CL, easing: Easing.out(Easing.quad) });
  // the keyword gives a little pulse now and then, and the 👇 keeps pointing down at the comments
  const beat = u < 0.45 ? 0 : (u - 0.45) % 1.4, pulse = 1 + 0.07 * Math.exp(-beat * 8) * Math.sin(Math.min(beat * 14, Math.PI));
  const point = 10 * Math.abs(Math.sin(Math.PI * u * 1.6)), wiggle = 7 * Math.sin(Math.PI * 2 * 0.9 * u) * Math.exp(-u * 1.2);
  const W = ask.word.length, line = 60, sub = 42;
  // the keyword is as big as its row lets it be (wide capitals: about 0.68 of the type size each)
  const room = { a: 470, b: 400, c: 380 }[ask.style], kw = Math.round(Math.min(72, room / (W * 0.68)));
  const word = (
    <span style={{ display: "inline-block", color: C.goodInk, fontSize: kw, lineHeight: 1, letterSpacing: "0.01em", padding: "8px 22px 14px", borderRadius: 24, transform: `scale(${pulse})`,
      background: C.good, border: `5px solid ${C.goodRim}`, boxShadow: `inset 0 6px 0 rgba(255,255,255,0.32), 0 9px 0 ${C.goodRim}` }}>{ask.word}</span>
  );
  const bubble = emoji("1f4ac", 74, { transform: `rotate(${wiggle}deg)` });
  const down = emoji("1f447", 60, { transform: `translateY(${point}px)` });
  const row = (children: React.ReactNode, size: number, color: string) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16, fontSize: size, color, lineHeight: 1.1, whiteSpace: "nowrap" }}>{children}</div>
  );
  const rows = {
    a: [row(<>{bubble}<span>Comment</span>{word}</>, line, C.depth), row(<><span>I’ll send you {ask.gift}</span>{down}</>, sub, "#3d4652")],
    b: [row(<span>Want {ask.gift}?</span>, 50, C.depth), row(<>{bubble}<span>Comment</span>{word}{down}</>, line, C.depth)],
    c: [row(<>{bubble}<span>Type</span>{word}<span>below</span></>, line, C.depth), row(<><span>and get {ask.gift}</span>{down}</>, sub, "#3d4652")],
  }[ask.style];
  return (
    <div style={{ position: "absolute", top, left: ASK_BOX.left, width: ASK_BOX.width, height: ASK_BOX.height, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: font, fontWeight: 900, visibility: u < 0 ? "hidden" : "visible" }}>
      <div ref={card} style={{ flex: "none", display: "flex", flexDirection: "column", gap: 12, padding: "22px 34px 26px", borderRadius: 46, opacity: interpolate(u, [0, 0.06], [0, 1], CL),
        transform: `rotate(${tilt}deg) scale(${pop * fit})`, background: "#ffffff", border: `5px solid ${C.frame}`, boxShadow: `inset 0 8px 0 rgba(255,255,255,0.6), 0 16px 0 #aeb8c4, 0 26px 40px rgba(0,0,0,0.45)` }}>
        {rows[0]}{rows[1]}
      </div>
    </div>
  );
};
