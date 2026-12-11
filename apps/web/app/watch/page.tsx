'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Avatar } from '../../components/ui/Avatar';
import { MiniBoard } from '../../components/board/MiniBoard';
import { getApiBaseUrl } from '../../lib/config';
import { LiveGame, MAX_SPECTATORS, byRating, categoryOf, endingText, formatClock } from '../../lib/live';

const API_BASE = getApiBaseUrl();
const PER_PAGE = 6;
const FALLBACK = ['/art/knight.webp', '/art/rook.webp', '/art/bishop.webp', '/art/queen.webp', '/art/pawn.webp', '/art/king.webp'];
const FILTERS = ['All', 'Rated', 'Casual', 'Bullet', 'Blitz', 'Rapid'] as const;
type Filter = (typeof FILTERS)[number];

const passes = (g: LiveGame, f: Filter) =>
  f === 'All' || (f === 'Rated' && g.rated) || (f === 'Casual' && !g.rated) || categoryOf(g.timeControl) === f;

/** One clock. It counts down on its own between server updates, so the page never re-renders for it. */
function Clock({ game, color, className, finishedClass = '' }: { game: LiveGame; color: 'w' | 'b'; className: (running: boolean, low: boolean) => string; finishedClass?: string }) {
  const base = color === 'w' ? game.whiteClockMs : game.blackClockMs;
  const live = game.status === 'active';
  const running = live && game.turn === color;
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef(Date.now());
  useEffect(() => { seen.current = Date.now(); setNow(Date.now()); }, [base, game.turn, game.status]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [running]);
  const ms = running ? base - (now - seen.current) : base;
  const low = live && ms < 20000;
  return <span className={`${className(running, low)} ${live ? '' : finishedClass}`}>{formatClock(ms)}</span>;
}

