import type { FastifyReply, FastifyRequest } from 'fastify';
import { extractToken } from './routes/auth.js';
import { sessionStore, SessionData } from './auth/session.js';

/** The signed-in session, or null. */
export function currentSession(req: FastifyRequest): SessionData | null {
  const token = extractToken(req);
  return token ? sessionStore.getSession(token) : null;
}

/** Sends 401 and returns null when nobody is signed in. */
export function requireSession(req: FastifyRequest, reply: FastifyReply): SessionData | null {
  const session = currentSession(req);
  if (!session) reply.code(401).send({ error: 'AUTH_REQUIRED', message: 'Sign in to do that.' });
  return session;
}

export const isGuestId = (id?: string) => !id || id.startsWith('guest_') || id.startsWith('anon_');

/**
 * True only for a direct call from this machine. nginx also connects from loopback,
 * but it always adds X-Forwarded-For, so proxied internet requests are rejected.
 */
export function isInternal(req: FastifyRequest): boolean {
  const addr = req.socket.remoteAddress ?? '';
  const loopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1' || addr === '';
  return loopback && !req.headers['x-forwarded-for'];
}

const hits = new Map<string, number[]>();
/** Sliding-window limit per key. Direct local calls (tests, internal services) are not limited. */
export function allow(req: FastifyRequest, bucket: string, max: number, windowMs: number): boolean {
  if (isInternal(req)) return true;
  const key = `${bucket}:${req.ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) return false;
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > 3_600_000) hits.delete(k);
  return true;
}

export const tooMany = (reply: FastifyReply) =>
  reply.code(429).send({ error: 'RATE_LIMIT', message: 'Too many attempts. Wait a few minutes and try again.' });

const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGINS || 'https://xchess-vb.vercel.app').split(',').map((o) => o.trim()));

/** Cookies travel with any site's request, so they only count from our own pages. */
export function trustedOrigin(req: FastifyRequest): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (ALLOWED_ORIGINS.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return origin.replace(/^https?:\/\//, '') === req.headers.host;
}

/** 1 to 180 minutes with 0 to 60 seconds increment. */
export function validTimeControl(tc: string): boolean {
  const m = /^(\d{1,3})\+(\d{1,2})$/.exec(tc);
  return !!m && +m[1] >= 1 && +m[1] <= 180 && +m[2] <= 60;
}

/** Creates the room before either player is told about the game. */
export async function createRoom(room: object): Promise<void> {
  const url = process.env.GAME_SERVER_INTERNAL_URL || 'http://127.0.0.1:4001';
  try {
    await fetch(`${url}/internal/rooms/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(room),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    console.warn('Could not create the game room: is the game server running?');
  }
}
