import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Chess } from 'chess.js';
import { z } from 'zod';
import { extractToken } from '../routes/auth.js';
import { sessionStore } from '../auth/session.js';
import type { IUserRepository } from '../auth/user-repository.js';
import { PositionEvaluator, ReviewService, Job } from './service.js';
import { CLASS_KEYS } from '@schoolchess/game-review';

const SubmitSchema = z.union([
  z.object({ gameId: z.string().min(1).max(80) }),
  z.object({
    moves: z.array(z.string().min(2).max(10)).min(1).max(400),
    playerColor: z.enum(['w', 'b']).optional(),
    headers: z.record(z.string(), z.string().max(120)).optional(),
  }),
]);

export async function reviewRoutes(app: FastifyInstance, repo: IUserRepository, service = new ReviewService(), evaluator = new PositionEvaluator()) {
  /** Game Review is for signed-in accounts only. */
  const auth = (req: FastifyRequest, reply: FastifyReply) => {
    const token = extractToken(req);
    const session = token ? sessionStore.getSession(token) : null;
    if (!session) { reply.code(401).send({ error: 'AUTH_REQUIRED', message: 'Sign in to use Game Review.' }); return null; }
    return session;
  };

  // Count each finished review of a stored game once per player (the repo de-duplicates per game and colour).
  const counted = new Set<string>();
  const countStats = async (job: Job, userId: string) => {
    const color = job.meta.playerColor;
    if (job.status !== 'done' || !job.result || !job.meta.gameId || !color || !repo.recordReviewStats) return;
    const key = `${job.meta.gameId}:${userId}`;
    if (counted.has(key)) return;
    counted.add(key);
    try {
      const side = job.result.summary[color];
      await repo.recordReviewStats(userId, job.meta.gameId, color, CLASS_KEYS.map((k) => side.counts[k] ?? 0), side.accuracy);
    } catch { counted.delete(key); }
  };

  const view = (job: Job, userId: string) => {
    let playerColor = job.meta.playerColor ?? null;
    return {
      id: job.id,
      status: job.status,
      stage: job.stage,
      progress: +job.progress.toFixed(3),
      queuePosition: job.status === 'queued' ? service.queuePosition(job) : 0,
      error: job.error,
      playerColor,
      gameId: job.meta.gameId,
      headers: job.meta.headers ?? null,
      plies: job.meta.plies,
      // Rough result straight after pass 1, final result when done.
      result: job.result ?? job.partial ?? null,
      final: job.status === 'done',
      userId,
    };
  };

  app.post('/api/v1/review', async (req, reply) => {
    const session = auth(req, reply);
    if (!session) return;
    const parsed = SubmitSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: 'Invalid review request' });

    let moves: string[];
    let meta: { gameId?: string; playerColor?: 'w' | 'b' | null; headers?: Record<string, string>; plies: number };
    if ('gameId' in parsed.data) {
      const games = repo.getAllGames ? await repo.getAllGames() : [];
      const g = games.find((x) => x.id === (parsed.data as { gameId: string }).gameId);
      if (!g) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Game not found.' });
      if (!g.moves || !g.moves.length) return reply.code(404).send({ error: 'NO_MOVES', message: "This game's moves weren't saved, so it can't be reviewed." });
      moves = g.moves;
      meta = {
        gameId: g.id,
        playerColor: g.whiteUserId === session.userId ? 'w' : g.blackUserId === session.userId ? 'b' : null,
        headers: { White: g.whiteUsername, Black: g.blackUsername, Result: g.result, Event: `${g.timeControl} ${g.category}` },
        plies: moves.length,
      };
    } else {
      moves = parsed.data.moves;
      meta = { playerColor: parsed.data.playerColor ?? null, headers: parsed.data.headers, plies: moves.length };
    }

    const err = ReviewService.validate(moves);
    if (err) return reply.code(400).send({ error: 'INVALID_GAME', message: err });
    // normalise to canonical SAN so identical games share one cache entry
    const c = new Chess();
    const canon = moves.map((m) => c.move(m).san);

    const { job, error } = service.submit(session.userId, canon, meta);
    if (error || !job) return reply.code(error?.code ?? 500).send({ error: 'REVIEW_REFUSED', message: error?.message ?? 'Could not start review' });
    await countStats(job, session.userId);
    return reply.send(view(job, session.userId));
  });

  app.get('/api/v1/review/:id', async (req, reply) => {
    const session = auth(req, reply);
    if (!session) return;
    const job = service.get((req.params as { id: string }).id);
    if (!job || job.userId !== session.userId) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Review not found (it may have expired).' });
    await countStats(job, session.userId);
    return reply.send(view(job, session.userId));
  });

  app.post('/api/v1/review/eval', async (req, reply) => {
    const session = auth(req, reply);
    if (!session) return;
    const body = req.body as { fen?: string };
    let fen = typeof body?.fen === 'string' ? body.fen : '';
    try { fen = new Chess(fen).fen(); } catch { return reply.code(400).send({ error: 'BAD_FEN', message: 'Invalid position' }); }
    if (!evaluator.allow(session.userId)) return reply.code(429).send({ error: 'RATE_LIMIT', message: 'Too many position checks, slow down.' });
    const ev = await evaluator.evaluate(fen);
    if (!ev) return reply.code(503).send({ error: 'ENGINE_UNAVAILABLE', message: 'Engine is unavailable.' });
    return reply.send(ev);
  });
}
