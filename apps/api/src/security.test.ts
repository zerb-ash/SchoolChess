import test from 'node:test';
import assert from 'node:assert/strict';
import { buildServer } from './server.js';
import { InMemoryUserRepository } from './auth/user-repository.js';

const viaProxy = { 'x-forwarded-for': '203.0.113.9' };

async function setup() {
  const app = buildServer(new InMemoryUserRepository(':memory:'));
  const make = async (username: string) =>
    JSON.parse((await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { username, password: 'testPassword123!' } })).body);
  return { app, alice: await make('alicesec'), bob: await make('bobsec') };
}
const bearer = (u: { token: string }) => ({ authorization: `Bearer ${u.token}` });

test('profile edits need the owner and never expose the password hash', async () => {
  const { app, alice, bob } = await setup();
  const put = (headers: Record<string, string>) => app.inject({ method: 'PUT', url: '/api/v1/users/alicesec', headers, payload: { bio: 'hi' } });
  assert.equal((await put({})).statusCode, 401);
  assert.equal((await put(bearer(bob))).statusCode, 403);
  const ok = await put(bearer(alice));
  assert.equal(ok.statusCode, 200);
  assert.ok(!ok.body.includes('passwordHash') && !ok.body.includes('argon2'));
});

test('a cookie alone cannot change anything', async () => {
  const { app, alice } = await setup();
  const res = await app.inject({ method: 'PUT', url: '/api/v1/users/alicesec', cookies: { schoolchess_session: alice.token }, payload: { bio: 'csrf' } });
  assert.equal(res.statusCode, 401);
});

test('game results cannot be posted from outside', async () => {
  const { app, alice, bob } = await setup();
  const res = await app.inject({
    method: 'POST', url: '/api/v1/games/finish', headers: viaProxy,
    payload: { gameId: 'x', whiteUserId: alice.id, blackUserId: bob.id, result: '1-0', termination: 'checkmate' },
  });
  assert.equal(res.statusCode, 403);
});

test('nobody can queue or challenge as another player', async () => {
  const { app, alice, bob } = await setup();
  const join = await app.inject({ method: 'POST', url: '/api/v1/matchmaking/join', headers: bearer(bob), payload: { userId: alice.id, username: 'alicesec' } });
  assert.equal(join.statusCode, 403);
  const status = await app.inject({ method: 'GET', url: `/api/v1/matchmaking/status?userId=${alice.id}` });
  assert.equal(status.statusCode, 401);
  const challenge = await app.inject({ method: 'POST', url: '/api/v1/challenges', payload: { creatorId: alice.id, creatorUsername: 'alicesec' } });
  assert.equal(challenge.statusCode, 401);
});

test('the admin name cannot be registered and logins are limited', async () => {
  const { app } = await setup();
  const reg = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { username: 'Admin', password: 'testPassword123!' } });
  assert.equal(reg.statusCode, 409);
  let last = 0;
  for (let i = 0; i < 12; i++) {
    last = (await app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: viaProxy, payload: { username: 'alicesec', password: 'wrongPassword1!' } })).statusCode;
  }
  assert.equal(last, 429);
});
