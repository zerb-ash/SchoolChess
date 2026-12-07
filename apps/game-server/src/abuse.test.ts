// Hostile websocket clients. Runs a real server on a free port, with no API behind it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { buildGameServer } from './server.js';
import { roomManager } from './rooms/room-manager.js';

process.env.API_URL = 'http://127.0.0.1:9';

async function setup() {
  const app = buildGameServer();
  await app.listen({ port: 0, host: '127.0.0.1' });
  const port = (app.server.address() as { port: number }).port;
  const connect = async (id: string, key: string, gameId: string) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/game?userId=${id}&username=Guest`, ['xchess', `g.${key}`]);
    const seen: any[] = [];
    ws.on('message', (d) => seen.push(JSON.parse(d.toString())));
    await new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });
    ws.send(JSON.stringify({ type: 'game:join', payload: { gameId } }));
    await new Promise((r) => setTimeout(r, 120));
    return { ws, seen };
  };
  const room = (gameId: string) => roomManager.getOrCreateRoom({ gameId, white: { id: 'guest_w', username: 'Guest W', rating: 200 }, black: { id: 'guest_b', username: 'Guest B', rating: 200 }, baseTimeSeconds: 300, incrementSeconds: 0, rated: false })!;
  const move = (ws: WebSocket, gameId: string, from: string, to: string, n: number) =>
    ws.send(JSON.stringify({ type: 'game:move', payload: { gameId, from, to, expectedMoveNumber: n, idempotencyKey: `${from}${to}${n}${Math.random()}` } }));
  const close = async () => { roomManager.getAllRawRooms().forEach((r) => roomManager.removeRoom(r.gameId)); await app.close(); };
  return { connect, room, move, close };
}
const wait = () => new Promise((r) => setTimeout(r, 120));

test('joining a made-up game id creates nothing', async () => {
  const { connect, close } = await setup();
  const a = await connect('guest_x', 'keyx', 'game_invented');
  assert.equal(roomManager.getRoom('game_invented'), null);
  a.ws.close(); await close();
});

test('an outsider cannot void a game when a player disconnects', async () => {
  const { connect, room, close } = await setup();
  const r = room('game_void');
  const w = await connect('guest_w', 'kw', 'game_void');
  const b = await connect('guest_b', 'kb', 'game_void');
  b.ws.close(); await wait();
  const x = await connect('guest_spy', 'ks', 'game_void');
  assert.equal(r.getStatus(), 'active');
  w.ws.close(); x.ws.close(); await close();
});

test('knowing a guest id is not enough to take the seat', async () => {
  const { connect, room, move, close } = await setup();
  room('game_seat');
  const w = await connect('guest_w', 'real-key', 'game_seat');
  const thief = await connect('guest_w', 'stolen', 'game_seat');
  move(thief.ws, 'game_seat', 'e2', 'e4', 0); await wait();
  assert.ok(!thief.seen.some((m) => m.type === 'game:move_applied'));
  move(w.ws, 'game_seat', 'd2', 'd4', 0); await wait();
  assert.ok(w.seen.some((m) => m.type === 'game:move_applied' && m.payload.move.san === 'd4'));
  w.ws.close(); thief.ws.close(); await close();
});

test('closing a second tab does not count as disconnecting', async () => {
  const { connect, room, close } = await setup();
  const r = room('game_tabs');
  const one = await connect('guest_w', 'kw', 'game_tabs');
  const two = await connect('guest_w', 'kw', 'game_tabs');
  two.ws.close(); await wait();
  assert.equal(r.isWhiteConnected(), true);
  one.ws.close(); await close();
});

test('junk frames do not hurt the server', async () => {
  const { connect, room, close } = await setup();
  const r = room('game_junk');
  const w = await connect('guest_w', 'kw', 'game_junk');
  for (const junk of ['null', '[]', '{', '{"type":"game:move"}', '{"type":"game:move","payload":null}', '"x"']) w.ws.send(junk);
  await wait();
  assert.equal(r.getStatus(), 'active');
  w.ws.close(); await close();
});

test('a game nobody turns up to is called off', async () => {
  const { room, close } = await setup();
  const r = room('game_noshow');
  r.expectPlayers(50);
  await wait();
  assert.equal(r.getStatus(), 'aborted');
  await close();
});