function Pips({ n, small = false }: { n: number; small?: boolean }) {
  const full = n >= MAX_SPECTATORS;
  return (
    <span className="flex items-center gap-2" title={`${n} of ${MAX_SPECTATORS} seats taken`}>
      <span className={`seat-pips ${full ? 'full' : ''} ${small ? 'small' : ''}`}>{Array.from({ length: MAX_SPECTATORS }).map((_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
      <span className="font-mono text-xs font-bold">{full ? 'FULL' : `${n}/${MAX_SPECTATORS}`}</span>
    </span>
  );
}

const Badge = ({ rated }: { rated: boolean }) => <span className={`live-badge ${rated ? 'rated' : 'casual'}`}>{rated ? '★ Rated' : 'Casual'}</span>;

function FeaturedCard({ g, only }: { g: LiveGame; only: boolean }) {
  const full = g.spectators >= MAX_SPECTATORS;
  const side = (p: LiveGame['white'], color: 'w' | 'b') => (
    <div className={`vs-side ${color === 'w' ? 'vs-l' : 'vs-r'}`}>
      <img className="vs-bg" src={`/art/${color === 'w' ? 'king' : 'queen'}.webp`} alt="" />
      <div><span className="vs-tag"><span>{color === 'w' ? 'WHITE' : 'BLACK'}</span></span></div>
      <div className="vs-who">
        <div className="vs-ava"><img src={p.avatarUrl || FALLBACK[(p.username.length + p.username.charCodeAt(0)) % FALLBACK.length]} alt="" onError={(e) => { e.currentTarget.src = FALLBACK[0]; }} /></div>
        <div className="min-w-0">
          <div className="font-serif uppercase leading-none text-3xl sm:text-4xl break-words">{p.username}</div>
          <div className="text-sm font-bold mt-1 opacity-90">{g.rated ? 'Rated' : 'Casual'} <span className="font-mono bg-black/35 px-1.5 rounded">{p.rating}</span></div>
        </div>
      </div>
      <div><Clock game={g} color={color} className={(run, low) => `vs-clock ${run ? 'run' : ''} ${low ? 'low' : ''}`} /></div>
    </div>
  );
  return (
    <section>
      <div className="kicker mb-2">{only ? 'The only game live right now' : 'Featured match · highest rated live game'}</div>
      <div className="vs">
        {side(g.white, 'w')}
        {side(g.black, 'b')}
        <div className="vs-mid"><div className="vs-word">VS</div><div className="vs-board"><MiniBoard fen={g.fen} className="w-full aspect-square !rounded-none !border-0" /></div></div>
        <div className="vs-foot">
          <div className="flex flex-wrap items-center gap-2">
            <Badge rated={g.rated} />
            <span className="live-badge">{g.timeControl} {categoryOf(g.timeControl)}</span>
            <span className="live-badge">Move {Math.ceil(g.moveNumber / 2) || 1}</span>
            {(!g.whiteConnected || !g.blackConnected) && <span className="live-badge" style={{ color: 'rgb(var(--a400))', borderColor: 'rgb(var(--a500))' }}>A player is away</span>}
          </div>
          <div className="flex items-center gap-3">
            <Pips n={g.spectators} />
            {full ? <button disabled className="btn-primary">Seats full</button> : <Link href={`/watch/${g.gameId}`} className="btn-primary">Watch now</Link>}
          </div>
        </div>
      </div>
    </section>
  );
}

function GameCard({ g }: { g: LiveGame }) {
  const done = g.status !== 'active';
  const full = !done && g.spectators >= MAX_SPECTATORS;
  const row = (p: LiveGame['white'], color: 'w' | 'b') => (
    <div className="flex items-center gap-2 min-w-0">
      <Avatar name={p.username} url={p.avatarUrl || undefined} className="w-7 h-7" />
      <b className="text-sm truncate">{p.username}</b>
      <span className="text-xs text-parchment-500 font-mono">{p.rating}</span>
      <Clock game={g} color={color} className={(run, low) => `ml-auto font-mono text-[13px] font-bold px-1.5 py-0.5 rounded ${run ? (low ? 'bg-salon-crimson text-white' : 'bg-parchment-100 text-wood-950') : low ? 'bg-wood-800 text-red-400' : 'bg-wood-800 text-parchment-300'}`} />
    </div>
  );
  const body = (
    <>
      {done && <span className="live-ribbon"><span>Just finished · {g.result === '*' ? 'aborted' : g.result}</span><span>{endingText(g.termination)}</span></span>}
      <MiniBoard fen={g.fen} className={`w-full aspect-square !rounded-none !border-0 self-start ${done ? 'mt-6' : ''}`} />
      <div className={`p-3 flex flex-col justify-between gap-2 ${done ? 'pt-8' : ''}`}>
        {row(g.black, 'b')}
        {row(g.white, 'w')}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Badge rated={g.rated} />
            <span className="live-badge">{g.timeControl}</span>
            {!done && (!g.whiteConnected || !g.blackConnected) && <span className="live-badge" style={{ color: 'rgb(var(--a400))', borderColor: 'rgb(var(--a500))' }}>Away</span>}
          </div>
          {!done && <Pips n={g.spectators} small />}
        </div>
      </div>
    </>
  );
  const cls = `card ${done ? 'live-card done' : full ? 'live-card full' : 'card-hover live-card'}`;
  return done || full ? <div className={cls}>{body}</div> : <Link href={`/watch/${g.gameId}`} className={cls}>{body}</Link>;
}

export default function WatchPage() {
  const [games, setGames] = useState<LiveGame[] | null>(null);
  const [filter, setFilter] = useState<Filter>('All');
  const [page, setPage] = useState(1);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/live`, { cache: 'no-store' });
      if (!res.ok) throw new Error();
      setGames(((await res.json()) as { games: LiveGame[] }).games);
      setOffline(false);
    } catch {
      setOffline(true);
      setGames((g) => g ?? []);
    }
  }, []);

  // one cheap request every few seconds, and none while the tab is hidden
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 3000);
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [load]);

  const { live, featured, rest, finished } = useMemo(() => {
    const all = games ?? [];
    const live = all.filter((g) => g.status === 'active').sort(byRating);
    return { live, featured: live[0] ?? null, rest: live.slice(1).filter((g) => passes(g, filter)), finished: all.filter((g) => g.status !== 'active') };
  }, [games, filter]);

  const pages = Math.max(1, Math.ceil(rest.length / PER_PAGE));
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  const shown = rest.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const sub = games === null ? ' ' : live.length ? `${live.length} ${live.length === 1 ? 'game' : 'games'} live now` : 'Nobody is playing right now';
  const pageBtn = 'px-3 py-1.5 rounded-lg bg-wood-950 hover:bg-wood-850 border border-wood-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs text-parchment-300 font-semibold flex items-center gap-1 transition-colors cursor-pointer';

  return (
    <div className="page">
      <PageHeader title="Watch" sub={sub}>
        {live.length > 1 && (
          <div className="flex flex-wrap justify-end gap-1.5">
            {FILTERS.map((f) => <button key={f} onClick={() => { setFilter(f); setPage(1); }} className={f === filter ? 'chip-on' : 'chip-off'}>{f}</button>)}
          </div>
        )}
      </PageHeader>

      {games === null ? (
        <div className="skeleton h-[330px] w-full" />
      ) : featured ? (
        <FeaturedCard g={featured} only={live.length === 1} />
      ) : (
        <div className="live-empty rounded-xl">
          <img src="/art/pawn.webp" alt="" className="h-40 mx-auto mb-2" style={{ filter: 'drop-shadow(0 14px 18px rgb(0 0 0 / .7))' }} />
          <h2 className="h2 !text-3xl">{offline ? 'Live games are unavailable right now' : 'No games are currently running'}</h2>
          <div className="mt-5"><Link href="/play" className="btn-primary">Play a game</Link></div>
        </div>
      )}

      {(rest.length > 0 || finished.length > 0 || (live.length > 1 && filter !== 'All')) && (
        <>
          <div className="checker-strip" />
          <h2 className="h2">More live games <span className="text-sm font-mono text-parchment-500">{rest.length}</span></h2>
          {finished.length + shown.length > 0 ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {finished.map((g) => <GameCard key={g.gameId} g={g} />)}
              {shown.map((g) => <GameCard key={g.gameId} g={g} />)}
            </div>
          ) : (
            <div className="card p-6 text-center text-sm text-parchment-500">No {filter.toLowerCase()} games live right now.</div>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-wood-800">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className={pageBtn}><ChevronLeft className="w-3.5 h-3.5" /><span>Previous</span></button>
              <div className="flex items-center gap-1">
                {Array.from({ length: pages }).map((_, i) => (
                  <button key={i} onClick={() => setPage(i + 1)} className={`w-7 h-7 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${i + 1 === page ? 'bg-brass-500 text-wood-950 shadow' : 'bg-wood-950 text-parchment-400 hover:bg-wood-850 hover:text-parchment-200 border border-wood-800'}`}>{i + 1}</button>
                ))}
              </div>
              <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages} className={pageBtn}><span>Next</span><ChevronRight className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
