'use client';
import { PageHeader } from '../../components/ui/PageHeader';
import React, { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { CATEGORIES } from '../../lib/achievements';
import { useProgress } from '../../lib/progress';
import { CardGrid } from '../../components/ui/Skeleton';
import { BadgeCard, useBadges } from '../../components/achievements/Badges';

export default function AchievementsPage() {
  const progress = useProgress();
  const [cat, setCat] = useState('All');
  const [user, setUser] = useState<string | undefined>(undefined);
  useEffect(() => { setUser(new URLSearchParams(window.location.search).get('user') ?? undefined); }, []);
  const found = useBadges(user);
  const list = found.list ?? [];
  const earned = (l: typeof list) => l.filter(b => b.have >= b.need).length;
  return (
    <div className="page">
      <PageHeader title={user ? `${user}’s accomplishments` : 'Accomplishments'} sub={<p className="flex items-center gap-2 flex-wrap">
        {earned(list)} of {list.length} earned
        <span className="inline-flex items-center gap-1"><Flame className="w-4 h-4 text-brass-400" />{user ? `best streak ${found.record?.progress.best ?? 0} days` : `${progress.streak} day sign-in streak, best ${progress.best}`}</span>
      </p>} />
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {['All', ...CATEGORIES].map(c => <button key={c} onClick={() => setCat(c)} className={cat === c ? 'chip-on' : 'chip-off'}>{c}</button>)}
      </div>
      {!found.list && <CardGrid count={14} card="h-48" cols="grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))]" />}
      {found.list && CATEGORIES.filter(c => cat === 'All' || c === cat).map(c => {
        const mine = list.filter(b => b.category === c);
        return (
          <section key={c} className="flex flex-col gap-3">
            <h2 className="h2">{c} <span className="text-sm font-mono text-parchment-500">{earned(mine)}/{mine.length}</span></h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-3">{mine.map(b => <BadgeCard key={b.id} b={b} />)}</div>
          </section>
        );
      })}
    </div>
  );
}
