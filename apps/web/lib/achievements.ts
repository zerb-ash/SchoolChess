import type { Progress } from './progress';
import type { GameFact } from './gameFacts';
import { TRAPS } from './traps';
import { DRILLS } from './drills';
import { CHALLENGES } from './challenges';
import { FAMILIES } from './families';
import { LINES } from './openings';

export interface Badge { id: string; category: string; name: string; desc: string; have: number; need: number }

export const CATEGORIES = ['Openings', 'Rated play', 'Puzzles', 'Tactics', 'Traps', 'Endgames', 'Challenges', 'Dedication'];
const MASTERY = 20;

// [theme, count, name]
const THEMES: [string, number, string][] = [
  ['mateIn1', 100, 'One Mover'], ['mateIn2', 75, 'Two Step'], ['mateIn3', 40, 'Three Deep'], ['mateIn4', 20, 'Fourth Move'], ['mateIn5', 10, 'Five Ahead'],
  ['backRankMate', 30, 'Eighth Rank'], ['smotheredMate', 15, "Philidor's Legacy"], ['arabianMate', 10, 'Arabian'], ['anastasiaMate', 10, 'Anastasia'], ['bodenMate', 10, 'Crossed Bishops'],
  ['fork', 50, 'Double Attack'], ['pin', 50, 'Pinned Down'], ['skewer', 30, 'Through and Through'], ['discoveredAttack', 30, 'Hidden Battery'], ['doubleCheck', 15, 'Two Checks'],
  ['hangingPiece', 50, 'Loose Pieces Drop'], ['trappedPiece', 25, 'No Way Out'], ['sacrifice', 40, 'Material Is Temporary'], ['deflection', 30, 'Look Away'], ['attraction', 25, 'Come Closer'],
  ['capturingDefender', 25, 'Undefended'], ['intermezzo', 20, 'Zwischenzug'], ['quietMove', 20, 'Quiet Strength'], ['defensiveMove', 30, 'Only Defence'], ['zugzwang', 15, 'Your Move'],
  ['xRayAttack', 10, 'X-Ray'], ['underPromotion', 5, 'Not a Queen'], ['pawnEndgame', 40, 'Opposition'], ['rookEndgame', 40, 'Seventh Rank'], ['queenEndgame', 20, 'Perpetual Motion'],
];
const THEME_UNIT: Record<string, string> = { mateIn1: 'mates in 1', mateIn2: 'mates in 2', mateIn3: 'mates in 3', mateIn4: 'mates in 4', mateIn5: 'mates in 5', backRankMate: 'back-rank mates', smotheredMate: 'smothered mates', arabianMate: 'Arabian mates', anastasiaMate: 'Anastasia mates', bodenMate: 'Boden mates', fork: 'forks', pin: 'pins', skewer: 'skewers', discoveredAttack: 'discovered attacks', doubleCheck: 'double checks', hangingPiece: 'hanging pieces', trappedPiece: 'trapped pieces', sacrifice: 'sacrifices', deflection: 'deflections', attraction: 'attractions', capturingDefender: 'defender removals', intermezzo: 'in-between moves', quietMove: 'quiet moves', defensiveMove: 'defensive moves', zugzwang: 'zugzwangs', xRayAttack: 'x-rays', underPromotion: 'underpromotions', pawnEndgame: 'pawn endings', rookEndgame: 'rook endings', queenEndgame: 'queen endings' };

/** Counts the feats in a player's rated games. */
function tally(facts: GameFact[]): Record<string, number> {
  const n: Record<string, number> = {};
  const add = (k: string) => { n[k] = (n[k] ?? 0) + 1; };
  for (const g of facts) {
    const won = g.outcome === 'win';
    add('rated');
    if (g.outcome === 'draw') add('draw');
    if (won) {
      add('win');
      if (g.mate) add('mate');
      if (g.color === 'b') add('black');
      if (g.plies <= 50) add('quick');
      if (g.plies >= 119) add('long');
      if (g.castleLong) add('castleLong');
      if (g.promo) add('promo');
    }
    FAMILIES.filter(f => f.side === g.color && f.uses(g.opening)).forEach(f => { add(`rated:${f.id}`); if (won) add(`won:${f.id}`); });
  }
  return n;
}

