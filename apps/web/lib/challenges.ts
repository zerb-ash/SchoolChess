import type { PuzzleDb, RawPuzzle } from './library';
import { unplayed } from './seen';

export interface Challenge {
  id: string; group: string; name: string; desc: string; lives: number; seconds?: number; count: number;
  /** score that earns the accomplishment */
  target: number; min?: number; max?: number; themes?: string[];
}

export const CHALLENGE_GROUPS = ['Speed', 'Mates', 'Tactics', 'Endgames', 'Rating'];
export const CHALLENGES: Challenge[] = [
  { id: 'rush', group: 'Speed', name: 'Puzzle Rush', desc: 'Three minutes, three lives, getting harder.', lives: 3, count: 60, target: 15, seconds: 180 },
  { id: 'blitz-rush', group: 'Speed', name: 'One Minute Rush', desc: 'Sixty seconds. Move fast.', lives: 3, count: 40, target: 8, seconds: 60 },
  { id: 'marathon-rush', group: 'Speed', name: 'Ten Minute Rush', desc: 'A long climb with three lives.', lives: 3, count: 150, target: 35, seconds: 600 },
  { id: 'survival', group: 'Speed', name: 'Survival', desc: 'No clock, one life. How high can you climb?', lives: 1, count: 100, target: 15 },
  { id: 'iron', group: 'Speed', name: 'Iron Hundred', desc: '100 puzzles, five lives.', lives: 5, count: 100, target: 60 },
  { id: 'mate-sprint', group: 'Mates', name: 'Mate in 1 Sprint', desc: '60 seconds of mate in 1.', lives: 3, count: 60, target: 15, seconds: 60, themes: ['mateIn1'] },
  { id: 'mate-two', group: 'Mates', name: 'Mate in 2 Sprint', desc: 'Three minutes of mate in 2.', lives: 3, count: 50, target: 10, seconds: 180, themes: ['mateIn2'] },
  { id: 'mate-three', group: 'Mates', name: 'Mate in 3 Ladder', desc: '15 mates in 3, three lives.', lives: 3, count: 15, target: 10, themes: ['mateIn3'] },
  { id: 'mating-net', group: 'Mates', name: 'Long Mates', desc: '15 forced mates in 4 or 5, three lives.', lives: 3, count: 15, target: 8, themes: ['mateIn4', 'mateIn5'] },
  { id: 'back-rank', group: 'Mates', name: 'Back Rank', desc: '20 back-rank mates, two lives.', lives: 2, count: 20, target: 12, themes: ['backRankMate'] },
  { id: 'smother', group: 'Mates', name: 'Smothered', desc: '15 smothered mates, two lives.', lives: 2, count: 15, target: 10, themes: ['smotheredMate'] },
  { id: 'named-mates', group: 'Mates', name: 'Pattern Book', desc: 'Arabian, Anastasia, Boden and more.', lives: 3, count: 20, target: 12, themes: ['arabianMate', 'anastasiaMate', 'bodenMate', 'dovetailMate', 'hookMate', 'doubleBishopMate'] },
  { id: 'fork-frenzy', group: 'Tactics', name: 'Fork Frenzy', desc: 'Two minutes of forks.', lives: 3, count: 50, target: 12, seconds: 120, themes: ['fork'] },
  { id: 'pin-down', group: 'Tactics', name: 'Pins', desc: 'Two minutes of pins.', lives: 3, count: 50, target: 10, seconds: 120, themes: ['pin'] },
  { id: 'skewer-run', group: 'Tactics', name: 'Skewers', desc: 'Two minutes of skewers.', lives: 3, count: 50, target: 10, seconds: 120, themes: ['skewer'] },
  { id: 'discovery', group: 'Tactics', name: 'Discoveries', desc: '20 discovered and double checks.', lives: 3, count: 20, target: 12, themes: ['discoveredAttack', 'doubleCheck'] },
  { id: 'loose-pieces', group: 'Tactics', name: 'Loose Pieces', desc: '90 seconds of free material.', lives: 3, count: 60, target: 15, seconds: 90, themes: ['hangingPiece', 'trappedPiece'] },
  { id: 'sacrifices', group: 'Tactics', name: 'Material Down', desc: '20 sacrifices, three lives.', lives: 3, count: 20, target: 12, themes: ['sacrifice'] },
  { id: 'defenders', group: 'Tactics', name: 'Cut the Defence', desc: 'Deflect, lure and remove defenders.', lives: 3, count: 20, target: 12, themes: ['deflection', 'attraction', 'capturingDefender', 'interference'] },
  { id: 'quiet', group: 'Tactics', name: 'No Checks Allowed', desc: '15 quiet moves, two lives.', lives: 2, count: 15, target: 8, themes: ['quietMove'] },
  { id: 'defend', group: 'Tactics', name: 'Hold the Line', desc: '15 defensive finds, two lives.', lives: 2, count: 15, target: 8, themes: ['defensiveMove'] },
  { id: 'hunt', group: 'Tactics', name: 'King Hunt', desc: '20 attacks on an open king.', lives: 3, count: 20, target: 12, themes: ['exposedKing', 'kingsideAttack'] },
  { id: 'endgame-marathon', group: 'Endgames', name: 'Endgame Marathon', desc: '25 endgame puzzles, three lives.', lives: 3, count: 25, target: 15, themes: ['pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame', 'queenRookEndgame'] },
  { id: 'pawn-end', group: 'Endgames', name: 'Pawn Endings', desc: '20 king and pawn puzzles.', lives: 3, count: 20, target: 12, themes: ['pawnEndgame'] },
  { id: 'rook-end', group: 'Endgames', name: 'Rook Endings', desc: '20 rook endgames.', lives: 3, count: 20, target: 12, themes: ['rookEndgame'] },
  { id: 'minor-end', group: 'Endgames', name: 'Minor Piece Endings', desc: 'Bishops and knights to the finish.', lives: 3, count: 20, target: 12, themes: ['bishopEndgame', 'knightEndgame'] },
  { id: 'queen-end', group: 'Endgames', name: 'Queen Endings', desc: '15 queen endgames, two lives.', lives: 2, count: 15, target: 9, themes: ['queenEndgame'] },
  { id: 'promoters', group: 'Endgames', name: 'Race to Queen', desc: 'Two minutes of promotions.', lives: 3, count: 50, target: 10, seconds: 120, themes: ['promotion', 'underPromotion'] },
  { id: 'climb-800', group: 'Rating', name: 'Under 1000', desc: '20 clean basics, one life.', lives: 1, count: 20, target: 15, min: 0, max: 999 },
  { id: 'climb-1400', group: 'Rating', name: 'Club Night', desc: '15 puzzles from 1400 to 1799, two lives.', lives: 2, count: 15, target: 10, min: 1400, max: 1799 },
  { id: 'expert-10', group: 'Rating', name: 'Expert Ten', desc: '10 puzzles from 2000 to 2399, two lives.', lives: 2, count: 10, target: 7, min: 2000, max: 2399 },
  { id: 'master-10', group: 'Rating', name: 'Master Ten', desc: '10 puzzles from 2200 to 2499, two lives.', lives: 2, count: 10, target: 6, min: 2200, max: 2499 },
  { id: 'gm-gauntlet', group: 'Rating', name: 'Grandmaster Gauntlet', desc: '10 puzzles rated 2500+, one life.', lives: 1, count: 10, target: 5, min: 2500 },
];

/** Random puzzles for a run, easiest first. */
export function challengeSet(db: PuzzleDb, c: Challenge): RawPuzzle[] {
  const wanted = c.themes?.map(t => db.themes.indexOf(t));
  const all = db.puzzles.filter(p => p[2] >= (c.min ?? 0) && p[2] <= (c.max ?? 9999) && (!wanted || p[3].some(t => wanted.includes(t))));
  const pool = unplayed(all, c.count);
  const pick = new Set<RawPuzzle>();
  // spread the picks across the rating range so a run ramps up
  const steps = Math.min(c.count, pool.length);
  for (let i = 0; i < steps; i++) {
    const from = Math.floor((i * pool.length) / steps), to = Math.floor(((i + 1) * pool.length) / steps);
    pick.add(pool[from + Math.floor(Math.random() * Math.max(1, to - from))]);
  }
  return [...pick];
}
