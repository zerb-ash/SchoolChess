'use client';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, ChevronLeft, ChevronRight, Crown, Flame, Puzzle, Swords, Target, Trophy, Medal, Lock } from 'lucide-react';
import { Badge, badges } from '../../lib/achievements';
import { Bone } from '../ui/Skeleton';
import { useProgress } from '../../lib/progress';
import { useDoneCount } from '../../lib/seen';
import { cachedRecord, fetchRecord, useMyFacts, PublicRecord } from '../../lib/sync';

const ICON: Record<string, typeof Crown> = { Openings: BookOpen, 'Rated play': Medal, Traps: Target, Puzzles: Puzzle, Tactics: Swords, Endgames: Crown, Challenges: Trophy, Dedication: Flame };

export function BadgeCard({ b, className = '' }: { b: Badge; className?: string }) {
  const done = b.have >= b.need;
  const Icon = ICON[b.category];
  return (
    <div className={`h-48 min-w-0 rounded-xl border p-3 flex flex-col items-center text-center gap-1.5 ${done ? 'border-gold-500 bg-wood-850' : 'border-wood-800 bg-wood-950/60'} ${className}`}>
      <span className={`relative shrink-0 w-14 h-14 rounded-full flex items-center justify-center border-2 ${done ? 'bg-gold-500 border-gold-300 text-black' : 'bg-wood-900 border-wood-700 text-parchment-600'}`}>
        <Icon className="w-6 h-6" />
        {!done && <Lock className="absolute -bottom-1 -right-1 w-5 h-5 p-1 rounded-full bg-wood-800 text-parchment-500" aria-label="Locked" />}
      </span>
      <span className="font-serif font-bold text-[13px] leading-tight line-clamp-2">{b.name}</span>
      <span className="text-[11px] leading-tight text-parchment-500 line-clamp-2">{b.desc}</span>
      <span className="mt-auto w-full h-1.5 shrink-0 rounded-full bg-wood-800 overflow-hidden"><span className={`block h-full ${done ? 'bg-gold-500' : 'bg-brass-500'}`} style={{ width: `${(b.have / b.need) * 100}%` }} /></span>
      <span className="text-[10px] font-mono text-parchment-500">{done ? 'Earned' : `${b.have.toLocaleString()} / ${b.need.toLocaleString()}`}</span>
    </div>
  );
}

const GAP = 12, MIN_CARD = 140;

/**
 * The badges of the signed-in player, or of `username` when looking at someone else.
 * `list` is null while another player's record is loading.
 */
export function useBadges(username?: string): { list: Badge[] | null; failed: boolean; record: PublicRecord | null } {
  const progress = useProgress();
  const puzzlesDone = useDoneCount();
  const facts = useMyFacts();
  const [other, setOther] = useState<{ name: string; record: PublicRecord | null } | null>(null);
  useEffect(() => {
    if (!username) return;
    let live = true;
    fetchRecord(username).then(record => { if (live) setOther({ name: username, record }); });
    return () => { live = false; };
  }, [username]);
  if (!username) return { list: badges(progress, puzzlesDone, facts), failed: false, record: null };
  const record = (other?.name === username ? other.record : null) ?? cachedRecord(username);
  return { list: record && badges(record.progress, 0, record.facts), failed: other?.name === username && !record, record };
}

/** Profile strip: whole cards only, one page per arrow press. Earned first, then the closest to earning. */
export function BadgeCarousel({ username }: { username?: string }) {
  const found = useBadges(username);
  const list = [...(found.list ?? [])].sort((a, b) => b.have / b.need - a.have / a.need);
  const earned = list.filter(b => b.have >= b.need).length;

  const view = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const touch = useRef<number | null>(null);
  // measured before the first paint: cards must never be drawn without a width
  useLayoutEffect(() => {
    setWidth(view.current!.clientWidth);
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(view.current!);
    return () => ro.disconnect();
  }, []);

  const per = Math.max(2, Math.floor((width + GAP) / (MIN_CARD + GAP)));
  const pages = Math.max(1, Math.ceil(list.length / per));
  const current = Math.min(page, pages - 1);
  const go = (dir: number) => setPage(Math.max(0, Math.min(pages - 1, current + dir)));
  const arrow = 'w-9 h-9 rounded-full border border-wood-700 flex items-center justify-center hover:bg-wood-800 cursor-pointer disabled:opacity-30 disabled:cursor-default';

  return (
    <div className="card p-4 flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="h2">Accomplishments</h2>
          <p className="text-xs text-parchment-500">{found.list ? `${earned} of ${list.length} earned` : found.failed ? 'Could not load accomplishments' : 'Loading…'}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={username ? `/achievements?user=${encodeURIComponent(username)}` : '/achievements'} className="chip-off inline-flex items-center">View all</Link>
          <button className={arrow} onClick={() => go(-1)} disabled={current === 0} aria-label="Previous badges"><ChevronLeft className="w-4 h-4" /></button>
          <span className="text-xs font-mono tabular-nums text-parchment-500 w-12 text-center">{current + 1}/{pages}</span>
          <button className={arrow} onClick={() => go(1)} disabled={current >= pages - 1} aria-label="Next badges"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
      <div ref={view} className="overflow-hidden touch-pan-y"
        onPointerDown={e => { touch.current = e.clientX; }}
        onPointerUp={e => { const d = touch.current === null ? 0 : e.clientX - touch.current; touch.current = null; if (Math.abs(d) > 40) go(d < 0 ? 1 : -1); }}>
        {!width || !found.list ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">{Array.from({ length: 5 }, (_, i) => <Bone key={i} className={`h-48 ${i > 1 ? 'max-sm:hidden' : ''}`} />)}</div>
        ) : <div className="flex transition-transform duration-500 ease-[cubic-bezier(.22,.8,.24,1)]" style={{ gap: GAP, transform: `translateX(-${current * (width + GAP)}px)` }}>
          {Array.from({ length: pages }, (_, i) => (
            <div key={i} className="grid shrink-0" style={{ width, gap: GAP, gridTemplateColumns: `repeat(${per}, minmax(0, 1fr))` }} aria-hidden={i !== current}>
              {list.slice(i * per, (i + 1) * per).map(b => <BadgeCard key={b.id} b={b} />)}
            </div>
          ))}
        </div>}
      </div>
    </div>
  );
}
