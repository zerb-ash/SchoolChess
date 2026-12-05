import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewGame } from './classify.js';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../test/${f}`, import.meta.url), 'utf8'));

test('port reproduces the prototype review of the Opera Game move by move', () => {
  const r = reviewGame(load('opera-analysis.json'));
  const exp = load('opera-expected.json');
  assert.equal(r.moves.length, exp.moves.length);
  r.moves.forEach((m: any, i: number) => {
    assert.equal(m.cls, exp.moves[i].cls, `ply ${m.ply} ${m.san}`);
    assert.equal(m.loss, exp.moves[i].loss, `loss ply ${m.ply}`);
    assert.equal(m.text, exp.moves[i].text.replace(/\s+/g, " "), `text ply ${m.ply}`);
  });
  assert.deepEqual(r.summary, exp.summary);
  assert.deepEqual(r.opening, exp.opening);
});

test('Qb8+ is brilliant and Rd8# is best', () => {
  const r = reviewGame(load('opera-analysis.json'));
  assert.equal(r.moves[30].san, 'Qb8+');
  assert.equal(r.moves[30].cls, 'brilliant');
  assert.match(r.moves[32].san, /#$/);
  assert.equal(r.moves[32].evalAfter, '#');
});

test('opponent voice never says "you" about the mover', () => {
  const r = reviewGame(load('opera-analysis.json'));
  const bad = r.moves.find((m) => m.cls === 'mistake');
  assert.ok(bad);
  assert.match(bad!.text, /Your winning chances/);
  assert.match(bad!.textOpp, /Their winning chances/);
});

test('book can be switched off', () => {
  const r = reviewGame(load('opera-analysis.json'), { book: false });
  assert.equal(r.moves.filter((m) => m.cls === 'book').length, 0);
});
