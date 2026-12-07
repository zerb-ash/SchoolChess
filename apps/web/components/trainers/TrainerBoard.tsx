'use client';
import React from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from '../board/Chessboard';
import { useAppSettings } from '../../lib/useSettings';

export function TrainerBoard({ game, orientation, lastMove, onMove, disabled, arrow }: {
  game: Chess; orientation: 'white' | 'black'; lastMove: { from: string; to: string } | null;
  onMove: (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => void; disabled?: boolean; arrow?: { from: string; to: string } | null;
}) {
  const { currentThemeColors, settings } = useAppSettings();
  return (
    <Chessboard
      fen={game.fen()} orientation={orientation} themeColors={currentThemeColors}
      showCoordinates={settings.showCoordinates} lastMove={lastMove} isCheck={game.inCheck()} turn={game.turn()}
      onMakeMove={onMove} disabled={disabled} arrow={arrow}
      getLegalMovesForSquare={sq => (disabled ? [] : game.moves({ square: sq as any, verbose: true }).map(m => m.to))}
    />
  );
}
/** Keeps the board square and fully visible on phones, tablets and desktops. */
export const BOARD_WRAP = 'w-full max-w-[min(100%,calc(100dvh-220px),600px)] min-w-[260px] mx-auto lg:mx-0 shrink-0';
