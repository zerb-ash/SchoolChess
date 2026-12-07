'use client';
// Keeps training progress on the server so it follows the account and shows on its profile.
import { useEffect, useLayoutEffect, useState } from 'react';
import { getApiBaseUrl } from './config';
import { authHeaders } from './authHeaders';
import { accountId, scopedKey } from './account';
import { patchProgress, readProgress, Progress } from './progress';
import { doneCount } from './seen';
import type { GameFact } from './gameFacts';

const FACTS_KEY = 'xchess_facts_v1';
const FACTS_EVT = 'xchess_facts';
const NUMBERS = ['solved', 'vision', 'best', 'xp', 'bot', 'puzzles'] as const;
const LISTS = ['lines', 'drills'] as const;
const MAPS = ['lineRuns', 'themes', 'bands', 'challenges'] as const;

/** Brings what the server knows into this browser. Writes nothing when there is nothing new. */
function adopt(remote: Partial<Progress>) {
  const local = readProgress();
  const next = structuredClone(local);
  NUMBERS.forEach(k => { next[k] = Math.max(local[k] ?? 0, remote[k] ?? 0); });
  LISTS.forEach(k => { next[k] = [...new Set([...local[k], ...(remote[k] ?? [])])]; });
  MAPS.forEach(k => { for (const [key, v] of Object.entries(remote[k] ?? {})) next[k][key] = Math.max(next[k][key] ?? 0, v); });
  if (JSON.stringify(next) !== JSON.stringify(local)) patchProgress(p => Object.assign(p, next));
}

let sent = '';
async function push() {
  const who = accountId();
  if (!who) return;
  const p = readProgress();
  p.puzzles = Math.max(p.puzzles, doneCount());
  const body = JSON.stringify(Object.fromEntries([...NUMBERS, ...LISTS, ...MAPS].map(k => [k, p[k]])));
  if (who + body === sent) return;
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/progress`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body });
    if (!res.ok || accountId() !== who) return;
    sent = who + body;
    const data = await res.json();
    localStorage.setItem(scopedKey(FACTS_KEY), JSON.stringify(data.gameFacts ?? []));
    window.dispatchEvent(new Event(FACTS_EVT));
    adopt(data.progress ?? {});
  } catch {
    // offline: the next change tries again
  }
}

/** Mounted once, in the navigation. */
export function useAccountSync(userId?: string) {
  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout>;
    const soon = (ms = 3000) => { clearTimeout(timer); timer = setTimeout(push, ms); };
    const changed = () => soon();
    sent = '';
    soon(300);
    const events = ['xchess_progress', 'xchess_seen'];
    events.forEach(e => window.addEventListener(e, changed));
    return () => { clearTimeout(timer); events.forEach(e => window.removeEventListener(e, changed)); };
  }, [userId]);
}

/** The signed-in player's rated games, as last reported by the server. */
export function useMyFacts(): GameFact[] {
  const [facts, setFacts] = useState<GameFact[]>([]);
  useLayoutEffect(() => {
    const read = () => { try { setFacts(JSON.parse(localStorage.getItem(scopedKey(FACTS_KEY)) || '[]')); } catch {} };
    read();
    window.addEventListener(FACTS_EVT, read);
    window.addEventListener('schoolchess_user_updated', read);
    return () => { window.removeEventListener(FACTS_EVT, read); window.removeEventListener('schoolchess_user_updated', read); };
  }, []);
  return facts;
}

export interface PublicRecord { username: string; progress: Progress; facts: GameFact[] }

const records = new Map<string, PublicRecord>();
/** What was last seen for this player, to show while it refreshes. */
export const cachedRecord = (username: string) => records.get(username) ?? null;

/** Another player's accomplishments, from the server. */
export async function fetchRecord(username: string): Promise<PublicRecord | null> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/users/${encodeURIComponent(username)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const empty = { lines: [], drills: [], lineRuns: {}, themes: {}, bands: {}, challenges: {}, solved: 0, vision: 0, best: 0, xp: 0, bot: 0, puzzles: 0 };
    const record = { username: data.user.username, progress: { ...empty, ...data.progress } as unknown as Progress, facts: data.gameFacts ?? [] };
    records.set(username, record);
    return record;
  } catch {
    return null;
  }
}
