import type { Color, Hot, Sq, Word } from "../types";

export type Side = Color;
export type PoseName = "idle" | "cane" | "cross" | "point" | "cast" | "summon" | "laugh" | "shock" | "defeat";
export type ShotType = "face" | "hero" | "over" | "board" | "clash" | "piece" | "reveal" | "drop" | "top" | "pin" | "versus" | "card";

export type Dims = { head: number[]; neck: number[]; chest: number[]; pelvis: number[]; shoulderL: number[]; shoulderR: number[]; handL: number[]; footL: number[] };
export type Fighter = { id: string; model: string; name: string; title: string; color: string; side: Side; props: string[]; dims: Dims };
export type Ply = {
  san: string; color: Color; type: string; piece: string; from: string; to: string; captured: string | null;
  check: boolean; mate: boolean; king?: string; checkers?: string[];
  ply: number; beat: number; t0: number; t1: number; badge?: "??" | "!!" | "!" | "?" | "?!";
};
export type Line = { i: number; by: string; t0: number; t1: number; audio: string; words: Word[]; hot: Record<string, Hot>; card?: boolean };
export type Shot = { type: ShotType; beat: number; t: number; who?: string; side?: number; close?: boolean; low?: boolean; focus?: string[]; from?: Side; square?: string };
export type PoseKey = { who: string; pose: PoseName; t: number };
export type Fx = { type: string; beat: number; t: number; who?: string; title?: string; name?: string; text?: string; square?: string; squares?: string[];
  from?: string | number; to?: string | number; label?: string; tag?: string; big?: boolean };

export type BattleTimeline = {
  id: string; title: string; duration: number; format: "battle";
  fighters: Fighter[];
  pieces: { id: string; type: string; color: Color; home: Sq }[];
  plies: Ply[]; beats: Line[]; shots: Shot[]; poses: PoseKey[]; fx: Fx[];
  /** the domain: when the world turns into the giant board, and when it turns back */
  domain?: [number, number];
};
