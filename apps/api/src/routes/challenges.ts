import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'node:crypto';
import { z } from 'zod';
import { IUserRepository } from '../auth/user-repository.js';
import { createRoom, currentSession, isGuestId, requireSession, validTimeControl } from '../security.js';

function getTimeCategory(timeControl?: string): 'bullet' | 'blitz' | 'rapid' | 'classical' {
  if (!timeControl) return 'blitz';
  const [baseStr] = timeControl.split('+');
  const baseMinutes = parseInt(baseStr, 10) || 5;
  if (baseMinutes <= 2) return 'bullet';
  if (baseMinutes <= 5) return 'blitz';
  if (baseMinutes <= 30) return 'rapid';
  return 'classical';
}

export interface ChallengeData {
  id: string;
  token: string;
  shortCode: string;
  creatorId: string;
  creatorUsername: string;
  timeControl: string;
  side: 'white' | 'black' | 'random';
  rated: boolean;
  status: 'open' | 'accepted' | 'cancelled' | 'expired';
  createdAt: number;
  gameId?: string;
  whitePlayer?: { id: string; username: string; rating?: number };
  blackPlayer?: { id: string; username: string; rating?: number };
}

const activeChallenges = new Map<string, ChallengeData>();
const shortCodeMap = new Map<string, string>();
// guest seat secrets, kept apart from the challenge object because that is public
const guestKeys = new Map<string, string>();
const cleanKey = (k: unknown) => (typeof k === 'string' && /^[a-f0-9]{16,64}$/.test(k) ? k : undefined);
const challengeRateLimitMap = new Map<string, number[]>();

function checkChallengeRateLimit(identifier: string, isGuest: boolean): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxAllowed = isGuest ? 1 : 5;

  const timestamps = (challengeRateLimitMap.get(identifier) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxAllowed) {
    return false;
  }
  timestamps.push(now);
  challengeRateLimitMap.set(identifier, timestamps);
  return true;
}

function generateShortCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

const CreateChallengeSchema = z.object({
  creatorId: z.string().optional(),
  creatorUsername: z.string().min(1).max(30).optional(),
  timeControl: z
    .string()
    .refine(validTimeControl, 'Invalid time control')
    .default('5+0'),
  side: z.enum(['white', 'black', 'random']).default('random'),
  rated: z.boolean().default(false),
});

const AcceptChallengeSchema = z.object({
  userId: z.string().optional(),
  username: z.string().min(1).max(30).optional(),
});

