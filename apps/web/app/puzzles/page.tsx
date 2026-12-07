'use client';
import { PageHeader } from '../../components/ui/PageHeader';
import React, { useCallback, useEffect, useState } from 'react';
import { Flame, Heart, Timer } from 'lucide-react';
import { Bone } from '../../components/ui/Skeleton';
import { PuzzlePlayer } from '../../components/trainers/PuzzlePlayer';
import { CHALLENGES, CHALLENGE_GROUPS, Challenge, challengeSet } from '../../lib/challenges';
import { BANDS, THEME_INFO, RawPuzzle, usePuzzleDb, dayNumber } from '../../lib/library';
import { doneIn, nextPuzzle, useDoneCount } from '../../lib/seen';
import { completeQuest, patchProgress, useProgress } from '../../lib/progress';

type Mode = 'daily' | 'train' | 'challenges';
type Rush = { c: Challenge; order: RawPuzzle[]; n: number; score: number; lives: number; left: number; over: boolean };

/** How much of the selected set is finished. */
function SetProgress({ pool }: { pool: RawPuzzle[] }) {
  const done = doneIn(pool);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-parchment-400 font-mono tabular-nums">{done.toLocaleString()} / {pool.length.toLocaleString()} in this set</span>
      <span className="h-1.5 rounded-full bg-wood-800 overflow-hidden"><span className="block h-full bg-brass-500" style={{ width: `${pool.length ? (done / pool.length) * 100 : 0}%` }} /></span>
    </div>
  );
}

