'use client';
import React from 'react';
import { GameReview, CLASS_META, CLASS_ORDER } from '../../lib/review/types';
import { ClassBadge } from './ClassBadge';
import { EvalGraph } from './EvalGraph';

export const ReviewSummary: React.FC<{
  review: GameReview; current: number; onSelect: (p: number) => void; onStart: () => void;
}> = ({ review, current, onSelect, onStart }) => {
  const { w, b } = review.summary;
  const you = review.playerColor ?? null;
  const tag = (c: 'w' | 'b') => (you === c ? ' (You)' : '');
  const white = (review.headers.White || 'White') + tag('w');
  const black = (review.headers.Black || 'Black') + tag('b');
  const Acc = ({ v }: { v: number }) => (
    <div className="w-full py-1.5 rounded-md bg-parchment-100 text-wood-950 font-mono font-bold text-lg text-center">{v.toFixed(1)}</div>
  );
  return (
    <div className="flex flex-col gap-2.5 justify-between min-h-full">
      <h2 className="font-serif font-bold text-parchment-100 text-lg text-center tracking-wide">Game Review</h2>
      <EvalGraph graph={review.graph} moves={review.moves} current={current} onSelect={onSelect} />
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 items-start">
        <div className="font-serif font-bold text-parchment-100 text-xs text-center leading-tight break-words">{white}</div>
        <div className="font-serif font-bold text-parchment-100 text-xs text-center leading-tight break-words">{black}</div>
        <div className="col-span-2 text-center text-parchment-500 uppercase tracking-wider text-[10px] -my-0.5">Accuracy</div>
        <Acc v={w.accuracy} />
        <Acc v={b.accuracy} />
      </div>
      <div className="rounded-lg border border-wood-800 bg-wood-950/60 divide-y divide-wood-800/70">
        {CLASS_ORDER.map(c => (
          <div key={c} className="grid grid-cols-[1fr_auto_1fr] items-center px-3 py-[3px] text-sm">
            <span className="font-mono font-bold" style={{ color: CLASS_META[c].color }}>{w.counts[c]}</span>
            <span className="flex items-center gap-2 text-parchment-300 w-36 justify-start text-xs">
              <ClassBadge cls={c} size={16} />{CLASS_META[c].label}
            </span>
            <span className="font-mono font-bold text-right" style={{ color: CLASS_META[c].color }}>{b.counts[c]}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center text-xs gap-3">
        <div className="font-mono font-bold text-parchment-100 text-base">{w.rating}</div>
        <div className="text-center text-parchment-500 uppercase tracking-wider text-[10px]">Game Rating</div>
        <div className="font-mono font-bold text-parchment-100 text-base text-right">{b.rating}</div>
      </div>
      {review.opening && (
        <div className="text-[11px] text-parchment-400 text-center">
          <span className="text-brass-400 font-mono">{review.opening.eco}</span> · {review.opening.name}
        </div>
      )}
      <button onClick={onStart} className="w-full py-3 rounded-xl bg-gradient-to-r from-brass-600 to-brass-500 hover:from-brass-500 hover:to-brass-400 active:scale-95 text-wood-950 font-serif font-bold text-sm uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(197,168,88,0.3)] cursor-pointer">
        Start Review
      </button>
      <p className="text-[10px] text-parchment-600 text-center font-mono">{review.engine.replace(/\s*\(VPS\)/i, '')} · depth {review.depth}</p>
    </div>
  );
};
