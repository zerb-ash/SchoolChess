// Generates mate-in-1 / mate-in-2 puzzles, each with exactly one solving first move.
import { Chess } from 'chess.js';
import { writeFileSync } from 'fs';

let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function pick(g) {
  const ms = g.moves({ verbose: true });
  // greedy-ish play: avoid hanging pieces, prefer captures, so positions look like real games
  const scored = ms.map(m => {
    let s = rnd() * 2 + (m.captured ? VAL[m.captured] : 0) + (m.san.includes('+') ? 0.6 : 0) + ('nb'.includes(m.piece) ? 0.3 : 0);
    g.move(m);
    if (g.moves({ verbose: true }).some(r => r.to === m.to)) s -= VAL[m.piece] * 0.8;
    g.undo();
    return [s, m];
  });
  return scored.sort((a, b) => b[0] - a[0])[0][1];
}
// _moves/_makeMove are chess.js internals: far faster than building SAN for every move
const isMate = g => g._isKingAttacked(g.turn()) && g._moves().length === 0;
function matesFast(g) { return g._moves().filter(m => { g._makeMove(m); const ok = isMate(g); g._undoMove(); return ok; }); }
const mates1 = g => (matesFast(g).length ? g.moves().filter(m => m.endsWith('#')) : []);
function mates2(g) {
  const out = [];
  for (const m of g._moves()) {
    g._makeMove(m);
    const replies = g._moves();
    const forced = replies.length > 0 && replies.every(r => { g._makeMove(r); const ok = matesFast(g).length > 0; g._undoMove(); return ok; });
    g._undoMove();
    if (forced) out.push({ san: g._moveToSan(m, g._moves()) });
    if (out.length > 1) break;
  }
  return out;
}

const one = [], two = [];
for (let n = 0; (one.length < 60 || two.length < 24) && n < 4000; n++) {
  if (n % 10 === 0) { writeFileSync(new URL('../lib/puzzles.json', import.meta.url), JSON.stringify([...one, ...two])); console.log(n, one.length, two.length); }
  const g = new Chess();
  for (let ply = 0; ply < 90 && !g.isGameOver(); ply++) {
    if (ply > 16) {
      const m1 = mates1(g);
      if (m1.length === 1 && one.length < 60) { one.push({ fen: g.fen(), moves: [g.move(m1[0]).lan], mate: 1 }); break; }
      if (!m1.length && two.length < 24 && g.moves().some(m => m.includes('+'))) {
        const m2 = mates2(g);
        if (m2.length === 1) {
          const fen = g.fen();
          const first = g.move(m2[0].san);
          const reply = g.move(g.moves()[0]);
          const last = g.move(mates1(g)[0]);
          two.push({ fen, moves: [first.lan, reply.lan, last.lan], mate: 2 });
          break;
        }
      }
    }
    g.move(pick(g));
  }
}
writeFileSync(new URL('../lib/puzzles.json', import.meta.url), JSON.stringify([...one, ...two]));
console.log(one.length, 'mate-in-1,', two.length, 'mate-in-2');
