import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { RegisterRequestSchema, LoginRequestSchema, PasswordSchema } from '@schoolchess/shared-types';
import { hashPassword, verifyPassword, runDummyHashVerification } from '../auth/password.js';
import { sessionStore } from '../auth/session.js';
import { IUserRepository } from '../auth/user-repository.js';
import { allow, tooMany, trustedOrigin } from '../security.js';

const RESERVED_USERNAMES = new Set(['admin', 'administrator', 'owner', 'moderator', 'xchess', 'system', 'search', 'me', 'guest']);
// names being created right now, so two requests cannot both pass the "is it free" check
const claiming = new Set<string>();

export const COOKIE_NAME = 'schoolchess_session';
export const COOKIE_MAX_AGE_SEC = 14 * 24 * 60 * 60;

export function extractToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.substring(7).trim();
  }
  // EventSource cannot send headers, so the presence stream (and only it) may use ?token=
  const queryToken = (request.query as any)?.token;
  if (typeof queryToken === 'string' && queryToken.trim() && request.url.startsWith('/api/v1/presence/')) {
    return queryToken.trim();
  }
  // Cookies are sent automatically by browsers, so they only authorise reads
  const cookieToken = request.cookies?.[COOKIE_NAME];
  if (cookieToken && trustedOrigin(request) && (request.method === 'GET' || request.url === '/api/v1/auth/logout')) {
    return cookieToken;
  }
  return null;
}

export function registerAuthRoutes(app: FastifyInstance, userRepo: IUserRepository) {
  app.post('/register', async (request: FastifyRequest, reply: FastifyReply) => {
    // generous per address: a whole school can share one
    if (!allow(request, 'register', 60, 60 * 60 * 1000)) return tooMany(reply);
    const parseResult = RegisterRequestSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        details: parseResult.error.issues.map((e) => e.message),
      });
    }

    const { username, password } = parseResult.data;

    const taken = () => reply.status(409).send({ error: 'USERNAME_TAKEN', message: 'This username is already registered.' });
    if (claiming.has(username) || RESERVED_USERNAMES.has(username)) return taken();
    claiming.add(username);
    let user;
    try {
      if (await userRepo.findByUsername(username)) return taken();
      user = await userRepo.createUser(username, await hashPassword(password));
    } finally {
      claiming.delete(username);
    }

    const token = sessionStore.createSession(user.id, user.username);

    reply.setCookie(COOKIE_NAME, token, {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: COOKIE_MAX_AGE_SEC,
    });

    return reply.status(201).send({
      id: user.id,
      username: user.username,
      createdAt: user.createdAt,
      token,
    });
  });

  app.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    // tight per account, loose per address
    const who = String((request.body as { username?: unknown } | null)?.username ?? '').toLowerCase().slice(0, 40);
    if (!allow(request, `login:${who}`, 10, 5 * 60 * 1000) || !allow(request, 'login', 150, 5 * 60 * 1000)) return tooMany(reply);
    const parseResult = LoginRequestSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        details: parseResult.error.issues.map((e) => e.message),
      });
    }

    const { username, password } = parseResult.data;

    const user = await userRepo.findByUsername(username);
    if (!user) {
      // Prevents timing side-channel attacks by calculating dummy hash
      await runDummyHashVerification();
      return reply.status(401).send({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid username or password.',
      });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return reply.status(401).send({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid username or password.',
      });
    }

    const token = sessionStore.createSession(user.id, user.username);

    reply.setCookie(COOKIE_NAME, token, {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: COOKIE_MAX_AGE_SEC,
    });

    return reply.status(200).send({
      id: user.id,
      username: user.username,
      createdAt: user.createdAt,
      bio: user.bio || 'No bio',
      avatarUrl: user.avatarUrl || '',
      token,
    });
  });

  app.post('/password', async (request: FastifyRequest, reply: FastifyReply) => {
    const token = extractToken(request);
    const session = token ? sessionStore.getSession(token) : null;
    if (!token || !session) return reply.status(401).send({ error: 'AUTH_REQUIRED', message: 'Sign in to do that.' });
    if (!allow(request, `password:${session.userId}`, 10, 5 * 60 * 1000)) return tooMany(reply);

    const { currentPassword, newPassword } = (request.body ?? {}) as { currentPassword?: unknown; newPassword?: unknown };
    const next = PasswordSchema.safeParse(newPassword);
    if (!next.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: next.error.issues[0]?.message });

    const user = await userRepo.findById(session.userId);
    if (!user || typeof currentPassword !== 'string' || currentPassword.length > 200 || !(await verifyPassword(currentPassword, user.passwordHash))) {
      return reply.status(403).send({ error: 'INVALID_CREDENTIALS', message: 'Current password is wrong.' });
    }
    await userRepo.setPasswordHash?.(user.id, await hashPassword(next.data));
    sessionStore.revokeOthers(user.id, token);
    return reply.send({ success: true });
  });

  app.post('/logout', async (request: FastifyRequest, reply: FastifyReply) => {
    const token = extractToken(request);
    if (token) {
      sessionStore.revokeSession(token);
    }

    reply.clearCookie(COOKIE_NAME, {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
    return reply.status(200).send({ success: true });
  });

  app.get('/me', async (request: FastifyRequest, reply: FastifyReply) => {
    const token = extractToken(request);
    if (!token) {
      return reply.status(200).send({ user: null });
    }

    const session = sessionStore.getSession(token);
    if (!session) {
      return reply.status(200).send({ user: null });
    }

    const user = await userRepo.findById(session.userId);
    if (!user) {
      return reply.status(200).send({ user: null });
    }

    const ratingsList = await userRepo.getUserRatings(user.id);
    const categories = ['bullet', 'blitz', 'rapid', 'classical'] as const;
    const byCategory: Record<string, { fide: number; chesscom: number; lichess: number }> = {};

    for (const cat of categories) {
      byCategory[cat] = {
        fide: ratingsList.find((r) => r.system === 'fide' && r.category === cat)?.rating || 200,
        chesscom: ratingsList.find((r) => r.system === 'chess_com' && r.category === cat)?.rating || 200,
        lichess: ratingsList.find((r) => r.system === 'lichess' && r.category === cat)?.rating || 200,
      };
    }

    // Determine primary category (highest non-default FIDE rating, or blitz as standard default)
    let primaryCat: 'bullet' | 'blitz' | 'rapid' | 'classical' = 'blitz';
    let maxRating = -1;
    for (const cat of categories) {
      const r = byCategory[cat].fide;
      if (r !== 200 && r > maxRating) {
        maxRating = r;
        primaryCat = cat;
      }
    }

    const fide = byCategory[primaryCat].fide;
    const chesscom = byCategory[primaryCat].chesscom;
    const lichess = byCategory[primaryCat].lichess;

    return reply.status(200).send({
      user: {
        id: user.id,
        username: user.username,
        createdAt: user.createdAt,
        bio: user.bio || 'No bio',
        avatarUrl: user.avatarUrl || '',
        ratings: {
          fide,
          chesscom,
          lichess,
          primaryCategory: primaryCat,
          byCategory,
        },
      },
    });
  });
}

