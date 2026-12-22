export type Color = "w" | "b";
export type Tone = "white" | "black" | "danger" | "last";
export type Mood = "idle" | "good" | "great" | "blunder" | "thinking" | "inaccuracy";
export type Hot = "good" | "bad" | "gold";
export type Sq = [number, number];

export type Move = {
  san: string; color: Color; type: string; piece: string; from: string; to: string; captured: string | null;
  check: boolean; mate: boolean; king?: string; checkers?: string[]; rook?: { piece: string; from: string; to: string };
  ply: number; beat: number; t0: number; t1: number; lead: number; badge?: "??" | "!!" | "!" | "?";
  /** the camera punches in as it lands (a "!!" or "??" move does anyway; false turns that off) */
  punch?: boolean;
};
/** a gag: an emoji and its sound (src/Gag.tsx), on the piece standing on a square */
export type GagCue = { icon: string; on: string; t: number; beat: number };
export type Arrow = { from: string; to: string; tone: Tone; t0: number; t1: number; beat: number };
export type Word = { text: string; key: string; t0: number; t1: number };
/** `ask`: the comment sticker pops as this line starts */
export type Beat = { i: number; t0: number; t1: number; audio: string; words: Word[]; mood: Mood; hot: Record<string, Hot>; stamp?: string; stampTone?: "good" | "bad"; ask?: boolean };
/** the comment sticker at the end (src/Ask.tsx, scripts/comment.mjs): from `t` to the last frame it asks for `word`, and the
 *  owner's auto-DM sends `gift` (the moves, or the free scan). `style` picks its wording, `place` low or high on screen. */
export type Ask = { t: number; word: string; gift: string; send: "line" | "scan"; style: "a" | "b" | "c"; place: "low" | "high" };
export type Shot = { beat: number; t: number; involved: string[]; focus?: string; az?: number; el?: number; d?: number; ease?: number; push?: number; wide?: boolean; y?: number };
/** how the video is told: "coach" (Coach Rep explains it in his speech bubble) or "duel" (you against him: word tiles, a wide shot of the desk to open and close) */
export type Format = "coach" | "duel";
export type Timeline = {
  id: string; title: string; duration: number;
  pieces: { id: string; type: string; color: Color; home: Sq }[];
  startState: Record<string, Sq>;
  beats: Beat[]; moves: Move[]; arrows: Arrow[];
  marks: { squares: string[]; t0: number; t1: number; beat: number }[];
  rewinds: { t0: number; t1: number; undo: { piece: string; to: string; hop: boolean; captured: string | null }[] }[];
  shots: Shot[];
  greys: { t0: number; t1: number }[];
  toppleAt?: number;
  /** whose side of the board the camera is on (White's unless the script says "b") */
  side?: Color;
  /** the format ("coach" when it's left out) */
  format?: Format;
  /** a duel's opponent: public/opponents/<name>.glb (he sits across the desk; the wide shots face him) */
  opponent?: string;
  /** "your turn" pauses: a timer counts down while the viewer looks for the move */
  countdowns?: { t0: number; t1: number }[];
  gags?: GagCue[];
  /** the comment sticker at the end (every video has one) */
  ask?: Ask;
};
