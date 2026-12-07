'use client';

import React, { useState, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MoveArrow } from './MoveArrow';
import { PieceSvg, PieceSymbol } from './PieceSvg';
import { BoardThemeColors } from '../../lib/useSettings';
import { soundSystem } from '../../lib/audio';

export interface ChessboardProps {
  fen: string;
  orientation?: 'white' | 'black';
  themeColors: BoardThemeColors;
  showCoordinates?: boolean;
  highlightLastMove?: boolean;
  highlightLegalMoves?: boolean;
  lastMove?: { from: string; to: string } | null;
  premove?: { from: string; to: string } | null;
  isCheck?: boolean;
  turn?: 'w' | 'b';
  myColor?: 'w' | 'b';
  autoQueen?: boolean;
  animationSpeed?: 'fast' | 'normal' | 'instant';
  onMakeMove?: (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => void;
  onCancelPremove?: () => void;
  getLegalMovesForSquare?: (square: string) => string[];
  disabled?: boolean;
  /** teaching / hint arrow */
  arrow?: { from: string; to: string } | null;
}

function parseFenBoard(fen: string): (PieceSymbol | null)[][] {
  const [boardPart] = fen.split(' ');
  const rows = boardPart.split('/');
  const board: (PieceSymbol | null)[][] = [];

  for (const row of rows) {
    const rowPieces: (PieceSymbol | null)[] = [];
    for (const char of row) {
      if (char >= '1' && char <= '8') {
        const emptyCount = parseInt(char, 10);
        for (let i = 0; i < emptyCount; i++) rowPieces.push(null);
      } else {
        const isWhite = char === char.toUpperCase();
        const color = isWhite ? 'w' : 'b';
        rowPieces.push(`${color}${char.toUpperCase()}` as PieceSymbol);
      }
    }
    board.push(rowPieces);
  }
  return board;
}

export const Chessboard: React.FC<ChessboardProps> = ({
  fen,
  orientation = 'white',
  themeColors,
  showCoordinates = true,
  highlightLastMove = true,
  highlightLegalMoves = true,
  lastMove = null,
  premove = null,
  isCheck = false,
  turn = 'w',
  myColor,
  autoQueen = false,
  animationSpeed = 'normal',
  onMakeMove,
  onCancelPremove,
  getLegalMovesForSquare,
  disabled = false,
  arrow = null,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const [redSquares, setRedSquares] = useState<Set<string>>(new Set());

  const [dragState, setDragState] = useState<{
    piece: PieceSymbol;
    fromSquare: string;
    currX: number;
    currY: number;
    hasMoved: boolean;
  } | null>(null);

  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  // The dragged piece is moved by writing its transform directly: no React render per pointer event.
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0, size: 0 });
  const placeGhost = () => {
    const g = ghostRef.current, { x, y, size } = pointerRef.current;
    if (g) g.style.transform = `translate3d(${x - size / 2}px, ${y - size / 2}px, 0)`;
  };
  const setGhost = useCallback((el: HTMLDivElement | null) => { ghostRef.current = el; placeGhost(); }, []);
  const pointerDownRef = useRef<{
    startX: number;
    startY: number;
    square: string;
    piece: PieceSymbol | null;
    pointerType?: string;
  } | null>(null);

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const wasLongPressRef = useRef(false);
  const lastTapRef = useRef<{ square: string; time: number } | null>(null);

  const canSelectPiece = (piece: PieceSymbol | null) => {
    if (!piece) return false;
    if (myColor) {
      return piece.startsWith(myColor);
    }
    return piece.startsWith(turn);
  };

  const toggleRedSquare = (square: string) => {
    setRedSquares((prev) => {
      const next = new Set(prev);
      if (next.has(square)) next.delete(square);
      else next.add(square);
      return next;
    });
  };

  const clearRedSquares = () => {
    if (redSquares.size > 0) setRedSquares(new Set());
  };

  const boardMatrix = useMemo(() => parseFenBoard(fen), [fen]);

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

