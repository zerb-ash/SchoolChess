'use client';
// Daily streak, XP and quests. Kept in the browser per account; lib/sync.ts mirrors it to the server.
import { useLayoutEffect, useState } from 'react';
import { scopedKey } from './account';

export type QuestId = 'puzzle' | 'bot' | 'train';
export interface Progress { xp: number; streak: number; best: number; lastDay: string; day: string; done: QuestId[]; rush: number; vision: number; lines: string[]; solved: number; themes: Record<string, number>; bands: Record<string, number>; drills: string[]; challenges: Record<string, number>;
  /** flawless run-throughs per lesson name */
  lineRuns: Record<string, number>;
  /** wins against the computer */
  bot: number;
  /** puzzles completed, as known to the server (may come from another device) */
  puzzles: number }

export const PROGRESS_KEY = 'xchess_progress_v1';
const EVT = 'xchess_progress';
export const QUESTS: { id: QuestId; label: string; href: string; xp: number }[] = [
  { id: 'puzzle', label: 'Solve the daily puzzle', href: '/puzzles', xp: 30 },
  { id: 'bot', label: 'Finish a game against a bot', href: '/play/computer', xp: 40 },
  { id: 'train', label: 'Complete one training drill', href: '/learn', xp: 20 },
];

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const empty: Progress = { xp: 0, streak: 0, best: 0, lastDay: '', day: '', done: [], rush: 0, vision: 0, lines: [], solved: 0, themes: {}, bands: {}, drills: [], challenges: {}, lineRuns: {}, bot: 0, puzzles: 0 };

export function readProgress(): Progress {
  let p: Progress = structuredClone(empty);
  try { p = { ...p, ...JSON.parse(localStorage.getItem(scopedKey(PROGRESS_KEY)) || '{}') }; } catch {}
  const today = dayKey();
  const yesterday = dayKey(new Date(Date.now() - 864e5));
  if (p.day !== today) { p.day = today; p.done = []; }
  if (p.lastDay !== today && p.lastDay !== yesterday) p.streak = 0;
  return p;
}

function save(p: Progress) {
  try { localStorage.setItem(scopedKey(PROGRESS_KEY), JSON.stringify(p)); window.dispatchEvent(new Event(EVT)); } catch {}
}

export function patchProgress(patch: (p: Progress) => void) {
  const p = readProgress();
  patch(p);
  save(p);
}

/** Sign-in streak: counts once a day when a signed-in player opens the site. */
export function recordVisit() {
  const p = readProgress();
  if (p.lastDay === p.day) return;
  p.streak += 1; p.lastDay = p.day; p.best = Math.max(p.best, p.streak);
  save(p);
}

/** Marks a daily quest done (once per day). */
export function completeQuest(id: QuestId) {
  patchProgress(p => {
    if (p.done.includes(id)) return;
    p.done.push(id);
    p.xp += QUESTS.find(q => q.id === id)!.xp;
  });
}

export function useProgress(): Progress {
  const [p, setP] = useState<Progress>(empty);
  useLayoutEffect(() => {
    const sync = () => setP(readProgress());
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener('storage', sync);
    window.addEventListener('schoolchess_user_updated', sync); // another account signed in
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener('storage', sync); window.removeEventListener('schoolchess_user_updated', sync); };
  }, []);
  return p;
}
