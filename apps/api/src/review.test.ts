import test from 'node:test';
import assert from 'node:assert/strict';
import { ReviewService } from './review/service.js';
import { prepare } from './review/analyzer.js';

test('validate accepts legal games and rejects illegal / empty / too long', () => {
  assert.equal(ReviewService.validate(['e4', 'e5', 'Nf3']), null);
  assert.match(ReviewService.validate(['e4', 'e4'])!, /illegal/);
  assert.match(ReviewService.validate([])!, /No moves/);
  assert.match(ReviewService.validate(Array(151).fill('Nf3'))!, /longer than/);
});

test('job ids are per user, analysis keys are shared', () => {
  const m = ['e4', 'e5'];
  assert.notEqual(ReviewService.jobId('a', m), ReviewService.jobId('b', m));
  assert.equal(ReviewService.analysisKey(m), ReviewService.analysisKey([...m]));
  assert.notEqual(ReviewService.analysisKey(m), ReviewService.analysisKey(['e4', 'c5']));
});

test('prepare builds n+1 positions and flags game over', () => {
  const p = prepare(['f3', 'e5', 'g4', 'Qh4#']);
  assert.equal(p.positions.length, 5);
  assert.equal(p.over[4], true);
  assert.equal(p.moves[3].uci, 'd8h4');
});