export async function challengesRoutes(app: FastifyInstance, repo?: IUserRepository) {
  app.post('/api/v1/challenges', async (req: FastifyRequest, reply: FastifyReply) => {
    const parseRes = CreateChallengeSchema.safeParse(req.body);
    if (!parseRes.success) {
      return reply.code(400).send({ message: 'Invalid challenge parameters', errors: parseRes.error.format() });
    }

    const { creatorId, timeControl, side, rated } = parseRes.data;
    let { creatorUsername } = parseRes.data;

    // a registered id must belong to the caller; guests may only use guest names
    if (!isGuestId(creatorId)) {
      const session = requireSession(req, reply);
      if (!session) return;
      if (session.userId !== creatorId) return reply.code(403).send({ error: 'FORBIDDEN' });
      creatorUsername = session.username;
    } else if (!creatorUsername?.startsWith('Guest')) {
      creatorUsername = creatorUsername ? `Guest ${creatorUsername}`.slice(0, 30) : 'Guest';
    }

    const isGuest = !creatorId || creatorId.startsWith('guest_') || creatorId.startsWith('anon_');
    const isLocalhost = req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === 'localhost';
    const rateLimitKey = req.ip || creatorId || 'anon';

    if (!isLocalhost && !checkChallengeRateLimit(rateLimitKey, isGuest)) {
      return reply.code(429).send({
        message: isGuest
          ? 'Guest challenge limit reached (1 challenge per minute). Please create an account for higher limits.'
          : 'Challenge rate limit reached (5 challenges per minute). Please wait.',
      });
    }

    getAllActiveChallenges(); // drops expired ones so the list cannot grow for ever
    if (activeChallenges.size >= 500) return reply.code(429).send({ message: 'Too many open challenges. Try again shortly.' });

    const token = crypto.randomBytes(16).toString('hex');
    let shortCode = generateShortCode();
    while (shortCodeMap.has(shortCode)) {
      shortCode = generateShortCode();
    }

    const effectiveRated = isGuest ? false : rated;

    const challenge: ChallengeData = {
      id: crypto.randomUUID(),
      token,
      shortCode,
      creatorId: creatorId || 'guest_' + crypto.randomBytes(4).toString('hex'),
      creatorUsername: creatorUsername || 'Guest',
      timeControl,
      side,
      rated: effectiveRated,
      status: 'open',
      createdAt: Date.now(),
    };

    activeChallenges.set(token, challenge);
    const creatorKey = cleanKey((req.body as { guestKey?: unknown }).guestKey);
    if (creatorKey) guestKeys.set(token, creatorKey);
    shortCodeMap.set(shortCode, token);

    return reply.code(201).send({ challenge });
  });

  app.get('/api/v1/challenges/:token', async (req: FastifyRequest<{ Params: { token: string } }>, reply: FastifyReply) => {
    const { token } = req.params;
    const challenge = activeChallenges.get(token);
    if (!challenge) {
      return reply.code(404).send({ message: 'Challenge not found or expired' });
    }
    return reply.send({ challenge });
  });

  app.delete('/api/v1/challenges/:token', async (req: FastifyRequest<{ Params: { token: string } }>, reply: FastifyReply) => {
    const { token } = req.params;
    const challenge = activeChallenges.get(token);
    if (challenge && !isGuestId(challenge.creatorId) && currentSession(req)?.userId !== challenge.creatorId) {
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'Only the creator can cancel this challenge.' });
    }
    if (challenge) {
      challenge.status = 'cancelled';
      shortCodeMap.delete(challenge.shortCode);
      activeChallenges.delete(token);
    }
    return reply.send({ success: true });
  });

  app.post('/api/v1/challenges/:token/accept', async (req: FastifyRequest<{ Params: { token: string } }>, reply: FastifyReply) => {
    const { token } = req.params;
    const challenge = activeChallenges.get(token);
    if (!challenge || (challenge.status === 'open' && Date.now() - challenge.createdAt > 30 * 60 * 1000)) {
      return reply.code(404).send({ message: 'Challenge not found or expired' });
    }

    if (challenge.status !== 'open') {
      return reply.code(400).send({ message: `Challenge is already ${challenge.status}`, challenge });
    }

    const parseRes = AcceptChallengeSchema.safeParse(req.body);
    const claimedId = parseRes.success ? parseRes.data.userId : undefined;
    const claimedName = parseRes.success ? parseRes.data.username : undefined;
    let acceptorId = claimedId || 'guest_' + crypto.randomBytes(4).toString('hex');
    let acceptorUsername = claimedName || 'Guest';
    if (!isGuestId(claimedId)) {
      const session = requireSession(req, reply);
      if (!session) return;
      if (session.userId !== claimedId) return reply.code(403).send({ error: 'FORBIDDEN' });
      acceptorUsername = session.username;
    } else if (!acceptorUsername.startsWith('Guest')) {
      acceptorUsername = `Guest ${acceptorUsername}`.slice(0, 30);
    }

    if (acceptorId === challenge.creatorId) {
      return reply.code(400).send({ message: 'You cannot accept your own challenge.' });
    }
    // claimed before any await, so a second accept cannot slip in
    challenge.status = 'accepted';

    const isGuestMatch =
      challenge.creatorId.startsWith('guest_') ||
      challenge.creatorId.startsWith('anon_') ||
      acceptorId.startsWith('guest_') ||
      acceptorId.startsWith('anon_');

    if (isGuestMatch) {
      challenge.rated = false;
    }

    const gameId = 'game_' + crypto.randomUUID();

    let whiteAssignedToCreator = true;
    if (challenge.side === 'white') {
      whiteAssignedToCreator = true;
    } else if (challenge.side === 'black') {
      whiteAssignedToCreator = false;
    } else {
      whiteAssignedToCreator = Math.random() < 0.5;
    }

    const cat = getTimeCategory(challenge.timeControl);
    let whiteRating = 200;
    let blackRating = 200;

    const whiteId = whiteAssignedToCreator ? challenge.creatorId : acceptorId;
    const whiteUsername = whiteAssignedToCreator ? challenge.creatorUsername : acceptorUsername;
    const blackId = whiteAssignedToCreator ? acceptorId : challenge.creatorId;
    const blackUsername = whiteAssignedToCreator ? acceptorUsername : challenge.creatorUsername;

    if (repo) {
      if (whiteId && !whiteId.startsWith('guest_') && !whiteId.startsWith('anon_')) {
        try {
          const wRatings = await repo.getUserRatings(whiteId);
          const r = wRatings.find((x) => x.system === 'fide' && x.category === cat)?.rating;
          if (r) whiteRating = r;
        } catch {}
      }
      if (blackId && !blackId.startsWith('guest_') && !blackId.startsWith('anon_')) {
        try {
          const bRatings = await repo.getUserRatings(blackId);
          const r = bRatings.find((x) => x.system === 'fide' && x.category === cat)?.rating;
          if (r) blackRating = r;
        } catch {}
      }
    }

    challenge.whitePlayer = { id: whiteId, username: whiteUsername, rating: whiteRating };
    challenge.blackPlayer = { id: blackId, username: blackUsername, rating: blackRating };

    const keys = { [challenge.creatorId]: guestKeys.get(token), [acceptorId]: cleanKey((req.body as { guestKey?: unknown }).guestKey) };
    guestKeys.delete(token);
    await createRoom({ gameId, white: { ...challenge.whitePlayer, key: keys[whiteId] }, black: { ...challenge.blackPlayer, key: keys[blackId] }, timeControl: challenge.timeControl, rated: challenge.rated });
    // published last: the creator is polling for this and joins as soon as it appears
    challenge.gameId = gameId;

    return reply.send({
      gameId,
      challenge,
      yourColor: whiteAssignedToCreator ? 'black' : 'white',
    });
  });

  app.post('/api/v1/challenges/join-code', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = req.body as { code?: string; userId?: string; username?: string };
    if (!body?.code) {
      return reply.code(400).send({ message: 'Room code is required' });
    }

    const cleanCode = body.code.trim().toUpperCase();
    const token = shortCodeMap.get(cleanCode);
    if (!token) {
      return reply.code(404).send({ message: 'Invalid room code' });
    }

    const challenge = activeChallenges.get(token);
    if (!challenge || challenge.status !== 'open') {
      return reply.code(400).send({ message: 'Challenge is no longer open' });
    }

    return reply.send({ token, challenge });
  });
}

export function getAllActiveChallenges(): ChallengeData[] {
  const now = Date.now();
  for (const [token, c] of activeChallenges.entries()) {
    if (now - c.createdAt > 30 * 60 * 1000) {
      activeChallenges.delete(token);
      shortCodeMap.delete(c.shortCode);
      guestKeys.delete(token);
    }
  }
  return Array.from(activeChallenges.values()).filter((c) => c.status === 'open');
}

export function cancelChallenge(idOrToken: string): boolean {
  let found = false;
  for (const [token, c] of activeChallenges.entries()) {
    if (c.token === idOrToken || c.id === idOrToken || c.gameId === idOrToken || c.shortCode === idOrToken) {
      activeChallenges.delete(token);
      shortCodeMap.delete(c.shortCode);
      found = true;
    }
  }
  return found;
}
