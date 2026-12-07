'use client';
import { PageHeader } from '../../components/ui/PageHeader';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, Search } from 'lucide-react';
import { LINES } from '../../lib/openings';
import { BOARD_WRAP } from '../../components/trainers/TrainerBoard';
import { OpeningLesson, Lesson } from '../../components/trainers/OpeningLesson';
import { PuzzlePlayer } from '../../components/trainers/PuzzlePlayer';
import { CardGrid } from '../../components/ui/Skeleton';
import { useOpenings, usePuzzleDb, THEME_INFO, isEndgame, BANDS, RawPuzzle, byTheme } from '../../lib/library';
import { doneIn, nextPuzzle, useDoneCount } from '../../lib/seen';
import { completeQuest, patchProgress, useProgress } from '../../lib/progress';
import { TRAPS } from '../../lib/traps';
import { DRILLS, Drill } from '../../lib/drills';
import { EndgameDrill } from '../../components/trainers/EndgameDrill';

const FILES = 'abcdefgh';
const randomSquare = () => FILES[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8));

function Vision() {
  const progress = useProgress();
  const [target, setTarget] = useState('e4');
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(0);
  const [flash, setFlash] = useState<{ sq: string; ok: boolean } | null>(null);
  const [side, setSide] = useState<'w' | 'b'>('w');
  const scoreRef = useRef(0);
  const running = left > 0;

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => {
      setLeft(left - 1);
      if (left === 1) {
        patchProgress(p => { p.vision = Math.max(p.vision, scoreRef.current); });
        if (scoreRef.current >= 5) completeQuest('train');
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [left]);

  const start = () => { scoreRef.current = 0; setScore(0); setTarget(randomSquare()); setFlash(null); setLeft(30); };
  const tap = (sq: string) => {
    if (!running) return;
    const ok = sq === target;
    setFlash({ sq, ok });
    if (ok) { scoreRef.current += 1; setScore(scoreRef.current); setTarget(randomSquare()); }
  };

  return (
    <div className="flex flex-col-reverse lg:flex-row gap-5 lg:items-start">
      <div className={BOARD_WRAP}>
        <div className="grid grid-cols-8 grid-rows-8 w-full aspect-square board-border">
          {Array.from({ length: 64 }, (_, i) => {
            const r = Math.floor(i / 8), f = i % 8;
            const sq = side === 'w' ? FILES[f] + (8 - r) : FILES[7 - f] + (r + 1);
            return (
              <button key={i} aria-label={sq} onPointerDown={() => tap(sq)} className="relative" style={{ background: (r + f) % 2 === 1 ? 'var(--board-dark)' : 'var(--board-light)' }}>
                {flash?.sq === sq && <span key={score + sq} className={`absolute inset-0 animate-pop ${flash.ok ? 'bg-mint-400/70' : 'bg-red-500/70'}`} />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex-1 flex flex-col gap-3">
        <div className="card p-4 sm:p-6 text-center">
          <div className="text-xs uppercase tracking-widest text-parchment-500">{running ? 'Tap the square' : 'No labels. Find squares from memory.'}</div>
          <div className="text-5xl sm:text-6xl font-extrabold my-2 text-brass-400">{running ? target : score || '—'}</div>
          <div className="flex justify-center gap-6 text-sm font-mono"><span>Score {score}</span><span>{left}s</span><span>Best {progress.vision}</span></div>
        </div>
        <div className="flex gap-2">
          <button className={side === 'w' ? 'chip-on' : 'chip-off'} onClick={() => setSide('w')}>White side</button>
          <button className={side === 'b' ? 'chip-on' : 'chip-off'} onClick={() => setSide('b')}>Black side</button>
        </div>
        <button className="btn-primary" onClick={start}>{running ? 'Restart' : 'Start 30 seconds'}</button>
      </div>
    </div>
  );
}

const defaultSide = (name: string): 'w' | 'b' => (/Defen[sc]e|Sicilian|Benoni|Dutch|Countergambit/.test(name.split(':')[0]) ? 'b' : 'w');

function Openings({ onPick }: { onPick: (l: Lesson) => void }) {
  const all = useOpenings();
  const progress = useProgress();
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(60);
  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (all ?? []).filter(([eco, name]) => words.every(w => `${eco} ${name}`.toLowerCase().includes(w)));
  }, [all, q]);

  const row = (key: string, lesson: Lesson, tag: string) => (
    <button key={key} onClick={() => onPick(lesson)} className="card card-hover h-24 p-3 text-left cursor-pointer flex flex-col justify-between overflow-hidden">
      <span className="flex items-start justify-between gap-2">
        <span className="font-serif font-bold text-sm leading-snug line-clamp-2">{lesson.name}</span>
        {progress.lines.includes(lesson.name) && <Check className="w-4 h-4 shrink-0 text-mint-300" aria-label="Completed" />}
      </span>
      <span className="text-xs text-parchment-500 font-mono truncate">{tag} {lesson.moves}</span>
    </button>
  );

  return (
    <>
      {!q && (
        <>
          <h2 className="h2">Start here</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{LINES.map(l => row(l.id, l, ''))}</div>
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h2">All openings{all ? ` (${found.length.toLocaleString()})` : ''}</h2>
        <label className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-3 text-parchment-500" />
          <input value={q} onChange={e => { setQ(e.target.value); setLimit(60); }} placeholder="Search name or ECO code" aria-label="Search openings" className="custom-input w-full h-10 pl-9 pr-3 text-sm" />
        </label>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {!all && Array.from({ length: 9 }, (_, i) => <span key={i} aria-hidden className="skeleton h-24" />)}
        {found.slice(0, limit).map(([eco, name, moves]) => row(name, { name, moves, side: defaultSide(name) }, eco))}
      </div>
      {found.length > limit && <button className="btn-secondary self-center" onClick={() => setLimit(limit + 120)}>Show more</button>}
    </>
  );
}

/** Theme drills for tactics and endgames: read the idea, then solve positions. */
function Themes({ endgames }: { endgames: boolean }) {
  const db = usePuzzleDb();
  const [theme, setTheme] = useState<string | null>(null);
  const [band, setBand] = useState('casual');
  const [puzzle, setPuzzle] = useState<RawPuzzle | null>(null);
  const done = useDoneCount();
  // counting what is done hashes every puzzle, so it happens after the cards are on screen
  const [counts, setCounts] = useState<number[] | null>(null);
  useEffect(() => {
    if (!db || theme) return;
    const t = setTimeout(() => setCounts(byTheme(db).map(doneIn)), 30);
    return () => clearTimeout(t);
  }, [db, done, theme]);
  const draw = (t: string, bandId: string) => {
    const b = BANDS.find(x => x.id === bandId)!, i = db!.themes.indexOf(t);
    const l = db!.puzzles.filter(p => p[3].includes(i) && p[2] >= b.min && p[2] <= b.max);
    setPuzzle(nextPuzzle(l));
  };

  if (!db) return <CardGrid count={12} card="h-32" />;
  if (!theme) return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {db.themes.filter(t => isEndgame(t) === endgames).map(t => (
        <button key={t} onClick={() => { setTheme(t); draw(t, band); }} className="card card-hover p-4 text-left cursor-pointer flex flex-col gap-1">
          <span className="h2">{THEME_INFO[t][0]}</span>
          <span className="text-xs text-parchment-400">{THEME_INFO[t][1]}</span>
          <span className="text-xs text-parchment-500 mt-auto pt-1">{counts ? counts[db.themes.indexOf(t)].toLocaleString() : '…'} / {byTheme(db)[db.themes.indexOf(t)].length.toLocaleString()} done</span>
        </button>
      ))}
    </div>
  );
  const header = (
    <>
      <button onClick={() => setTheme(null)} className="chip-off self-start inline-flex items-center gap-1"><ChevronLeft className="w-3.5 h-3.5" />All themes</button>
      <div><h2 className="h2">{THEME_INFO[theme][0]}</h2><p className="text-sm text-parchment-400">{THEME_INFO[theme][1]}</p></div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {BANDS.map(b => <button key={b.id} onClick={() => { setBand(b.id); draw(theme, b.id); }} className={band === b.id ? 'chip-on' : 'chip-off'}>{b.label}</button>)}
      </div>
    </>
  );
  if (!puzzle) return <div className="flex flex-col gap-3">{header}<div className="card p-8 text-center text-parchment-400">Nothing at this level. Pick another.</div></div>;
  return (
    <PuzzlePlayer key={puzzle[0]} puzzle={puzzle} themes={db.themes} header={header} onNext={() => draw(theme, band)}
      onDone={ok => { if (ok) completeQuest('train'); }} />
  );
}

function Traps({ onPick }: { onPick: (l: Lesson) => void }) {
  const progress = useProgress();
  return (
    <>
      {([['Quick mates', TRAPS.filter(t => t.moves.endsWith('#'))], ['Traps and punishments', TRAPS.filter(t => !t.moves.endsWith('#'))]] as const).map(([title, list]) => (
        <section key={title} className="flex flex-col gap-3">
          <h2 className="h2">{title} <span className="text-sm font-normal text-parchment-500">{list.filter(t => progress.lines.includes(t.name)).length} / {list.length}</span></h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {list.map(t => (
              <button key={t.name} onClick={() => onPick(t)} className="card card-hover p-4 text-left cursor-pointer flex flex-col gap-1">
                <span className="flex items-start justify-between gap-2"><span className="h2">{t.name}</span>{progress.lines.includes(t.name) && <Check className="w-4 h-4 shrink-0 text-mint-300" aria-label="Completed" />}</span>
                <span className="text-xs text-parchment-400">{t.idea}</span>
                <span className="text-xs text-parchment-500 mt-auto pt-1">Play {t.side === 'w' ? 'White' : 'Black'}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function Drills({ onPick }: { onPick: (d: Drill) => void }) {
  const progress = useProgress();
  return (
    <>
      <h2 className="h2">Play it out against the engine</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {DRILLS.map(d => (
          <button key={d.id} onClick={() => onPick(d)} className="card card-hover p-4 text-left cursor-pointer flex flex-col gap-1">
            <span className="flex items-start justify-between gap-2"><span className="h2">{d.name}</span>{progress.drills.includes(d.id) && <Check className="w-4 h-4 shrink-0 text-mint-300" aria-label="Completed" />}</span>
            <span className="text-xs text-parchment-400">{d.idea}</span>
            <span className="text-xs text-brass-400 mt-auto pt-1">{d.level}</span>
          </button>
        ))}
      </div>
    </>
  );
}

type Tab = 'openings' | 'traps' | 'tactics' | 'endgames' | 'vision';

export default function LearnPage() {
  const [tab, setTab] = useState<Tab>('openings');
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [drill, setDrill] = useState<Drill | null>(null);
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab') as Tab | null;
    if (t) setTab(t);
  }, []);

  return (
    <div className="page">
      <PageHeader title="Learn" sub="Openings, traps, tactics and endgames">
        {([['openings', 'Openings'], ['traps', 'Traps and quick mates'], ['tactics', 'Tactics'], ['endgames', 'Endgames'], ['vision', 'Board vision']] as const).map(([id, label]) => (
          <button key={id} className={tab === id ? 'chip-on' : 'chip-off'} onClick={() => { setTab(id); setLesson(null); setDrill(null); }}>{label}</button>
        ))}
      </PageHeader>
      {tab === 'vision' ? <Vision />
        : tab === 'tactics' ? <Themes key="t" endgames={false} />
        : tab === 'endgames' ? (drill ? <EndgameDrill key={drill.id} drill={drill} onBack={() => setDrill(null)} /> : <><Drills onPick={setDrill} /><h2 className="h2">Endgame puzzles</h2><Themes key="e" endgames /></>)
        : lesson ? <OpeningLesson key={lesson.name} lesson={lesson} onBack={() => setLesson(null)} />
        : tab === 'traps' ? <Traps onPick={setLesson} />
        : <Openings onPick={setLesson} />}
    </div>
  );
}
