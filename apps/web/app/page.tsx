'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Bot, Check, Flame, Play, ChevronRight } from 'lucide-react';
import { useAuth } from '../lib/useAuth';
import { AuthModal } from '../components/auth/AuthModal';
import { BulletIcon, BlitzIcon, RapidIcon } from '../components/icons/ChessModeIcons';
import { MiniBoard } from '../components/board/MiniBoard';
import { Tape, Seal } from '../components/ui/Decor';
import { QUESTS, useProgress } from '../lib/progress';
import { usePuzzleDb, puzzleStart, dayNumber, BANDS } from '../lib/library';

const QUICK = [
  { speed: '1+0', label: 'Bullet', icon: BulletIcon },
  { speed: '3+2', label: 'Blitz', icon: BlitzIcon },
  { speed: '5+0', label: 'Blitz', icon: BlitzIcon },
  { speed: '10+0', label: 'Rapid', icon: RapidIcon },
];

export default function HomePage() {
  const { user, refreshUser } = useAuth();
  const progress = useProgress();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [category, setCategory] = useState<'blitz' | 'rapid' | 'bullet'>('blitz');
  const db = usePuzzleDb();
  const daily = db?.puzzles.filter(p => p[2] >= BANDS[1].min && p[2] <= BANDS[1].max);
  const fen = daily ? puzzleStart(daily[dayNumber() % daily.length]).fen : '8/8/8/8/8/8/8/8 w - - 0 1';

  useEffect(() => { refreshUser(); }, [refreshUser]);
  useEffect(() => {
    const c = user?.ratings?.primaryCategory;
    if (c === 'rapid' || c === 'bullet' || c === 'blitz') setCategory(c);
  }, [user?.ratings?.primaryCategory]);

  const r = user?.ratings?.byCategory?.[category] || { fide: user?.ratings?.fide || 200, chesscom: user?.ratings?.chesscom || 200, lichess: user?.ratings?.lichess || 200 };
  const level = Math.floor(progress.xp / 200) + 1;

  return (
    <>
      <section className="relative overflow-hidden bg-black min-h-[460px] sm:min-h-[560px] flex items-end">
        <img src="/art/hero.webp" alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover object-[72%_50%] sm:object-center" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent sm:bg-gradient-to-r sm:from-black sm:via-black/55" />
        <Seal className="absolute top-4 right-4 w-20 h-20 sm:w-28 sm:h-28" />
        <div className="relative w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-14 flex flex-col gap-5">
          <span className="kicker">{user ? `Welcome back, ${user.username}` : 'XChess · live chess'}</span>
          <h1 className="font-serif uppercase leading-[0.9] text-parchment-50 text-6xl sm:text-8xl lg:text-9xl">
            Make your<br /><span className="text-brass-500">move</span> <span className="flourish text-4xl sm:text-6xl text-parchment-200">or lose it.</span>
          </h1>
          <p className="text-sm sm:text-base text-parchment-200 max-w-md">Live games, bots with hints, puzzles and full game review. All free.</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link href="/play" className="btn-primary !min-h-[56px] !px-9 !text-base"><Play className="w-5 h-5 fill-current" />Play online</Link>
            <Link href="/play/computer" className="btn-secondary !min-h-[56px] !px-9 !text-base"><Bot className="w-5 h-5" />Play a bot</Link>
          </div>
        </div>
      </section>
      <Tape />
    <div className="page">
      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-4">
        <section className="grid grid-cols-2 gap-3">
          {QUICK.map(({ speed, label, icon: Icon }, i) => (
            <Link key={speed} href={`/play?timeControl=${encodeURIComponent(speed)}`} className={`card card-hover relative overflow-hidden p-5 flex flex-col justify-end min-h-[150px] ${i === 1 ? '!bg-mint-500 !border-mint-500' : ''}`}>
              <Icon className="absolute -right-5 -top-5 w-32 h-32 opacity-[0.14]" />
              <span className="font-serif text-5xl sm:text-6xl leading-none">{speed}</span>
              <span className="text-xs font-extrabold uppercase tracking-[0.3em] mt-1 opacity-80">{label}</span>
            </Link>
          ))}
        </section>

        <Link href="/puzzles" className="card card-hover p-4 sm:p-5 flex lg:flex-col gap-4 items-center lg:items-stretch">
          <div className="w-32 sm:w-40 lg:w-full lg:max-w-[260px] lg:mx-auto shrink-0 pointer-events-none">
            <MiniBoard fen={fen} className="w-full !h-auto aspect-square" />
          </div>
          <div className="flex-1">
            <div className="kicker">Daily puzzle</div>
            <div className="h2 mt-1">{fen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move</div>
            <div className="mt-2 text-sm text-brass-400 font-bold flex items-center gap-1">{progress.done.includes('puzzle') ? <><Check className="w-4 h-4" />Solved today</> : <>Solve it<ChevronRight className="w-4 h-4" /></>}</div>
          </div>
        </Link>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <section className="card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="h2 flex items-center gap-2"><Flame className="w-5 h-5 text-brass-500" />Today&apos;s quests</h2>
            <span className="text-xs font-bold text-parchment-400">Level {level} · {progress.xp} XP</span>
          </div>
          <div className="h-2 rounded-full bg-wood-800 overflow-hidden"><div className="h-full bg-brass-500 transition-all" style={{ width: `${(progress.xp % 200) / 2}%` }} /></div>
          {QUESTS.map(q => {
            const done = progress.done.includes(q.id);
            return (
              <Link key={q.id} href={q.href} className="flex items-center gap-3 p-3 rounded-xl bg-wood-950/60 border border-wood-800 hover:border-wood-600">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${done ? 'bg-mint-400 text-wood-950' : 'border-2 border-wood-700'}`}>{done && <Check className="w-4 h-4" />}</span>
                <span className={`flex-1 text-sm font-semibold ${done ? 'line-through text-parchment-500' : ''}`}>{q.label}</span>
                <span className="text-xs font-bold text-mint-400">+{q.xp}</span>
              </Link>
            );
          })}
        </section>

        <section className="card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="h2">Your ratings</h2>
            <div className="flex gap-1.5">
              {(['blitz', 'rapid', 'bullet'] as const).map(c => (
                <button key={c} onClick={() => setCategory(c)} className={`${category === c ? 'chip-on' : 'chip-off'} capitalize`}>{c}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 flex-1">
            {([['FIDE', r.fide], ['Chess.com', r.chesscom], ['Lichess', r.lichess]] as const).map(([name, v]) => (
              <div key={name} className="rounded-xl bg-wood-950/60 border border-wood-800 p-3 sm:p-4 flex flex-col justify-center items-center">
                <span className="text-2xl sm:text-3xl font-extrabold font-mono">{v}</span>
                <span className="text-xs text-parchment-500">{name}</span>
              </div>
            ))}
          </div>
          {!user && <button onClick={() => setAuthModalOpen(true)} className="btn-secondary">Create an account to save ratings</button>}
        </section>
      </div>

      <div className="checker-strip" />
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { href: '/puzzles?mode=rush', title: 'Puzzle Rush', text: '3 minutes, 3 lives', art: 'bishop' },
          { href: '/learn', title: 'Openings', text: 'Drill the main lines', art: 'knight' },
          { href: '/learn?tab=endgames', title: 'Endgames', text: 'Convert the win', art: 'rook' },
          { href: '/achievements', title: 'Glory', text: '150 accomplishments', art: 'queen' },
        ].map(({ href, title, text, art }) => (
          <Link key={href} href={href} className="card card-hover group relative overflow-hidden h-64 p-4 flex flex-col justify-end">
            <span className="absolute inset-x-0 top-0 h-3/4 bg-gradient-to-b from-brass-600/60 to-transparent" />
            <img src={`/art/${art}.webp`} alt="" aria-hidden className="absolute left-1/2 -translate-x-1/2 top-2 h-44 drop-shadow-[0_14px_18px_rgba(0,0,0,0.7)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3" />
            <span className="relative h2">{title}</span>
            <span className="relative text-xs text-parchment-400">{text}</span>
          </Link>
        ))}
      </section>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} defaultMode="register" />
    </div>
    </>
  );
}
