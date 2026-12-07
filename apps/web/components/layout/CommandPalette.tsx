'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';

const COMMANDS = [
  { label: 'Play online', hint: '3 min, 5 min, 10 min…', href: '/play' },
  { label: 'Quick 3+2 blitz', hint: 'Open pairing', href: '/play?timeControl=3+2' },
  { label: 'Play a bot', hint: 'Hints and takebacks', href: '/play/computer' },
  { label: 'Daily puzzle', hint: 'Solve and keep your streak', href: '/puzzles' },
  { label: 'Puzzle rush', hint: '3 minutes, 3 lives', href: '/puzzles?mode=rush' },
  { label: 'Opening trainer', hint: 'Drill main lines', href: '/learn' },
  { label: 'Coordinate trainer', hint: 'Board vision', href: '/learn?tab=vision' },
  { label: 'Sandbox', hint: 'Pass and play, FEN/PGN', href: '/sandbox' },
  { label: 'Leaderboards', hint: 'Top players', href: '/leaderboards' },
  { label: 'Find players', hint: 'Search by username', href: '/find' },
  { label: 'My profile', hint: 'Stats and games', href: '/profile' },
  { label: 'Settings', hint: 'Board, sound, gameplay', href: '/settings' },
];

export const OPEN_PALETTE = 'xchess_open_palette';

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const list = useMemo(() => COMMANDS.filter(c => (c.label + ' ' + c.hint).toLowerCase().includes(q.toLowerCase())), [q]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(o => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    const show = () => setOpen(true);
    window.addEventListener('keydown', key);
    window.addEventListener(OPEN_PALETTE, show);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener(OPEN_PALETTE, show); };
  }, []);
  useEffect(() => { if (open) { setQ(''); setI(0); } }, [open]);

  if (!open) return null;
  const go = (href: string) => { setOpen(false); router.push(href); };
  return (
    <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-start justify-center p-3 pt-[10vh]" onClick={() => setOpen(false)}>
      <div className="card w-full max-w-lg overflow-hidden animate-fadeIn" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 border-b border-wood-800">
          <Search className="w-4 h-4 text-brass-400" />
          <input
            autoFocus value={q} placeholder="Jump to anything…"
            onChange={e => { setQ(e.target.value); setI(0); }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI(v => Math.min(v + 1, list.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI(v => Math.max(v - 1, 0)); }
              if (e.key === 'Enter' && list[i]) go(list[i].href);
            }}
            className="w-full h-14 bg-transparent outline-none focus-visible:outline-none text-base text-parchment-100 placeholder:text-parchment-500"
          />
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {list.map((c, n) => (
            <button key={c.href} onClick={() => go(c.href)} onMouseEnter={() => setI(n)}
              className={`w-full flex justify-between items-center gap-3 px-3 min-h-[48px] rounded-xl text-left cursor-pointer ${n === i ? 'bg-wood-800' : ''}`}>
              <span className="text-sm font-semibold text-parchment-100">{c.label}</span>
              <span className="text-xs text-parchment-500 truncate">{c.hint}</span>
            </button>
          ))}
          {!list.length && <div className="p-6 text-center text-sm text-parchment-500">Nothing found</div>}
        </div>
      </div>
    </div>
  );
}