export function badges(p: Progress, puzzlesDone = 0, facts: GameFact[] = []): Badge[] {
  const out: Badge[] = [];
  const add = (category: string, id: string, name: string, desc: string, have: number, need: number) =>
    out.push({ id, category, name, desc, have: Math.min(have, need), need });
  const feats = tally(facts);
  const game = (k: string) => (k === 'bot' ? p.bot : feats[k] ?? 0);

  // Openings
  const trapNames = new Set(TRAPS.map(t => t.name));
  const openings = p.lines.filter(n => !trapNames.has(n)).length;
  ([[1, 'First Line'], [10, 'Repertoire'], [50, 'Well Read'], [150, 'Theoretician'], [500, 'Encyclopaedia']] as const).forEach(([n, name]) =>
    add('Openings', `open-${n}`, name, n === 1 ? 'Play any opening flawlessly' : `Play ${n} openings flawlessly`, openings, n));
  add('Openings', 'open-core', 'Foundations', 'Complete every Start Here opening', LINES.filter(l => p.lines.includes(l.name)).length, LINES.length);
  FAMILIES.forEach(f => {
    const runs = Object.entries(p.lineRuns).reduce((n, [name, c]) => n + (f.match.test(name) || (f.id === 'london' && name.includes('London')) ? c : 0), 0);
    add('Openings', `master-${f.id}`, `Mastered the ${f.name}`, `${MASTERY} flawless play-throughs`, runs, MASTERY);
  });

  // Rated play
  FAMILIES.forEach(f => {
    add('Rated play', `rated-${f.id}`, `${f.name} Debut`, `Play it as ${f.side === 'w' ? 'White' : 'Black'} in a rated game`, game(`rated:${f.id}`), 1);
    add('Rated play', `won-${f.id}`, `${f.name} Victory`, 'Win a rated game with it', game(`won:${f.id}`), 1);
  });
  ([
    ['rated', 1, 'On the Record', 'Finish a rated game'], ['rated', 25, 'Tournament Player', 'Finish 25 rated games'], ['rated', 100, 'Centurion', 'Finish 100 rated games'],
    ['win', 1, 'First Point', 'Win a rated game'], ['win', 25, 'Winning Habit', 'Win 25 rated games'], ['win', 100, 'Hundred Wins', 'Win 100 rated games'],
    ['mate', 1, 'Over the Board', 'Win by checkmate'], ['black', 10, 'Second Mover', 'Win 10 games with Black'], ['quick', 1, 'Miniature', 'Win in 25 moves or fewer'],
    ['long', 1, 'Marathon', 'Win a game of 60 moves or more'], ['castleLong', 1, 'Long Side', 'Castle queenside and win'], ['promo', 1, 'New Queen', 'Promote a pawn and win'],
    ['draw', 1, 'Honours Even', 'Draw a rated game'], ['bot', 1, 'Silicon Beaten', 'Beat a computer opponent'], ['bot', 20, 'Machine Breaker', 'Beat the computer 20 times'],
  ] as const).forEach(([k, n, name, desc]) => add('Rated play', `${k}-${n}`, name, desc, game(k), n));

  // Puzzles
  ([[1, 'First Solve'], [10, 'Ten Down'], [50, 'Sharp Eye'], [100, 'Tactician'], [500, 'Calculator'], [1000, 'Four Figures'], [2500, 'Relentless'], [5000, 'The Archive']] as const).forEach(([n, name]) =>
    add('Puzzles', `done-${n}`, name, `Complete ${n.toLocaleString()} ${n === 1 ? 'puzzle' : 'puzzles'}`, Math.max(puzzlesDone, p.puzzles, p.solved), n));
  ([['beginner', 50, 'Groundwork'], ['casual', 50, 'Steady Hand'], ['club', 50, 'Club Strength'], ['expert', 50, 'Expert Eye'], ['master', 25, 'Master Class'], ['grandmaster', 10, 'Giant Slayer']] as const).forEach(([band, n, name]) =>
    add('Puzzles', `band-${band}`, name, `${n} flawless ${band} puzzles`, p.bands[band] ?? 0, n));

  THEMES.forEach(([t, n, name]) => add('Tactics', `theme-${t}`, name, `Solve ${n} ${THEME_UNIT[t]} flawlessly`, p.themes[t] ?? 0, n));

  // Traps
  ([["Scholar's Mate", 'Four Moves'], ["Stop Scholar's Mate", 'Not Today'], ["Fool's Mate", 'Fastest Mate'], ["Legal's Mate", 'Queen Offer'], ['Fried Liver Attack', 'Fried Liver'], ['Stafford Gambit Trap', 'Stafford'], ['Siberian Trap', 'Siberia'], ['Fishing Pole Trap', 'Gone Fishing']] as const).forEach(([line, name]) =>
    add('Traps', `trap-${line}`, name, `Complete ${line}`, +p.lines.includes(line), 1));
  const mates = TRAPS.filter(t => t.moves.endsWith('#'));
  const doneMates = mates.filter(t => p.lines.includes(t.name)).length;
  const doneTraps = TRAPS.filter(t => p.lines.includes(t.name)).length;
  add('Traps', 'mates-5', 'Quick Finisher', 'Learn 5 quick mates', doneMates, 5);
  add('Traps', 'mates-all', 'Every Shortcut', 'Learn every quick mate', doneMates, mates.length);
  add('Traps', 'traps-10', 'Trapper', 'Learn 10 traps or mates', doneTraps, 10);
  add('Traps', 'traps-all', 'Nothing Gets Past', 'Learn every trap', doneTraps, TRAPS.length);

  // Endgames
  ([[1, 'Technique'], [5, 'Closer'], [15, 'Endgame Study'], [DRILLS.length, 'Endgame Professor']] as const).forEach(([n, name]) =>
    add('Endgames', `drill-${n}`, name, n === 1 ? 'Win an endgame drill' : `Complete ${n} endgame drills`, p.drills.length, n));
  ([['bishop-knight', 'Right Corner'], ['lucena', 'Bridge Builder'], ['philidor', 'Third Rank'], ['queen-vs-rook', 'Split Them Up'], ['reti', 'Diagonal King'], ['two-bishops', 'Bishop Pair'], ['wrong-bishop', 'Wrong Colour'], ['breakthrough', 'Breakthrough']] as const).forEach(([id, name]) =>
    add('Endgames', `drill-${id}`, name, DRILLS.find(d => d.id === id)!.name, +p.drills.includes(id), 1));

  // Challenges
  ['rush', 'blitz-rush', 'survival', 'iron', 'mate-sprint', 'mate-two', 'mating-net', 'back-rank', 'fork-frenzy', 'loose-pieces', 'sacrifices', 'quiet', 'endgame-marathon', 'rook-end', 'expert-10', 'gm-gauntlet'].forEach(id => {
    const c = CHALLENGES.find(x => x.id === id)!;
    add('Challenges', `ch-${id}`, `${c.name} ${c.target}`, `Score ${c.target} in ${c.name}`, p.challenges[id] ?? 0, c.target);
  });

  // Dedication
  ([[3, 'Warming Up'], [7, 'Full Week'], [14, 'Fortnight'], [30, 'Club Member'], [100, 'Fixture'], [365, 'Year Round']] as const).forEach(([n, name]) =>
    add('Dedication', `streak-${n}`, name, `Sign in ${n} days in a row`, p.best, n));
  add('Dedication', 'vision-20', 'Board Sense', 'Name 20 squares in 30 seconds', p.vision, 20);
  add('Dedication', 'vision-30', 'Blindfold Ready', 'Name 30 squares in 30 seconds', p.vision, 30);
  add('Dedication', 'xp-1000', 'Daily Work', 'Earn 1,000 XP from daily quests', p.xp, 1000);
  return out;
}
