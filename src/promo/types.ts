// A promo's timeline (scripts/promo-build.mjs writes it): a story told at a tournament table.
import type { Color, Hot, Sq, Word } from "../types";

export type Side = Color;
/** seated at the table (src/promo/direct.ts, POSES) */
export type PoseName = "sit" | "write" | "think" | "review" | "phone" | "slump";
export type ShotType = "face" | "piece" | "hand" | "clock" | "sheet" | "review" | "flashback" | "medium" | "table" | "phone";

export type Dims = { head: number[]; neck: number[]; chest: number[]; pelvis: number[]; shoulderL: number[]; shoulderR: number[]; handL: number[]; footL: number[] };
/** a player (the scripts call them "fighters") */
export type Fighter = { id: string; model: string; name: string; title: string; color: string; side: Side; dims: Dims };
export type Ply = {
  san: string; color: Color; type: string; piece: string; from: string; to: string; captured: string | null;
  check: boolean; mate: boolean; king?: string; checkers?: string[];
  ply: number; beat: number; t0: number; t1: number; badge?: "??" | "!!" | "!" | "?" | "?!";
  /** a move in the flashback (another game, on its own pieces) */
  flash?: boolean;
};
export type Line = { i: number; by: string; t0: number; t1: number; audio: string; words: Word[]; hot: Record<string, Hot> };
export type Shot = { type: ShotType; beat: number; t: number; who?: string; side?: number; close?: boolean; low?: boolean; focus?: string[]; from?: Side; square?: string };
export type PoseKey = { who: string; pose: PoseName; t: number };
/** "resign": `who` tips their king over (towards `square`, if it names one); "tap": the phone's app is opened */
export type Fx = { type: "resign" | "tap"; beat: number; t: number; who?: string; square?: string };

/** a scoresheet: the printed form, the moves already on it (in the player's hand), what gets written during the reel */
export type Sheet = {
  who: string; header: string; white: string; black: string;
  /** moves already written, in game order ("d4", "d5", …) */
  moves: string[];
  /** red pen: the move (its index in `moves`) circled, a note beside it, and the result written at the bottom */
  mark?: { ply: number; note: string };
  result?: string;
};
export type Props = {
  /** the game's scoresheet, on the table at the player's right: the moves played in the reel are written onto it */
  sheet?: Sheet;
  /** an old game's sheet, marked up in red, lying at the player's left: the `review` pose picks it up */
  oldSheet?: Sheet;
  /** the chess clock beside the board: each side's time (seconds) at the first frame; White's runs first */
  clock?: { w: number; b: number; running: Color };
  /** the phone in the player's pocket: the `phone` pose takes it out; `tap` opens the app */
  phone?: { who: string; tap?: number };
};
/** a video spliced in at the end, played on the phone's screen as the camera pushes into it, then full screen */
export type Clip = {
  src: string;
  /** when it shows on the phone's screen, and when the screen fills the frame */
  t0: number; fill: number;
  /** the pieces of the source video, in order: from `t` (reel seconds) it plays from `from` (source seconds) */
  parts: { t: number; from: number }[];
};

export type PromoTimeline = {
  id: string; title: string; duration: number;
  fighters: Fighter[];
  pieces: { id: string; type: string; color: Color; home: Sq; flash?: boolean }[];
  plies: Ply[]; beats: Line[]; shots: Shot[]; poses: PoseKey[]; fx: Fx[];
  props?: Props;
  /** when the board shows the flashback's pieces instead of the game's */
  flashback?: [number, number];
  clip?: Clip;
};
