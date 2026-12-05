export type MoveClass =
  | 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book'
  | 'inaccuracy' | 'mistake' | 'miss' | 'blunder';

/** One engine line. `val` is centipawns or mate distance, always from WHITE's point of view. */
export interface EngineLine {
  kind: 'cp' | 'mate';
  val: number;
  depth?: number;
  nodes?: number;
  pv: string[]; // UCI moves
}

export interface PositionAnalysis {
  ply: number;
  fen: string;
  turn: 'w' | 'b';
  lines: EngineLine[]; // empty when the game is over / not analysed
  nodes?: number;
  ms?: number;
  depth?: number;
}

export interface PlayedMove {
  san: string;
  from: string;
  to: string;
  uci: string;
  color: 'w' | 'b';
}

export interface AnalysisData {
  headers?: Record<string, string>;
  version?: string;
  depth?: number;
  multipv?: number;
  totalMs?: number;
  moves: PlayedMove[];
  positions: PositionAnalysis[];
}

export interface ReviewArrow { from: string; to: string; kind: 'best' | 'played' | 'alt'; }

export interface ReviewMove {
  ply: number;
  san: string;
  uci: string;
  color: 'w' | 'b';
  cls: MoveClass;
  loss: number;
  wpBefore: number;
  wpAfter: number;
  evalBefore: string;
  evalAfter: string;
  best: string | null;
  bestLine: string[];
  replySan: string | null;
  /** Explanation written to the player who made the move ("you"). */
  text: string;
  /** Same explanation written for the opponent's point of view ("they"). */
  textOpp: string;
  motif: string | null;
  arrows: ReviewArrow[];
  fen: string;
  fenBefore: string;
}

export interface SideSummary {
  accuracy: number;
  counts: Record<MoveClass, number>;
  rating: number;
}

export interface GameReviewResult {
  opening: { eco: string; name: string } | null;
  headers?: Record<string, string>;
  engine?: string;
  depth?: number;
  multipv?: number;
  totalMs?: number;
  positions: number;
  graph: number[];
  summary: { w: SideSummary; b: SideSummary };
  moves: ReviewMove[];
}

export const CLASS_KEYS: MoveClass[] = [
  'brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder',
];
