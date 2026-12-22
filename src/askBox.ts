// Where the comment sticker (src/Ask.tsx) sits on the 1080x1920 frame. No React here: scripts/gag-check.mjs uses it
// too, to pick the spot where the sticker covers nothing that matters (the mated king, the escape squares, a face).
// x from 60 to 950 keeps it clear of TikTok's buttons down the right. Each format has two free bands, "low" (tried
// first) and "high": the coach over the near side of the board, or under the bubble; a duel the same, or under the
// word tiles; a battle over the fighter's chest above the captions, or in the sky under the header.
export const ASK_BOX = { left: 60, width: 890, height: 236, top: { low: 1276, high: 466, duelHigh: 420, battle: 868, battleHigh: 330 } };
export type AskPlace = "low" | "high";
export const askTop = (format: string | undefined, place: AskPlace) =>
  format === "battle" ? (place === "high" ? ASK_BOX.top.battleHigh : ASK_BOX.top.battle)
    : place === "high" ? (format === "duel" ? ASK_BOX.top.duelHigh : ASK_BOX.top.high) : ASK_BOX.top.low;
