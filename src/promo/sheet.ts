// A paper scoresheet, the kind every tournament hands out: printed header and grid, the moves in the player's own hand
// (blue pen), and red-pen marks on an old one. Drawn on a canvas that becomes the paper's texture; the director uses
// the same layout to know where the pen is.
import type { Sheet } from "./types";

/** the paper in metres, and its texture in pixels (the same shape) */
export const SHEET = { w: 0.15, h: 0.21, W: 1024, H: 1434 };
const ROWS = 25, ROW_H = 42, TOP = 282, LEFT = 30, GROUP = 492, NUM = 64, COL = 202;
/** a handwritten character is about this wide (Caveat at 38 px) */
export const CHAR_W = 17;
export const INK = "#1f2f86", RED = "#d3262d";

/** where a ply's move is written: the left end of its baseline, in texture pixels */
export function anchor(ply: number) {
  const n = Math.floor(ply / 2), row = n % ROWS, group = Math.floor(n / ROWS) % 2, white = ply % 2 === 0;
  return { x: LEFT + group * GROUP + NUM + (white ? 0 : COL) + 16, y: TOP + row * ROW_H + 33 };
}
/** a texture pixel on the paper, in metres from its centre (x right, y up the page) */
export const toLocal = (x: number, y: number): [number, number] => [(x / SHEET.W - 0.5) * SHEET.w, (0.5 - y / SHEET.H) * SHEET.h];

/** the pen's tip while it writes `text` (0..1 through it): it runs along the baseline, up and down through the letters */
export function penTip(ply: number, text: string, p: number, width = text.length * CHAR_W): [number, number] {
  const a = anchor(ply), x = a.x + width * Math.min(1, p), wob = p < 1 ? Math.sin(p * text.length * Math.PI * 3.1) * 9 - 10 : -6;
  return [x, a.y + wob];
}

const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** draw a sheet: the moves in `written` (plies from the start), and the one being written (`writing.p` of the way through) */
export function drawSheet(g: CanvasRenderingContext2D, s: Sheet, hand: string, print: string, written: number, writing?: { ply: number; text: string; p: number }) {
  const { W, H } = SHEET;
  g.save();
  g.fillStyle = "#f4f1e8"; g.fillRect(0, 0, W, H);
  // paper: a little tooth, and a slightly warmer edge
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(120,100,60,${0.025 + hash(i) * 0.03})`; g.fillRect(hash(i * 3.1) * W, hash(i * 7.3) * H, 2, 2); }
  const edge = g.createLinearGradient(0, 0, W, 0); edge.addColorStop(0, "rgba(160,130,80,.10)"); edge.addColorStop(0.08, "rgba(160,130,80,0)"); edge.addColorStop(0.92, "rgba(160,130,80,0)"); edge.addColorStop(1, "rgba(160,130,80,.10)");
  g.fillStyle = edge; g.fillRect(0, 0, W, H);

  // the printed form
  g.fillStyle = "#2b3440"; g.textBaseline = "alphabetic";
  g.font = `800 40px ${print}`; g.textAlign = "center"; g.fillText("OFFICIAL SCORESHEET", W / 2, 66);
  g.font = `700 25px ${print}`; g.textAlign = "left";
  g.fillText(s.header.toUpperCase(), LEFT, 116);
  g.strokeStyle = "#7d8794"; g.lineWidth = 2;
  for (const [label, x, w] of [["WHITE", LEFT, 440], ["BLACK", LEFT + GROUP, 440]] as const) {
    g.fillStyle = "#2b3440"; g.font = `700 24px ${print}`; g.fillText(label, x, 176);
    g.beginPath(); g.moveTo(x + 96, 180); g.lineTo(x + w, 180); g.stroke();
  }
  // the grid
  for (let grp = 0; grp < 2; grp++) {
    const x0 = LEFT + grp * GROUP, w = NUM + 2 * COL;
    g.fillStyle = "#e3e7ec"; g.fillRect(x0, TOP - 44, w, 44);
    g.fillStyle = "#eef0f3"; g.fillRect(x0, TOP, NUM, ROWS * ROW_H);
    g.fillStyle = "#2b3440"; g.font = `800 22px ${print}`; g.textAlign = "center";
    g.fillText("#", x0 + NUM / 2, TOP - 14); g.fillText("WHITE", x0 + NUM + COL / 2, TOP - 14); g.fillText("BLACK", x0 + NUM + COL * 1.5, TOP - 14);
    g.font = `700 22px ${print}`;
    for (let r = 0; r < ROWS; r++) g.fillText(String(grp * ROWS + r + 1), x0 + NUM / 2, TOP + r * ROW_H + 30);
    g.strokeStyle = "#9aa5b1"; g.lineWidth = 1.6;
    for (let r = 0; r <= ROWS; r++) { g.beginPath(); g.moveTo(x0, TOP + r * ROW_H); g.lineTo(x0 + w, TOP + r * ROW_H); g.stroke(); }
    for (const cx of [0, NUM, NUM + COL, w]) { g.beginPath(); g.moveTo(x0 + cx, TOP - 44); g.lineTo(x0 + cx, TOP + ROWS * ROW_H); g.stroke(); }
  }
  g.textAlign = "left"; g.fillStyle = "#2b3440"; g.font = `700 24px ${print}`;
  g.fillText("RESULT", LEFT, H - 44); g.fillText("SIGNATURES", LEFT + GROUP, H - 44);
  g.strokeStyle = "#7d8794"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(LEFT + 112, H - 40); g.lineTo(LEFT + 300, H - 40); g.moveTo(LEFT + GROUP + 170, H - 40); g.lineTo(LEFT + GROUP + 440, H - 40); g.stroke();

  // the moves, in the player's hand: each one a little different (size, tilt, height)
  const scrawl = (text: string, ply: number, color: string, clip = 1) => {
    const a = anchor(ply);
    g.save();
    if (clip < 1) { g.beginPath(); g.rect(a.x - 6, a.y - 44, 6 + text.length * CHAR_W * clip, 60); g.clip(); }
    g.translate(a.x, a.y + (hash(ply * 5.7) - 0.5) * 5); g.rotate((hash(ply * 2.3) - 0.5) * 0.06);
    g.fillStyle = color; g.font = `600 ${36 + Math.round(hash(ply) * 5)}px ${hand}`; g.fillText(text, 0, 0);
    g.restore();
  };
  for (let i = 0; i < Math.min(written, s.moves.length); i++) scrawl(s.moves[i], i, INK);
  if (writing) scrawl(writing.text, writing.ply, INK, writing.p);

  // red pen: a ring round the move, the note beside it, the result circled
  if (s.mark) {
    const a = anchor(s.mark.ply), text = s.moves[s.mark.ply] ?? "", w = text.length * CHAR_W;
    g.save(); g.strokeStyle = RED; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.ellipse(a.x + w / 2 + 4, a.y - 12, w / 2 + 26, 27, -0.05, 0.25, Math.PI * 2 + 0.55); g.stroke();
    g.fillStyle = RED; g.font = `700 44px ${hand}`; g.fillText(s.mark.note, a.x + w + 30, a.y + 2);
    g.restore();
  }
  if (s.result) {
    g.save(); g.fillStyle = s.mark ? RED : INK; g.font = `700 46px ${hand}`; g.fillText(s.result, LEFT + 150, H - 46);
    if (s.mark) { g.strokeStyle = RED; g.lineWidth = 4; g.beginPath(); g.ellipse(LEFT + 185, H - 60, 62, 30, 0.08, 0, Math.PI * 2); g.stroke(); }
    g.restore();
  }
  g.restore();
}
