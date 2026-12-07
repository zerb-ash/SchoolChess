'use client';
import React, { useMemo, useState, useEffect } from 'react';
import { Chess, Square } from 'chess.js';
import { PieceSvg, PieceSymbol } from '../board/PieceSvg';
import { CLASS_META } from '../../lib/review/types';
import { MoveClass, ReviewArrow } from '../../lib/review/types';

const FILES = 'abcdefgh';

interface Props {
  fen: string;
  orientation: 'white' | 'black';
  lastMove?: { from: string; to: string } | null;
  arrows?: ReviewArrow[];
  badge?: { square: string; cls: MoveClass } | null;
  mateSquare?: string | null;
  interactive?: boolean;
  onMove?: (from: string, to: string) => void;
}

const ARROW_COLOR: Record<string, string> = { best: '#8fb339', played: '#e58f2a', alt: '#5c8bb0' };

export const ReviewBoard: React.FC<Props> = ({ fen, orientation, lastMove, arrows = [], badge, mateSquare, interactive, onMove }) => {
  const game = useMemo(() => new Chess(fen), [fen]);
  const board = useMemo(() => game.board(), [game]);
  const [sel, setSel] = useState<Square | null>(null);
  useEffect(() => setSel(null), [fen]);
  const targets = useMemo(
    () => new Set(sel ? game.moves({ square: sel, verbose: true }).map((m) => m.to) : []),
    [sel, game]
  );
  const click = (sq: Square, own: boolean) => {
    if (!interactive) return;
    if (sel && targets.has(sq)) { onMove?.(sel, sq); setSel(null); }
    else if (own && sel !== sq) setSel(sq);
    else setSel(null);
  };
  const flip = orientation === 'black';
  const pos = (sq: string) => {
    let f = FILES.indexOf(sq[0]);
    let r = 8 - parseInt(sq[1], 10);
    if (flip) { f = 7 - f; r = 7 - r; }
    return { x: f * 12.5 + 6.25, y: r * 12.5 + 6.25, f, r };
  };

  const cells = [];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const rr = flip ? 7 - r : r;
      const ff = flip ? 7 - f : f;
      const sq = (FILES[ff] + (8 - rr)) as Square;
      const p = board[rr][ff];
      const dark = (rr + ff) % 2 === 1;
      const hl = lastMove && (lastMove.from === sq || lastMove.to === sq);
      cells.push(
        <div
          key={sq}
          className={`relative ${interactive ? 'cursor-pointer' : ''}`}
          onClick={() => click(sq, !!p && p.color === game.turn())}
          style={{ background: dark ? 'var(--board-dark)' : 'var(--board-light)' }}
        >
          {hl && <div className="absolute inset-0" style={{ background: badge && (badge.square === sq || badge.cls === 'brilliant') ? CLASS_META[badge.cls].color + (badge.square === sq ? 'AA' : '80') : 'rgba(212,175,55,0.45)' }} />}
          {mateSquare === sq && <div className="absolute inset-0" style={{ background: 'rgba(202,52,49,0.75)' }} />}
          {badge?.cls === 'brilliant' && badge.square === sq && (
            <div key={'ring' + fen} className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="review-ring w-full h-full rounded-full border-[3px]" style={{ borderColor: CLASS_META.brilliant.color }} />
            </div>
          )}
          {sel === sq && <div className="absolute inset-0" style={{ background: 'rgba(120,200,120,0.5)' }} />}
          {targets.has(sq) && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className={p ? 'w-[88%] h-[88%] rounded-full border-4 border-black/25' : 'w-[28%] h-[28%] rounded-full bg-black/25'} />
            </div>
          )}
          {f === 0 && (
            <span className="absolute top-0.5 left-0.5 text-[9px] font-bold opacity-60" style={{ color: dark ? 'var(--board-light)' : 'var(--board-dark)' }}>
              {8 - rr}
            </span>
          )}
          {r === 7 && (
            <span className="absolute bottom-0 right-0.5 text-[9px] font-bold opacity-60" style={{ color: dark ? 'var(--board-light)' : 'var(--board-dark)' }}>
              {FILES[ff]}
            </span>
          )}
          {p && (
            <div key={badge?.cls === 'brilliant' && badge.square === sq ? 'land' + fen : 'p'} className={`absolute inset-0 flex items-center justify-center ${badge?.cls === 'brilliant' && badge.square === sq ? 'review-land' : ''}`}>
              <PieceSvg piece={(p.color + p.type.toUpperCase()) as PieceSymbol} />
            </div>
          )}
        </div>
      );
    }
  }

  const bp = badge ? pos(badge.square) : null;

  return (
    <div className="relative w-full aspect-square board-border rounded-sm select-none">
      <div className="absolute inset-0 overflow-hidden">
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">{cells}</div>
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100">
        <defs>
          {Object.entries(ARROW_COLOR).map(([k, c]) => (
            <marker key={k} id={`ah-${k}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto">
              <path d="M0 0 L10 5 L0 10 z" fill={c} />
            </marker>
          ))}
        </defs>
        {arrows.map((a, i) => {
          const s = pos(a.from), e = pos(a.to);
          // Knight moves bend: long leg first, then the short leg into the target.
          const adf = Math.abs(e.f - s.f), adr = Math.abs(e.r - s.r);
          const corner = adf * adr === 2 ? (adf === 2 ? { x: e.x, y: s.y } : { x: s.x, y: e.y }) : null;
          const from = corner ?? s; // start of the final segment
          const dx = e.x - from.x, dy = e.y - from.y, len = Math.hypot(dx, dy) || 1;
          const ex = e.x - (dx / len) * 3.2, ey = e.y - (dy / len) * 3.2;
          const points = [s, ...(corner ? [corner] : []), { x: ex, y: ey }].map(p => `${p.x},${p.y}`).join(' ');
          return (
            <polyline key={i} points={points} fill="none" stroke={ARROW_COLOR[a.kind]} strokeWidth={2.3}
              strokeLinecap="round" strokeLinejoin="round" opacity={0.85} markerEnd={`url(#ah-${a.kind})`} />
          );
        })}
      </svg>
      </div>
      {mateSquare && (() => { const mp = pos(mateSquare); return (
        <div className="absolute pointer-events-none flex items-center justify-center rounded-full bg-[#ca3431] text-white font-bold border-2 border-white shadow-md"
          style={{ left: `${(mp.f + 1) * 12.5}%`, top: `${mp.r * 12.5}%`, width: '4.6%', aspectRatio: '1', transform: 'translate(-78%, -22%)', fontSize: 'clamp(9px, 1.6vw, 16px)' }}>#</div>
      ); })()}
      {badge && bp && (
        <img
          src={`/review-icons/${badge.cls}.png`}
          alt={CLASS_META[badge.cls].label}
          draggable={false}
          className={`absolute pointer-events-none drop-shadow-md ${badge.cls === 'brilliant' ? 'review-badge-pop' : ''}`}
          style={{ left: `${(bp.f + 1) * 12.5}%`, top: `${bp.r * 12.5}%`, width: '4.6%', aspectRatio: '1', transform: 'translate(-78%, -22%)' }}
        />
      )}
    </div>
  );
};
