'use client';
import React, { useEffect, useRef } from 'react';
import { ReviewMove } from '../../lib/review/types';
import { ClassBadge } from './ClassBadge';

export const ReviewMoveList: React.FC<{ moves: ReviewMove[]; current: number; onSelect: (p: number) => void }> = ({ moves, current, onSelect }) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  // Scroll only the list box. scrollIntoView would also scroll the page and push the board off a phone screen.
  useEffect(() => {
    const el = ref.current, box = el?.parentElement?.parentElement;
    if (!el || !box) return;
    const e = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (e.top < b.top) box.scrollTop -= b.top - e.top;
    else if (e.bottom > b.bottom) box.scrollTop += e.bottom - b.bottom;
  }, [current]);
  const rows = [];
  for (let i = 0; i < moves.length; i += 2) rows.push([moves[i], moves[i + 1]]);
  const Cell = ({ m }: { m?: ReviewMove }) => !m ? <div /> : (
    <button ref={current === m.ply ? ref : undefined} onClick={() => onSelect(m.ply)}
      className={`flex items-center gap-1.5 h-7 px-2 rounded text-left font-mono text-xs cursor-pointer transition-colors ${current === m.ply ? 'bg-brass-500/25 text-parchment-50' : 'text-parchment-200 hover:bg-wood-800'}`}>
      <span className="font-semibold">{m.san}</span><ClassBadge cls={m.cls} size={14} />
    </button>
  );
  return (
    <div className="grid grid-cols-[28px_1fr_1fr] gap-y-0.5 items-center">
      {rows.map(([a, b], i) => (
        <React.Fragment key={i}>
          <span className="text-[10px] text-parchment-500 font-mono pl-1">{i + 1}.</span>
          <Cell m={a} /><Cell m={b} />
        </React.Fragment>
      ))}
    </div>
  );
};