  const displayFiles = orientation === 'white' ? files : [...files].reverse();
  const displayRanks = orientation === 'white' ? ranks : [...ranks].reverse();

  const legalDestinations = useMemo(() => {
    const activeSquare = dragState?.fromSquare || selectedSquare;
    if (!activeSquare || !getLegalMovesForSquare) return [];
    return getLegalMovesForSquare(activeSquare);
  }, [dragState?.fromSquare, selectedSquare, getLegalMovesForSquare]);

  function getIndicesFromSquare(sq: string): [number, number] {
    const fileChar = sq[0];
    const rankChar = sq[1];
    const fileIdx = files.indexOf(fileChar);
    const rankIdx = 8 - parseInt(rankChar, 10);
    return [fileIdx, rankIdx];
  }

  const getSquareFromCoords = (clientX: number, clientY: number): string | null => {
    if (!boardRef.current) return null;
    const rect = boardRef.current.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;

    if (relX >= 0 && relX <= rect.width && relY >= 0 && relY <= rect.height) {
      const col = Math.floor((relX / rect.width) * 8);
      const row = Math.floor((relY / rect.height) * 8);
      if (col >= 0 && col < 8 && row >= 0 && row < 8) {
        return `${displayFiles[col]}${displayRanks[row]}`;
      }
    }
    return null;
  };

