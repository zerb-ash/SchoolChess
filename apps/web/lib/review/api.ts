'use client';
import { getApiBaseUrl } from '../config';
import { LOCAL_STORAGE_TOKEN_KEY } from '../useAuth';
import type { GameReview } from './types';

const API = getApiBaseUrl();

export interface ReviewJobView {
  id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  stage: 'queued' | 'pass1' | 'pass2' | 'done';
  progress: number;
  queuePosition: number;
  error?: string;
  playerColor: 'w' | 'b' | null;
  gameId?: string;
  headers?: Record<string, string> | null;
  plies: number;
  result: GameReview | null;
  final: boolean;
}

export class ReviewApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function getToken(): string | null {
  return typeof window === 'undefined' ? null : localStorage.getItem(LOCAL_STORAGE_TOKEN_KEY);
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API}${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  let body: any = null;
  try { body = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new ReviewApiError(res.status, body?.message || `Request failed (${res.status})`);
  return body as T;
}

export const submitReview = (body: { gameId: string } | { moves: string[]; playerColor?: 'w' | 'b'; headers?: Record<string, string> }) =>
  call<ReviewJobView>('/api/v1/review', { method: 'POST', body: JSON.stringify(body) });

export const getReview = (id: string) => call<ReviewJobView>(`/api/v1/review/${id}`);

export const evalPositionApi = (fen: string) =>
  call<{ cp: number | null; mate: number | null; wp: number; text: string; best: string | null }>(
    '/api/v1/review/eval', { method: 'POST', body: JSON.stringify({ fen }) });

/** Computer games are not stored on the server: the page hands the move list over through sessionStorage. */
export const PENDING_KEY = (id: string) => `xchess-review-${id}`;
export function stashComputerGame(data: { moves: string[]; playerColor: 'w' | 'b'; headers: Record<string, string> }): string {
  const id = 'c-' + Math.random().toString(36).slice(2, 10);
  sessionStorage.setItem(PENDING_KEY(id), JSON.stringify(data));
  return id;
}
