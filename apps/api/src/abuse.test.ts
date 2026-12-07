// Things a hostile or careless client can do. Each test names the attack.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildServer } from './server.js';
import { InMemoryUserRepository } from './auth/user-repository.js';

const PASSWORD = 'testPassword123!';
async function setup() {
  const repo = new InMemoryUserRepository(':memory:');
  const app = buildServer(repo);
  const register = (username: string) => app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { username, password: PASSWORD } });
  const make = async (u: string) => JSON.parse((await register(u)).body);
  return { app, repo, register, alice: await make('alicea'), bob: await make('bobbb') };
}
const bearer = (u: { token: string }) => ({ authorization: `Bearer ${u.token}` });

test('two simultaneous registrations cannot both take a name', async () => {
  const { register } = await setup();
  const codes = (await Promise.all([register('racer'), register('racer')])).map((r) => r.statusCode).sort();
  assert.deepEqual(codes, [201, 409]);
});

test('route words cannot be taken as usernames', async () => {
  const { register } = await setup();
  assert.equal((await register('search')).statusCode, 409);
});

test('a foreign site cannot read data with the cookie', async () => {
  const { app, alice } = await setup();
  const me = (origin: string) => app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { origin }, cookies: { schoolchess_session: alice.token } });
  assert.equal(JSON.parse((await me('https://evil.example')).body).user, null);
  assert.equal(JSON.parse((await me('https://xchess-vb.vercel.app')).body).user.username, 'alicea');
});

test('silly time controls are refused', async () => {
  const { app, alice } = await setup();
  for (const timeControl of ['999999+0', '0+0', 'abc', '5+999']) {
    const res = await app.inject({ method: 'POST', url: '/api/v1/matchmaking/join', headers: bearer(alice), payload: { userId: alice.id, username: 'alicea', timeControl } });
    assert.equal(res.statusCode, 400, timeControl);
  }
});

test('you cannot accept your own challenge', async () => {
  const { app, alice } = await setup();
  const created = await app.inject({ method: 'POST', url: '/api/v1/challenges', headers: bearer(alice), payload: { creatorId: alice.id } });
  const { token } = JSON.parse(created.body).challenge;
  const res = await app.inject({ method: 'POST', url: `/api/v1/challenges/${token}/accept`, headers: bearer(alice), payload: { userId: alice.id } });
  assert.equal(res.statusCode, 400);
});

test('refreshing a profile does not inflate its views', async () => {
  const { app } = await setup();
  let views = 0;
  for (let i = 0; i < 20; i++) {
    views = JSON.parse((await app.inject({ method: 'POST', url: '/api/v1/users/alicea/view', headers: { 'x-forwarded-for': '203.0.113.5' } })).body).views;
  }
  assert.equal(views, 1);
});

