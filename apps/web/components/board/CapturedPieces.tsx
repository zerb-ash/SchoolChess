'use client';

import React from 'react';
import { PieceSvg, PieceSymbol } from './PieceSvg';

interface CapturedPiecesProps {
  captured: PieceSymbol[];
  advantage: number;
}

const PIECE_ORDER = ['P', 'N', 'B', 'R', 'Q'];

export const CapturedPieces: React.FC<CapturedPiecesProps> = ({ captured, advantage }) => {
  const sorted = [...captured].sort((a, b) => {
    return PIECE_ORDER.indexOf(a[1]) - PIECE_ORDER.indexOf(b[1]);
  });

  const groups = PIECE_ORDER.map(type => sorted.filter(p => p[1] === type)).filter(g => g.length);

  // A light tray so black and white pieces both read clearly; like pieces stack, different kinds do not.
  return (
    <div className="flex items-center gap-1.5 h-6 text-xs">
      {groups.length > 0 && (
        <div className="flex items-center gap-1 h-6 px-1.5 rounded-md bg-parchment-300">
          {groups.map(g => (
            <div key={g[0]} className="flex items-center -space-x-2.5">
              {g.map((p, i) => <PieceSvg key={i} piece={p} className="!w-5 !h-5 shrink-0" />)}
            </div>
          ))}
        </div>
      )}
      {advantage > 0 && <span className="font-bold text-parchment-300 text-xs tabular-nums">+{advantage}</span>}
    </div>
  );
};
