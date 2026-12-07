'use client';
import React from 'react';
import { CLASS_META, ReviewMove } from '../../lib/review/types';
import { ClassBadge } from './ClassBadge';

export const CoachBubble: React.FC<{ move: ReviewMove | null; onShowBest: () => void; showingBest: boolean; mine?: boolean; mateWinner?: string | null }> = ({ move, onShowBest, showingBest, mine = true, mateWinner }) => {
  if (!move) {
    return <div className="h-40 shrink-0 rounded-xl bg-wood-950/70 border border-wood-800 p-3 text-sm text-parchment-400">Starting position. Use the arrows or ← → keys to step through the game.</div>;
  }
  const m = CLASS_META[move.cls];
  const worse = !['brilliant', 'great', 'best', 'book'].includes(move.cls);
  return (
    <div className="h-40 shrink-0 overflow-y-auto no-scrollbar rounded-xl bg-wood-950/70 border p-3 flex flex-col gap-2" style={{ borderColor: m.color + '88' }}>
      <div className="flex items-center gap-2">
        <ClassBadge cls={move.cls} size={24} />
        {!mine && <span className="text-[10px] uppercase tracking-wider font-mono px-1.5 py-0.5 rounded bg-wood-800 text-parchment-300">Opponent</span>}
        <span className="font-serif font-bold text-parchment-100">{move.san}</span>
        <span className="text-sm font-semibold" style={{ color: m.color }}>{m.label}</span>
        <span className="ml-auto font-mono text-sm text-parchment-200 bg-wood-900 px-2 py-0.5 rounded">{move.evalAfter}</span>
      </div>
      {mateWinner && <p className="text-sm font-bold text-rose-300">♚ Checkmate — {mateWinner} wins the game.</p>}
      <p className="text-sm text-parchment-200 leading-snug">{mine ? move.text : (move.textOpp ?? move.text.replace(/Your winning chances/g, 'Their winning chances').replace(/ your /g, ' their ').replace(/^You /, 'They '))}</p>
      {worse && move.best && move.best !== move.san && (
        <button onClick={onShowBest} className="self-start text-xs px-3 py-1.5 rounded-md border border-brass-500/50 text-brass-300 hover:bg-brass-500/10 transition-colors cursor-pointer">
          {showingBest ? 'Hide best move' : `Show best: ${move.best}`}
        </button>
      )}
    </div>
  );
};
