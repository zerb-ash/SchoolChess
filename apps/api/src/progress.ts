// Training progress behind the accomplishments. The browser reports it, so it is cleaned and capped
// here. Rated-game accomplishments are NOT taken from the browser: they come from stored games.
import type { CompletedGameRecord } from './auth/user-repository.js';

export interface ProgressData {
  solved: number; puzzles: number; vision: number; best: number; xp: number; bot: number;
  lines: string[]; drills: string[];
  lineRuns: Record<string, number>; themes: Record<string, number>; bands: Record<string, number>; challenges: Record<string, number>;
}

const NUMBER_CAPS = { solved: 60_000, puzzles: 60_000, vision: 90, best: 36_500, xp: 5_000_000, bot: 100_000 } as const;
const LIST_CAPS = { lines: { items: 4000, length: 140 }, drills: { items: 100, length: 40 } } as const;
const MAP_CAPS = { lineRuns: { keys: 4000, max: 1000 }, themes: { keys: 80, max: 60_000 }, bands: { keys: 10, max: 60_000 }, challenges: { keys: 80, max: 1000 } } as const;
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const emptyProgress = (): ProgressData => ({ solved: 0, puzzles: 0, vision: 0, best: 0, xp: 0, bot: 0, lines: [], drills: [], lineRuns: {}, themes: {}, bands: {}, challenges: {} });

const int = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/** Merges a report into what is stored: counters only grow, lists only gain, everything is bounded. */
export function mergeProgress(stored: ProgressData | undefined, input: unknown, accountAgeDays: number): ProgressData {
  const out = { ...emptyProgress(), ...stored };
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  for (const [key, cap] of Object.entries(NUMBER_CAPS) as [keyof typeof NUMBER_CAPS, number][]) {
    // a streak or daily XP cannot be older than the device could have been collecting it
    const max = key === 'best' ? Math.min(cap, accountAgeDays + 1) : cap;
    out[key] = Math.max(out[key], int(src[key], max));
  }
  for (const [key, cap] of Object.entries(LIST_CAPS) as [keyof typeof LIST_CAPS, { items: number; length: number }][]) {
    const list = Array.isArray(src[key]) ? (src[key] as unknown[]) : [];
    const clean = list.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= cap.length);
    out[key] = [...new Set([...out[key], ...clean])].slice(0, cap.items);
  }
  for (const [key, cap] of Object.entries(MAP_CAPS) as [keyof typeof MAP_CAPS, { keys: number; max: number }][]) {
    const map = new Map(Object.entries(out[key]));
    const given = src[key] && typeof src[key] === 'object' && !Array.isArray(src[key]) ? Object.entries(src[key] as object) : [];
    for (const [k, v] of given) {
      if (BAD_KEYS.has(k) || k.length > 140 || (!map.has(k) && map.size >= cap.keys)) continue;
      const value = Math.max(map.get(k) ?? 0, int(v, cap.max));
      if (value > 0) map.set(k, value);
    }
    out[key] = Object.fromEntries(map);
  }
  return out;
}

/** What each finished rated game says about this player. */
export function gameFacts(games: CompletedGameRecord[], userId: string) {
  return games
    .filter((g) => g.rated !== false && (g.moves?.length ?? 0) >= 2)
    .slice(0, 1000)
    .map((g) => {
      const color: 'w' | 'b' = g.whiteUserId === userId ? 'w' : 'b';
      const moves = g.moves!;
      const mine = moves.filter((_, i) => (i % 2 === 0) === (color === 'w'));
      const outcome = g.result === '1/2-1/2' ? 'draw' : (g.result === '1-0') === (color === 'w') ? 'win' : 'loss';
      return {
        color, outcome, plies: moves.length, opening: moves.slice(0, 8),
        mate: moves[moves.length - 1].endsWith('#'),
        castleLong: mine.some((m) => m.startsWith('O-O-O')),
        promo: mine.some((m) => m.includes('=')),
      };
    });
}
