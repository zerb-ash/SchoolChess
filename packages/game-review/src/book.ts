import { readFileSync } from 'node:fs';

type BookMap = Record<string, [string, string]>;
let book: BookMap | null = null;

/** Lichess chess-openings (CC0), keyed by "placement turn castling". */
function load(): BookMap {
  if (!book) {
    try {
      book = JSON.parse(readFileSync(new URL('../book/openings.json', import.meta.url), 'utf8')) as BookMap;
    } catch {
      book = {};
    }
  }
  return book;
}

export const bookKey = (fen: string): string => fen.split(' ').slice(0, 3).join(' ');

export function lookupOpening(fen: string): [string, string] | null {
  return load()[bookKey(fen)] ?? null;
}