export default function PuzzlesPage() {
  const db = usePuzzleDb();
  const progress = useProgress();
  const completed = useDoneCount();
  const [mode, setMode] = useState<Mode>('daily');
  const [band, setBand] = useState('casual');
  const [theme, setTheme] = useState('all');
  const [puzzle, setPuzzle] = useState<RawPuzzle | null>(null);
  const [rush, setRush] = useState<Rush | null>(null);

  useEffect(() => { if (new URLSearchParams(window.location.search).get('mode') === 'rush') setMode('challenges'); }, []);

  const pool = useCallback((bandId: string, themeId: string) => {
    if (!db) return [];
    const b = BANDS.find(x => x.id === bandId)!;
    const t = db.themes.indexOf(themeId);
    return db.puzzles.filter(p => p[2] >= b.min && p[2] <= b.max && (themeId === 'all' || p[3].includes(t)));
  }, [db]);
  const random = useCallback(() => {
    setPuzzle(nextPuzzle(pool(band, theme)));
  }, [pool, band, theme]);

  useEffect(() => {
    if (!db) return;
    if (mode === 'daily') { const list = pool('casual', 'all'); setPuzzle(list[dayNumber() % list.length]); }
    if (mode === 'train') random();
    if (mode !== 'challenges') setRush(null);
  }, [db, mode, pool, random]);

  const start = (c: Challenge) => setRush({ c, order: challengeSet(db!, c), n: 0, score: 0, lives: c.lives, left: c.seconds ?? 0, over: false });
  const ticking = !!rush && !rush.over;
  useEffect(() => {
    if (!ticking || !rush?.c.seconds) return;
    const t = setInterval(() => setRush(r => (r && !r.over ? { ...r, left: r.left - 1, over: r.left <= 1 } : r)), 1000);
    return () => clearInterval(t);
  }, [ticking]);
  useEffect(() => {
    if (!rush?.over) return;
    patchProgress(p => { p.challenges[rush.c.id] = Math.max(p.challenges[rush.c.id] ?? 0, rush.score); });
    if (rush.score > 0) completeQuest('train');
  }, [rush?.over]);

  const rushDone = (ok: boolean) => setTimeout(() => setRush(r => {
    if (!r || r.over) return r;
    const lives = r.lives - (ok ? 0 : 1), n = r.n + 1;
    return { ...r, lives, n, score: r.score + (ok ? 1 : 0), over: lives <= 0 || n >= r.order.length };
  }), 500);

  const done = (flawless: boolean) => {
    if (!flawless) return;
    completeQuest(mode === 'daily' ? 'puzzle' : 'train');
  };

  const filters = mode === 'train' && (
    <div className="card p-3 flex flex-col gap-2">
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {BANDS.map(b => <button key={b.id} onClick={() => setBand(b.id)} className={band === b.id ? 'chip-on' : 'chip-off'}>{b.label}</button>)}
      </div>
      <select value={theme} onChange={e => setTheme(e.target.value)} aria-label="Puzzle type" className="custom-input h-10 px-3 text-sm">
        <option value="all">All types</option>
        {db?.themes.map(t => <option key={t} value={t}>{THEME_INFO[t]?.[0] ?? t}</option>)}
      </select>
      <SetProgress pool={pool(band, theme)} />
    </div>
  );

  return (
    <div className="page">
      <PageHeader title="Puzzles" sub={<>
        <p className="font-mono tabular-nums text-parchment-300">{completed.toLocaleString()} / {(db?.puzzles.length ?? 0).toLocaleString()} puzzles</p>
        <p className="flex items-center gap-2"><Flame className="w-4 h-4 text-brass-400" />{progress.streak} day streak, {progress.solved.toLocaleString()} solved flawlessly</p>
      </>}>
        {([['daily', 'Daily'], ['train', 'Train'], ['challenges', 'Challenges']] as const).map(([m, label]) => (
          <button key={m} onClick={() => setMode(m)} className={mode === m ? 'chip-on' : 'chip-off'}>{label}</button>
        ))}
      </PageHeader>

      {!db ? <div role="status" aria-label="Loading puzzles" className="grid lg:grid-cols-[1.35fr_1fr] gap-5"><Bone className="aspect-square w-full max-w-[600px]" /><div className="flex flex-col gap-3"><Bone className="h-24" /><Bone className="h-24" /></div></div>
      : mode === 'challenges' ? (
        !rush || rush.over ? (
          <div className="flex flex-col gap-4">
            {rush && (
              <div className="card !border-brass-500 p-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="h2">{rush.c.name}: you solved {rush.score}</h2>
                <button className="btn-primary" onClick={() => start(rush.c)}>Play again</button>
              </div>
            )}
            {CHALLENGE_GROUPS.map(group => (
              <section key={group} className="flex flex-col gap-2">
                <h2 className="h2">{group}</h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {CHALLENGES.filter(c => c.group === group).map(c => (
                    <button key={c.id} onClick={() => start(c)} className="card card-hover p-4 text-left cursor-pointer flex flex-col gap-1 min-h-[8rem]">
                      <span className="h2">{c.name}</span>
                      <span className="text-xs text-parchment-400">{c.desc}</span>
                      <span className="text-xs font-mono text-brass-400 mt-auto">Best {progress.challenges[c.id] ?? 0} · goal {c.target}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <PuzzlePlayer key={rush.n} puzzle={rush.order[rush.n]} themes={db.themes} onDone={rushDone} rush header={
            <>
              <div className="flex items-center justify-between gap-2"><h2 className="h2">{rush.c.name}</h2><button className="chip-off" onClick={() => setRush(null)}>Quit</button></div>
              <div className="card px-4 h-16 flex items-center justify-between">
                <span className="font-serif text-3xl font-bold text-mint-300">{rush.score}</span>
                <span className="flex gap-1">{Array.from({ length: rush.c.lives }, (_, i) => <Heart key={i} className={`w-5 h-5 ${i < rush.lives ? 'text-salon-crimson fill-salon-crimson' : 'text-wood-700'}`} />)}</span>
                <span className="flex items-center gap-1.5 font-mono text-xl tabular-nums"><Timer className="w-4 h-4 text-brass-400" />{rush.c.seconds ? `${Math.floor(rush.left / 60)}:${String(rush.left % 60).padStart(2, '0')}` : `${rush.n + 1}/${rush.order.length}`}</span>
              </div>
            </>
          } />
        )
      ) : puzzle ? (
        <PuzzlePlayer key={mode + puzzle[0]} puzzle={puzzle} themes={db.themes} onDone={done} header={filters}
          onNext={mode === 'train' ? random : () => setMode('train')} />
      ) : (
        <div className="flex flex-col gap-3">{filters}<div className="card p-8 text-center text-parchment-400">No puzzles match. Try another difficulty or type.</div></div>
      )}
    </div>
  );
}
