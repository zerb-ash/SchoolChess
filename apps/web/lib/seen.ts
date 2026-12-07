'use client';
// Which puzzles this device has been shown and has completed, so none repeats until a set is finished.
import { useLayoutEffect, useState } from 'react';
import type { RawPuzzle } from './library';
import { scopedKey } from './account';

const EVT = 'xchess_seen';
const KEYS = { served: 'xchess_served_v1', done: 'xchess_done_v1' };
const cache = new Map<string, Set<string>>(); // keyed by storage key, so each account has its own
const ids = new WeakMap<RawPuzzle, string>();

/** Short stable id (FNV-1a of the position and solution), so ids survive a rebuilt library. */
export function puzzleId(p: RawPuzzle): string {
  let id = ids.get(p);
  if (!id) {
    let h = 2166136261;
    const s = p[0] + p[1];
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    ids.set(p, (id = (h >>> 0).toString(36)));
  }
  return id;
}

function set(kind: keyof typeof KEYS): Set<string> {
  if (typeof window === 'undefined') return new Set();
  const key = scopedKey(KEYS[kind]);
  let found = cache.get(key);
  if (!found) cache.set(key, (found = new Set((localStorage.getItem(key) || '').split(' ').filter(Boolean))));
  return found;
}
function save(kind: keyof typeof KEYS) {
  try { localStorage.setItem(scopedKey(KEYS[kind]), [...set(kind)].join(' ')); } catch {}
  window.dispatchEvent(new Event(EVT));
}
export const doneCount = () => set('done').size;

export function markServed(p: RawPuzzle) { if (!set('served').has(puzzleId(p))) { set('served').add(puzzleId(p)); save('served'); } }
export function markDone(p: RawPuzzle) { markServed(p); if (!set('done').has(puzzleId(p))) { set('done').add(puzzleId(p)); save('done'); } }
export const doneIn = (pool: RawPuzzle[]) => (set('done').size ? pool.reduce((n, p) => n + (set('done').has(puzzleId(p)) ? 1 : 0), 0) : 0);

/**
 * The puzzles that may be shown next: never-shown first, then shown but unfinished.
 * Only when every puzzle in the set is completed does the set start over.
 */
export function unplayed(pool: RawPuzzle[], want = 1): RawPuzzle[] {
  const served = set('served'), done = set('done');
  let out = pool.filter(p => !served.has(puzzleId(p)));
  if (out.length >= want) return out;
  const open = pool.filter(p => served.has(puzzleId(p)) && !done.has(puzzleId(p)));
  out = out.concat(open);
  if (out.length) return out;
  pool.forEach(p => served.delete(puzzleId(p)));
  save('served');
  return pool;
}

export function nextPuzzle(pool: RawPuzzle[]): RawPuzzle | null {
  const list = unplayed(pool);
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}

export function resetSeen() {
  (Object.keys(KEYS) as (keyof typeof KEYS)[]).forEach(k => { set(k).clear(); save(k); });
}

/** Re-renders when the done or shown sets change; returns the total completed. */
export function useDoneCount(): number {
  const [state, setState] = useState({ n: 0, tick: 0 });
  useLayoutEffect(() => {
    const sync = () => setState(s => ({ n: set('done').size, tick: s.tick + 1 }));
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener('schoolchess_user_updated', sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener('schoolchess_user_updated', sync); };
  }, []);
  return state.n;
}
