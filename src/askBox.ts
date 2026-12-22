// Where the comment sticker (src/Ask.tsx) sits on the 1080x1920 frame. No React here: scripts/gag-check.mjs uses it
// too, to pick the spot where the sticker covers nothing that matters (the mated king, the escape squares, a face).
// x from 60 to 950 keeps it clear of TikTok's buttons down the right. There are two free bands, "low" (tried first,
// over the near side of the board) and "high" (under Coach Rep's bubble).
export const ASK_BOX = { left: 60, width: 890, height: 236, top: { low: 1276, high: 466 } };
export type AskPlace = "low" | "high";
export const askTop = (place: AskPlace) => ASK_BOX.top[place];
