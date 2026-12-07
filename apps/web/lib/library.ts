'use client';
// Puzzle and opening libraries, loaded once on demand from /public/data.
import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';

export type RawPuzzle = [fen: string, moves: string, rating: number, themes: number[]];
export interface PuzzleDb { themes: string[]; puzzles: RawPuzzle[] }
export type Opening = [eco: string, name: string, moves: string];

const cache = new Map<string, Promise<any>>();
const loaded = new Map<string, any>(); // so a revisit renders at once
function useData<T>(file: string): T | null {
  const [data, setData] = useState<T | null>(() => loaded.get(file) ?? null);
  useEffect(() => {
    if (!cache.has(file)) cache.set(file, fetch(`/data/${file}`).then(r => r.json()));
    cache.get(file)!.then(d => { loaded.set(file, d); setData(d); }).catch(() => cache.delete(file));
  }, [file]);
  return data;
}
export const usePuzzleDb = () => useData<PuzzleDb>('puzzles.json');
export const useOpenings = () => useData<Opening[]>('openings.json');

export const BANDS = [
  { id: 'beginner', label: 'Beginner', min: 0, max: 999 },
  { id: 'casual', label: 'Casual', min: 1000, max: 1399 },
  { id: 'club', label: 'Club', min: 1400, max: 1799 },
  { id: 'expert', label: 'Expert', min: 1800, max: 2199 },
  { id: 'master', label: 'Master', min: 2200, max: 2499 },
  { id: 'grandmaster', label: 'Grandmaster', min: 2500, max: 9999 },
];
export const bandOf = (rating: number) => BANDS.find(b => rating <= b.max)!.id;

export const THEME_INFO: Record<string, [string, string]> = {
  mateIn1: ['Mate in 1', 'One move ends the game. Look at every check.'],
  mateIn2: ['Mate in 2', 'Find the forcing first move, then deliver mate.'],
  mateIn3: ['Mate in 3', 'Checks and threats that leave no escape.'],
  mateIn4: ['Mate in 4', 'Long forced mates. Calculate to the end.'],
  mateIn5: ['Mate in 5', 'The longest forced mates in the library.'],
  arabianMate: ['Arabian mate', 'Rook and knight trap the king in the corner.'],
  anastasiaMate: ['Anastasia’s mate', 'A knight and rook catch the king against the edge.'],
  bodenMate: ['Boden’s mate', 'Two bishops cross their diagonals.'],
  dovetailMate: ['Dovetail mate', 'The queen mates a king blocked by its own men.'],
  hookMate: ['Hook mate', 'Rook, knight and pawn hook the king.'],
  doubleBishopMate: ['Two-bishop mate', 'Neighbouring diagonals close the net.'],
  enPassant: ['En passant', 'The capture everyone forgets.'],
  underPromotion: ['Underpromotion', 'Sometimes a queen is the wrong piece.'],
  backRankMate: ['Back-rank mate', 'A king trapped behind its own pawns falls to a rook or queen.'],
  smotheredMate: ['Smothered mate', 'A knight mates a king boxed in by its own pieces.'],
  fork: ['Fork', 'One piece attacks two targets at once. Knights are masters of it.'],
  pin: ['Pin', 'A piece cannot move without exposing something more valuable.'],
  skewer: ['Skewer', 'Attack a valuable piece; when it moves, take what stood behind it.'],
  discoveredAttack: ['Discovered attack', 'Move one piece to open another piece’s line.'],
  doubleCheck: ['Double check', 'Two checks at once. The king must move.'],
  hangingPiece: ['Hanging piece', 'Something is undefended. Take it.'],
  trappedPiece: ['Trapped piece', 'A piece with no safe square can be won.'],
  sacrifice: ['Sacrifice', 'Give up material to get something bigger.'],
  deflection: ['Deflection', 'Drag a defender away from its job.'],
  attraction: ['Attraction', 'Lure a piece, often the king, onto a bad square.'],
  capturingDefender: ['Remove the defender', 'Take the piece that holds everything together.'],
  intermezzo: ['In-between move', 'Insert a stronger threat before the expected recapture.'],
  interference: ['Interference', 'Block the line between two enemy pieces.'],
  clearance: ['Clearance', 'Vacate a square or line for another piece.'],
  xRayAttack: ['X-ray', 'A piece attacks or defends through another piece.'],
  quietMove: ['Quiet move', 'No check, no capture, just an unstoppable threat.'],
  defensiveMove: ['Defence', 'Only one move holds. Find it.'],
  zugzwang: ['Zugzwang', 'Every move your opponent has makes things worse.'],
  exposedKing: ['Exposed king', 'Hunt a king with no cover.'],
  kingsideAttack: ['Kingside attack', 'Break through to a castled king.'],
  promotion: ['Promotion', 'Get a pawn home.'],
  pawnEndgame: ['Pawn endgames', 'Opposition, the square rule and outside passers.'],
  rookEndgame: ['Rook endgames', 'Active rooks, cutting off the king, rooks behind passed pawns.'],
  bishopEndgame: ['Bishop endgames', 'Colour complexes and long diagonals.'],
  knightEndgame: ['Knight endgames', 'Knights are slow. Use king activity and forks.'],
  queenEndgame: ['Queen endgames', 'Checks, perpetuals and passed pawns.'],
  queenRookEndgame: ['Queen and rook endgames', 'Heavy pieces, where king safety decides.'],
};
export const isEndgame = (t: string) => t.endsWith('Endgame');

export const dayNumber = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
export const uci = (lan: string) => ({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] });
/** Lichess puzzles start one move early: the first move is the opponent's. */
export function puzzleStart(p: RawPuzzle) {
  const g = new Chess(p[0]);
  const m = g.move(uci(p[1].split(' ')[0]));
  return { fen: g.fen(), lastMove: { from: m.from, to: m.to }, solver: g.turn() };
}

const indexes = new WeakMap<PuzzleDb, RawPuzzle[][]>();
/** The puzzles of each theme, in the order of db.themes. Built once, in one pass. */
export function byTheme(db: PuzzleDb): RawPuzzle[][] {
  let index = indexes.get(db);
  if (!index) {
    const lists: RawPuzzle[][] = db.themes.map(() => []);
    db.puzzles.forEach(p => p[3].forEach(t => lists[t].push(p)));
    indexes.set(db, (index = lists));
  }
  return index;
}