test('passwords can be changed, and other sessions end', async () => {
  const { app, alice } = await setup();
  const other = JSON.parse((await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { username: 'alicea', password: PASSWORD } })).body);
  const change = (currentPassword: string) => app.inject({ method: 'POST', url: '/api/v1/auth/password', headers: bearer(alice), payload: { currentPassword, newPassword: 'anotherPass456!' } });
  assert.equal((await change('wrongPassword1!')).statusCode, 403);
  assert.equal((await change(PASSWORD)).statusCode, 200);
  const me = async (t: string) => JSON.parse((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${t}` } })).body).user;
  assert.equal(await me(other.token), null);
  assert.ok(await me(alice.token));
});

test('a damaged data file stops the server instead of being overwritten', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'xc-')), 'db.json');
  fs.writeFileSync(file, '{"users":[{"id":');
  assert.throws(() => new InMemoryUserRepository(file));
  assert.equal(fs.readFileSync(file, 'utf8'), '{"users":[{"id":');
});

test('accomplishments: only your own, cleaned, merged and public', async () => {
  const { app, alice, bob } = await setup();
  const put = (headers: Record<string, string>, payload: unknown) => app.inject({ method: 'PUT', url: '/api/v1/progress', headers, payload: payload as object });
  assert.equal((await put({}, { solved: 5 })).statusCode, 401);
  await put(bearer(alice), { solved: 5, lines: ['Italian Game'], drills: ['rook'], themes: { fork: 3 } });
  await put(bearer(alice), { solved: 2, lines: ['Ruy Lopez', 7, 'x'.repeat(500)], best: 99999, vision: -4, puzzles: 1e12, themes: { __proto__: 1, fork: 'lots' }, passwordHash: 'x' });
  const body = (await app.inject({ method: 'GET', url: '/api/v1/users/alicea' })).body;
  const { progress } = JSON.parse(body);
  assert.equal(progress.solved, 5);
  assert.deepEqual(progress.lines.sort(), ['Italian Game', 'Ruy Lopez']);
  assert.equal(progress.themes.fork, 3);
  assert.ok(progress.best <= 31 && progress.vision === 0 && progress.puzzles <= 60000);
  assert.ok(!body.includes('passwordHash'));
  assert.equal(JSON.parse((await app.inject({ method: 'GET', url: '/api/v1/users/bobbb' })).body).progress.solved, 0);
  assert.ok(bob);
});

test('rated-game accomplishments come from the server record, not the client', async () => {
  const { app, alice, bob } = await setup();
  const finish = (gameId: string, rated: boolean) => app.inject({ method: 'POST', url: '/api/v1/games/finish', payload: { gameId, whiteUserId: alice.id, blackUserId: bob.id, result: '0-1', termination: 'resignation', moves: ['e4', 'c6', 'd4', 'd5'], movesCount: 4, rated } });
  await finish('g1', true);
  await finish('g2', false);
  await finish('g1', true); // replayed report
  const out = JSON.parse((await app.inject({ method: 'GET', url: '/api/v1/users/bobbb' })).body);
  assert.equal(out.gameFacts.length, 1);
  assert.deepEqual(out.gameFacts[0].color, 'b');
  assert.equal(out.gameFacts[0].outcome, 'win');
  const board = JSON.parse((await app.inject({ method: 'GET', url: '/api/v1/leaderboards' })).body);
  assert.equal(board.entries.find((e: any) => e.username === 'alicea').games, 2);
});

test('a classroom behind one address can sign up and sign in', async () => {
  const { app } = await setup();
  const from = { 'x-forwarded-for': '198.51.100.7' };
  for (let i = 0; i < 30; i++) {
    const payload = { username: `pupil${i}`, password: PASSWORD };
    assert.equal((await app.inject({ method: 'POST', url: '/api/v1/auth/register', headers: from, payload })).statusCode, 201);
    assert.equal((await app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: from, payload })).statusCode, 200);
  }
});

test('an accepted challenge survives other people creating challenges', async () => {
  const { app, alice, bob } = await setup();
  const create = (u: { id: string; token: string }) => app.inject({ method: 'POST', url: '/api/v1/challenges', headers: bearer(u), payload: { creatorId: u.id } });
  const { token } = JSON.parse((await create(alice)).body).challenge;
  await app.inject({ method: 'POST', url: `/api/v1/challenges/${token}/accept`, headers: bearer(bob), payload: { userId: bob.id } });
  await create(bob);
  const seen = JSON.parse((await app.inject({ method: 'GET', url: `/api/v1/challenges/${token}` })).body).challenge;
  assert.ok(seen.gameId);
});

test('games with no moves are not results', async () => {
  const { app, alice, bob } = await setup();
  const res = await app.inject({ method: 'POST', url: '/api/v1/games/finish', payload: { gameId: 'empty', whiteUserId: alice.id, blackUserId: bob.id, result: '0-1', termination: 'timeout', moves: [], movesCount: 0, rated: true } });
  assert.equal(JSON.parse(res.body).rated, false);
  assert.equal(JSON.parse((await app.inject({ method: 'GET', url: '/api/v1/users/alicea' })).body).games.length, 0);
});
