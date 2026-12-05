export type MoveClass =
  | 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book'
  | 'inaccuracy' | 'mistake' | 'miss' | 'blunder';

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
  best: string;
  bestLine: string[];
  replySan: string | null;
  text: string;
  /** Same explanation worded for the opponent's point of view. */
  textOpp?: string;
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

export interface GameReview {
  /** Which colour the viewing account played (null = unknown/spectator). */
  playerColor?: 'w' | 'b' | null;
  opening: { eco: string; name: string } | null;
  headers: Record<string, string>;
  engine: string;
  depth: number;
  graph: number[];
  summary: { w: SideSummary; b: SideSummary };
  moves: ReviewMove[];
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const CLASS_META: Record<MoveClass, { label: string; color: string; glyph: string }> = {
  brilliant: { label: 'Brilliant', color: '#26c2a3', glyph: '!!' },
  great: { label: 'Great', color: '#5c8bb0', glyph: '!' },
  best: { label: 'Best', color: '#8fb339', glyph: '★' },
  excellent: { label: 'Excellent', color: '#8fb339', glyph: '👍' },
  good: { label: 'Good', color: '#97af8b', glyph: '✓' },
  book: { label: 'Book', color: '#a88865', glyph: '📖' },
  inaccuracy: { label: 'Inaccuracy', color: '#f0c15c', glyph: '?!' },
  mistake: { label: 'Mistake', color: '#e58f2a', glyph: '?' },
  miss: { label: 'Miss', color: '#ee6b55', glyph: '✕' },
  blunder: { label: 'Blunder', color: '#ca3431', glyph: '??' },
};

export const CLASS_ORDER: MoveClass[] = [
  'brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder',
];
