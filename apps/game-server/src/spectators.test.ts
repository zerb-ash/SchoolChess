import test from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom, MAX_SPECTATORS } from './rooms/room.js';

const fakeSocket = () => ({ readyState: 1, send() {}, close() {} }) as any;
const mkRoom = () =>
  new GameRoom({
    gameId: 'g1',
    white: { id: 'w1', username: 'white', rating: 1500 },
    black: { id: 'b1', username: 'black', rating: 1500 },
    baseTimeSeconds: 300,
    incrementSeconds: 0,
    rated: true,
  });

test('a game carries at most 10 spectators and players never count against them', () => {
  const room = mkRoom();
  const socks = Array.from({ length: MAX_SPECTATORS }, () => fakeSocket());
  socks.forEach((s, i) => assert.equal(room.addSocket(s, `guest_${i}`), true));
  assert.equal(room.spectatorCount(), MAX_SPECTATORS);
  assert.equal(room.addSocket(fakeSocket(), 'guest_extra'), false, 'the 11th is refused');
  assert.equal(room.addSocket(fakeSocket(), 'w1'), true, 'a player still gets in');
  assert.equal(room.spectatorCount(), MAX_SPECTATORS);
  room.destroy();
});

test('a spectator leaving frees the seat at once', () => {
  const room = mkRoom();
  const socks = Array.from({ length: MAX_SPECTATORS }, () => fakeSocket());
  socks.forEach((s, i) => room.addSocket(s, `guest_${i}`));
  room.removeSocket(socks[3]);
  assert.equal(room.spectatorCount(), MAX_SPECTATORS - 1);
  assert.equal(room.addSocket(fakeSocket(), 'guest_new'), true);
  room.destroy();
});

test('the public summary exposes no user ids', () => {
  const room = mkRoom();
  const s = room.getLiveSummary() as any;
  assert.equal(s.white.id, undefined);
  assert.equal(s.black.id, undefined);
  assert.equal(s.white.username, 'white');
  room.destroy();
});

test('a watcher signed in as a player is counted as a spectator and is not the player', () => {
  const room = mkRoom();
  const phone = fakeSocket();
  assert.equal(room.addSocket(phone, 'w1', true), true);
  assert.equal(room.spectatorCount(), 1);
  assert.equal(room.isWhiteConnected(), false, 'watching does not seat the player');
  const pc = fakeSocket();
  room.addSocket(pc, 'w1');
  assert.equal(room.isWhiteConnected(), true);
  room.removeSocket(pc);
  assert.equal(room.isWhiteConnected(), false, 'the watching tab does not keep the player present');
  assert.equal(room.spectatorCount(), 1);
  room.destroy();
});