  const executeMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (onMakeMove) {
      onMakeMove(from, to, promotion);
      clearRedSquares();
    }
  };

  const handlePromotionSelect = (promo: 'q' | 'r' | 'b' | 'n') => {
    if (pendingPromotion) {
      executeMove(pendingPromotion.from, pendingPromotion.to, promo);
      setPendingPromotion(null);
      setSelectedSquare(null);
      setHoveredSquare(null);
    }
  };

  const tryMove = (from: string, to: string): boolean => {
    if (legalDestinations.length > 0 && !legalDestinations.includes(to)) return false;

    const isWhitePawn = from[1] === '7' && to[1] === '8';
    const isBlackPawn = from[1] === '2' && to[1] === '1';
    const [fileIdx, rankIdx] = getIndicesFromSquare(from);
    const movingPiece = boardMatrix[rankIdx]?.[fileIdx];

    if (movingPiece && movingPiece.endsWith('P') && (isWhitePawn || isBlackPawn)) {
      if (autoQueen || (myColor && myColor !== turn)) {
        executeMove(from, to, 'q');
        setSelectedSquare(null);
        setHoveredSquare(null);
        return true;
      }
      setPendingPromotion({ from, to });
      return true;
    }

    executeMove(from, to);
    setSelectedSquare(null);
    setHoveredSquare(null);
    return true;
  };

  const handleTapSquare = (square: string) => {
    if (disabled || pendingPromotion || !square) return;

    // Clicking the piece just premoved (or its premove destination) cancels the premove
    if (premove && onCancelPremove && (square === premove.from || square === premove.to)) {
      onCancelPremove();
      setSelectedSquare(null);
      return;
    }

    const [fileIdx, rankIdx] = getIndicesFromSquare(square);
    const piece = boardMatrix[rankIdx]?.[fileIdx] ?? null;

    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      if (tryMove(selectedSquare, square)) {
        return;
      }
      if (piece && canSelectPiece(piece)) {
        setSelectedSquare(square);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (piece && canSelectPiece(piece)) {
      setSelectedSquare(square);
    }
  };

  const handlePointerDown = (e: React.PointerEvent, square: string, piece: PieceSymbol | null) => {
    if (disabled || pendingPromotion) return;

    if (e.button === 2) {
      if (premove && onCancelPremove) {
        onCancelPremove();
      }
      return;
    }

    wasLongPressRef.current = false;
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    // Long press detection ONLY for touch/pen users (400ms hold)
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      longPressTimerRef.current = setTimeout(() => {
        wasLongPressRef.current = true;
        toggleRedSquare(square);
      }, 400);
    }

    pointerDownRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      square,
      piece,
      pointerType: e.pointerType,
    };
    const board = boardRef.current;
    if (!board) return;
    pointerRef.current = { x: e.clientX, y: e.clientY, size: board.clientWidth / 8 };
    // pick the piece up on press, so it is under the cursor from the first frame
    if (piece && canSelectPiece(piece)) {
      board.setPointerCapture(e.pointerId);
      setDragState({ piece, fromSquare: square, currX: e.clientX, currY: e.clientY, hasMoved: false });
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const down = pointerDownRef.current;
    if (!down) return;
    pointerRef.current.x = e.clientX;
    pointerRef.current.y = e.clientY;
    placeGhost();
    if (!dragState) return;

    if (!dragState.hasMoved && Math.hypot(e.clientX - down.startX, e.clientY - down.startY) <= 3) return;
    if (!dragState.hasMoved) {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      setDragState({ ...dragState, hasMoved: true });
    }
    setHoveredSquare(getSquareFromCoords(e.clientX, e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    const down = pointerDownRef.current;
    pointerDownRef.current = null;

    if (!down || wasLongPressRef.current) {
      setDragState(null);
      return;
    }

    const targetSquare = getSquareFromCoords(e.clientX, e.clientY) || down.square;

    // Fast double tap detection ONLY on touch/pen devices
    if (down.pointerType === 'touch' || down.pointerType === 'pen') {
      const now = Date.now();
      if (lastTapRef.current && lastTapRef.current.square === targetSquare && now - lastTapRef.current.time < 300) {
        lastTapRef.current = null;
        toggleRedSquare(targetSquare);
        return;
      }
      lastTapRef.current = { square: targetSquare, time: now };
    }

    if (dragState && dragState.hasMoved) {
      setDragState(null);
      setHoveredSquare(null);

      if (targetSquare && targetSquare !== dragState.fromSquare) {
        if (!tryMove(dragState.fromSquare, targetSquare)) {
          setSelectedSquare(null);
        }
      } else {
        if (premove && onCancelPremove && (dragState.fromSquare === premove.from || dragState.fromSquare === premove.to)) {
          onCancelPremove();
        }
        setSelectedSquare(null);
      }
    } else {
      setDragState(null);
      setHoveredSquare(null);
      handleTapSquare(targetSquare);
    }
  };

  const handlePointerCancel = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    pointerDownRef.current = null;
    setDragState(null);
    setHoveredSquare(null);
  };

  return (
    <div
      ref={boardRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className="relative w-full max-w-[620px] aspect-square select-none board-border rounded-xl overflow-hidden bg-wood-950 touch-none"
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const square = `${file}${rank}`;
            const isLight = (files.indexOf(file) + parseInt(rank, 10)) % 2 !== 0;
            const bg = isLight ? 'var(--board-light, #f0d9b5)' : 'var(--board-dark, #b58863)';

            const [sourceFileIdx, sourceRankIdx] = getIndicesFromSquare(square);
            const piece = boardMatrix[sourceRankIdx]?.[sourceFileIdx] ?? null;

            const isSelected = selectedSquare === square;
            const isDestination = highlightLegalMoves && legalDestinations.includes(square);
            const isLastMoveSquare =
              highlightLastMove && lastMove && (lastMove.from === square || lastMove.to === square);
            const isKingInCheck =
              isCheck && piece && piece.endsWith('K') && piece.startsWith(turn);
            const isBeingDragged = dragState?.fromSquare === square;
            const isHoveredDestination = isDestination && hoveredSquare === square;

            const isRedHighlighted = redSquares.has(square);
            const isPremoveSquare = premove && (premove.from === square || premove.to === square);

            return (
              <div
                key={square}
                onContextMenu={(e) => {
                  e.preventDefault();
                  toggleRedSquare(square);
                  if (premove && onCancelPremove) {
                    onCancelPremove();
                  }
                }}
                onPointerDown={(e) => handlePointerDown(e, square, piece)}
                style={{ backgroundColor: bg }}
                className="chess-square group relative select-none"
              >
                {/* Premove queued indicator */}
                {isPremoveSquare && (
                  <div className="absolute inset-0 bg-blue-500/30 border-2 border-blue-400 border-dashed pointer-events-none z-10 animate-pulse" />
                )}

                {/* User manual red square highlight (Right click / 2 fast clicks / long press) */}
                {isRedHighlighted && (
                  <div className="absolute inset-0 bg-red-600/40 border-2 border-red-500/80 pointer-events-none z-10 animate-fadeIn" />
                )}

                {/* Last move highlight */}
                {isLastMoveSquare && (
                  <div className="absolute inset-0 pointer-events-none" style={{ background: 'rgb(var(--hl) / 0.45)' }} />
                )}

                {/* Selected square highlight */}
                {isSelected && (
                  <div className="absolute inset-0 bg-black/20 pointer-events-none" />
                )}

                {/* Hovered legal target square */}
                {isHoveredDestination && (
                  <div className="absolute inset-0 bg-brass-400/40 border-2 border-brass-300 pointer-events-none" />
                )}

                {/* Check alert on King */}
                {isKingInCheck && (
                  <div className="absolute inset-0 bg-radial from-red-600/70 to-red-500/20 border-2 border-red-500 animate-pulse pointer-events-none" />
                )}

                {/* Coordinates */}
                {showCoordinates && (
                  <>
                    {fIdx === 0 && (
                      <span
                        className="absolute top-0.5 left-1 text-[10px] sm:text-xs font-bold opacity-70 pointer-events-none"
                        style={{ color: isLight ? 'var(--board-dark, #b58863)' : 'var(--board-light, #f0d9b5)' }}
                      >
                        {rank}
                      </span>
                    )}
                    {rIdx === 7 && (
                      <span
                        className="absolute bottom-0.5 right-1 text-[10px] sm:text-xs font-bold opacity-70 pointer-events-none"
                        style={{ color: isLight ? 'var(--board-dark, #b58863)' : 'var(--board-light, #f0d9b5)' }}
                      >
                        {file}
                      </span>
                    )}
                  </>
                )}

                {/* Chess Piece on board */}
                {piece && (
                  <div
                    className={`w-full h-full flex items-center justify-center select-none ${
                      isBeingDragged ? 'opacity-0' : ''
                    }`}
                  >
                    <PieceSvg piece={piece} />
                  </div>
                )}

                {/* Destination dot / capture ring */}
                {isDestination && !isHoveredDestination && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    {piece ? (
                      <div className="w-4/5 h-4/5 rounded-full border-4 border-black/30 animate-scale" />
                    ) : (
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-black/30" />
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {arrow && <MoveArrow from={arrow.from} to={arrow.to} flipped={orientation === 'black'} />}

      {/* Dragged piece: portalled to <body> so no parent transform can offset it */}
      {dragState && createPortal(
        <div
          ref={setGhost}
          style={{ position: 'fixed', left: 0, top: 0, width: pointerRef.current.size, height: pointerRef.current.size, pointerEvents: 'none', zIndex: 9999, willChange: 'transform' }}
          className="flex items-center justify-center cursor-grabbing"
        >
          <PieceSvg piece={dragState.piece} />
        </div>,
        document.body
      )}

      {/* Pawn Promotion Dialog */}
      {pendingPromotion && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center z-50 animate-fadeIn backdrop-blur-sm">
          <div className="bg-wood-900 border border-brass-500/40 p-5 rounded-2xl shadow-2xl flex flex-col items-center gap-4">
            <h3 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-200">
              Promote Pawn
            </h3>
            <div className="flex gap-3">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => {
                const promoPiece = `${turn}${promo.toUpperCase()}` as PieceSymbol;
                return (
                  <button
                    key={promo}
                    onClick={() => handlePromotionSelect(promo)}
                    className="w-16 h-16 sm:w-20 sm:h-20 bg-wood-950 hover:bg-wood-850 border border-wood-700 hover:border-brass-400 rounded-xl p-2 transition-all hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer shadow-md"
                  >
                    <PieceSvg piece={promoPiece} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
