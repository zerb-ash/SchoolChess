import fastify from 'fastify';
import websocket from '@fastify/websocket';
import cors from '@fastify/cors';
import url from 'node:url';
import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import { roomManager } from './rooms/room-manager.js';
import { MoveSubmissionSchema, DrawActionSchema, ResignSchema, GameJoinSchema } from '@schoolchess/shared-types';

/** Asks the API who owns a session token. */
async function verifyToken(token: string): Promise<{ id: string; username: string } | null> {
  if (!token) return null;
  try {
    const res = await fetch(`${process.env.API_URL || 'http://localhost:4000'}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? (((await res.json()) as any).user ?? null) : null;
  } catch {
    return null;
  }
}

/** nginx connects from loopback too, but always adds X-Forwarded-For. */
const isInternal = (req: { socket: { remoteAddress?: string }; headers: Record<string, unknown> }) =>
  ['127.0.0.1', '::1', '::ffff:127.0.0.1', ''].includes(req.socket.remoteAddress ?? '') && !req.headers['x-forwarded-for'];

export function buildGameServer() {
  const app = fastify({
    bodyLimit: 16384,
  });

  app.addHook('onRequest', async (req, reply) => {
    if (req.url.startsWith('/internal/') && !isInternal(req)) return reply.code(403).send({ error: 'FORBIDDEN' });
  });

  app.register(cors, { origin: true });
  app.register(websocket, {
    options: {
      maxPayload: 4096, // 4 KB hard frame cap
      // credentials arrive as extra subprotocols (never in the URL, which gets logged); echo only ours
      handleProtocols: (protocols: Set<string>) => (protocols.has('xchess') ? 'xchess' : false),
    },
  });

  app.get('/health', async () => {
    return { status: 'ok', activeRooms: roomManager.getActiveCount(), uptime: process.uptime() };
  });

  app.get('/internal/rooms', async () => {
    return { rooms: roomManager.getAllRooms() };
  });

  app.get('/internal/live', async () => ({ games: roomManager.getLiveGames() }));

  app.post('/internal/rooms/create', async (req, reply) => {
    const body = req.body as {
      gameId: string;
      white: { id: string; username: string; rating?: number; key?: string };
      black: { id: string; username: string; rating?: number; key?: string };
      timeControl?: string;
      rated?: boolean;
    };
    if (!body?.gameId || !body?.white || !body?.black) {
      return reply.code(400).send({ error: 'INVALID_PAYLOAD' });
    }

    const tc = body.timeControl || '5+0';
    const [baseStr, incStr] = tc.split('+');
    const baseTimeSeconds = (parseInt(baseStr, 10) || 5) * 60;
    const incrementSeconds = parseInt(incStr, 10) || 0;

    const room = roomManager.getOrCreateRoom({
      gameId: body.gameId,
      white: {
        id: body.white.id,
        username: body.white.username,
        rating: body.white.rating || 200,
      },
      black: {
        id: body.black.id,
        username: body.black.username,
        rating: body.black.rating || 200,
      },
      baseTimeSeconds,
      incrementSeconds,
      rated: body.rated ?? true,
      timeControl: tc,
    });
    for (const p of [body.white, body.black]) if (p.key) room?.claimGuest(p.id, p.key);
    room?.expectPlayers();

    return reply.send({ success: true, gameId: body.gameId });
  });

  app.post('/internal/rooms/:gameId/terminate', async (req, reply) => {
    const { gameId } = req.params as { gameId: string };
    let room = roomManager.getRoom(gameId);
    if (!room) {
      for (const r of roomManager.getAllRawRooms()) {
        if (r.gameId === gameId) {
          room = r;
          break;
        }
      }
    }
    if (!room) {
      roomManager.markCompleted(gameId, '1/2-1/2', 'aborted');
      return reply.send({ success: true, message: 'Room was already closed or completed' });
    }
    room.forceTerminate();
    roomManager.markCompleted(room.gameId, '1/2-1/2', 'aborted');
    roomManager.removeRoom(room.gameId);
    return reply.send({ success: true, message: `Game ${room.gameId} terminated successfully.` });
  });

  const handleWs = (socket: WebSocket, req: any) => {
    // a leader tab can carry more than one game on one connection
    const joined = new Set<string>();
    const joinedRoom = (gameId: string) => (joined.has(gameId) ? roomManager.getRoom(gameId) : null);
    const parsedUrl = new URL(req.url || '', 'http://localhost');
    // Never trust an id from the URL unless it is a guest id. Accounts must prove it with their token.
    const claimedId = parsedUrl.searchParams.get('userId') || '';
    const claimedName = parsedUrl.searchParams.get('username') || '';
    let authenticatedUserId = claimedId.startsWith('guest_') ? claimedId.slice(0, 60) : `guest_${randomUUID().slice(0, 12)}`;
    let authenticatedUsername = claimedName.startsWith('Guest') ? claimedName.slice(0, 30) : 'Guest';
    const offered = String(req.headers['sec-websocket-protocol'] || '').split(',').map((p) => p.trim());
    const credential = (prefix: string) => offered.find((p) => p.startsWith(prefix))?.slice(prefix.length) || '';
    const guestKey = credential('g.');
    const identified = verifyToken(credential('t.')).then((user) => {
      if (user) { authenticatedUserId = user.id; authenticatedUsername = user.username; }
    });
    let queue: Promise<unknown> = identified;
    let messageCountInWindow = 0;
    let windowStart = Date.now();

    const handleMessage = (rawData: { toString(): string }) => {
        const now = Date.now();
        if (now - windowStart > 1000) {
          windowStart = now;
          messageCountInWindow = 0;
        }
        messageCountInWindow += 1;

        if (messageCountInWindow > 20) {
          socket.close(4429, 'RATE_LIMIT_EXCEEDED');
          return;
        }

        try {
          const msg = JSON.parse(rawData.toString());

          switch (msg.type) {
            case 'game:join':
            case 'game:watch': {
              const asWatcher = msg.type === 'game:watch';
              const parse = GameJoinSchema.safeParse(msg.payload);
              if (!parse.success) return;
              const { gameId } = parse.data;
              // 1. If game has already completed, immediately notify client and close
              if (roomManager.isCompleted(gameId)) {
                const info = roomManager.getCompletedInfo(gameId);
                socket.send(
                  JSON.stringify({
                    type: 'game:over',
                    payload: {
                      gameId,
                      result: info?.result || '1/2-1/2',
                      termination: info?.termination || 'abandoned',
                      completed: true,
                    },
                  })
                );
                socket.close(1000, 'GAME_ALREADY_COMPLETED');
                return;
              }

              // rooms are only made by matchmaking and challenges, never by a client naming one
              const room = roomManager.getRoom(gameId);
              if (!room || room.getStatus() !== 'active') {
                socket.send(JSON.stringify({ type: 'game:over', payload: { gameId, result: '*', termination: 'aborted', completed: true } }));
                socket.close(1000, 'GAME_NOT_FOUND');
                return;
              }

              // a guest seat belongs to whoever first used it, proven by a secret only they hold
              if (!asWatcher && authenticatedUserId.startsWith('guest_') && !room.claimGuest(authenticatedUserId, guestKey)) {
                authenticatedUserId = `guest_${randomUUID().slice(0, 12)}`;
              }
              if (joined.size >= 5 && !joined.has(gameId)) return;
              if (!room.addSocket(socket, authenticatedUserId, asWatcher)) socket.close(1013, 'ROOM_FULL');
              else joined.add(gameId);
              break;
            }

            case 'game:move': {
              const parse = MoveSubmissionSchema.safeParse(msg.payload);
              if (!parse.success) return;

              const room = joinedRoom(parse.data.gameId);
              if (room) {
                room.applyMove(authenticatedUserId, parse.data, socket);
              }
              break;
            }

            case 'game:draw_action': {
              const parse = DrawActionSchema.safeParse(msg.payload);
              if (!parse.success) return;

              const room = joinedRoom(parse.data.gameId);
              if (room && !room.isWatcher(socket)) {
                room.handleDrawAction(authenticatedUserId, parse.data.action);
              }
              break;
            }

            case 'game:resign': {
              const parse = ResignSchema.safeParse(msg.payload);
              if (!parse.success) return;

              const room = joinedRoom(parse.data.gameId);
              if (room && !room.isWatcher(socket)) {
                room.handleResign(authenticatedUserId);
              }
              break;
            }

            case 'client:ping': {
              socket.send(JSON.stringify({ type: 'server:pong', payload: { t: Date.now() } }));
              break;
            }
          }
        } catch {
          // Drop invalid frames safely
        }
      };
      // handle frames in order, after the identity check has finished
      socket.on('message', (rawData) => { queue = queue.then(() => handleMessage(rawData)); });

      socket.on('close', () => { queue = queue.then(() => {
        for (const gameId of joined) roomManager.getRoom(gameId)?.removeSocket(socket);
      }); });
  };

  app.register(async (wsScope) => {
    wsScope.get('/ws/game', { websocket: true }, handleWs);
    wsScope.get('/ws', { websocket: true }, handleWs);
    wsScope.get('/', { websocket: true }, handleWs);
  });

  return app;
}

const isMainModule =
  process.env.pm_id !== undefined ||
  process.env.START_SERVER === 'true' ||
  Boolean(process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href);

if (isMainModule) {
  const app = buildGameServer();
  const port = parseInt(process.env.PORT || '4001', 10);
  app.listen({ port, host: '0.0.0.0' }, (err, address) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    console.log(`SchoolChess Game WebSocket Server running on ${address}`);
  });
}

