'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { stashComputerGame } from '../../../lib/review/api';
import { Chess } from 'chess.js';
import { Chessboard } from '../../../components/board/Chessboard';
import { CapturedPieces } from '../../../components/board/CapturedPieces';
import { EvaluationBar } from '../../../components/board/EvaluationBar';
import { computeCapturedPieces } from '../../../lib/chessCaptured';
import { useAppSettings } from '../../../lib/useSettings';
import { soundSystem } from '../../../lib/audio';
import { evaluatePosition, PositionEvaluation } from '@schoolchess/chess-core';
import { stockfishService, BOT_LEVEL_CONFIGS, BotLevelConfig } from '../../../lib/stockfishService';
import { Bot, RotateCcw, Flag, ArrowUpDown, Clock, Trophy, ChevronRight, Zap } from 'lucide-react';

export default function PlayComputerPage() {
  const { currentThemeColors: themeColors, settings } = useAppSettings();

  const router = useRouter();
  useEffect(() => { stockfishService.warmUp(); }, []);
  const [botLevel, setBotLevel] = useState(1);
  const [playerSide, setPlayerSide] = useState<'white' | 'black'>('white');
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const [chess] = useState(() => new Chess());
  const [fen, setFen] = useState(() => chess.fen());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [gameOver, setGameOver] = useState<{ result: string; reason: string } | null>(null);

  const botTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isExecutingBotRef = useRef(false);

  const [evalResult, setEvalResult] = useState<PositionEvaluation>({
    score: 0,
    centipawns: 0,
    text: '0.0',
    isCheckmate: false,
  });

  const orientation = boardOrientation;
  const turn = chess.turn();
  const isCheck = chess.inCheck();
  const isPlayerTurn = (playerSide === 'white' && turn === 'w') || (playerSide === 'black' && turn === 'b');

  const { whiteCaptured, blackCaptured, whiteAdvantage, blackAdvantage } = useMemo(() => {
    return computeCapturedPieces(fen);
  }, [fen]);

  // Sync orientation with playerSide unless manually flipped
  useEffect(() => {
    setBoardOrientation(playerSide);
  }, [playerSide]);

  // Evaluate position whenever FEN updates
  useEffect(() => {
    const ev = evaluatePosition(fen);
    setEvalResult(ev);

    if (chess.isGameOver()) {
      if (chess.isCheckmate()) {
        const winner = turn === 'w' ? 'Black' : 'White';
        setGameOver({ result: winner === 'White' ? '1-0' : '0-1', reason: `${winner} won by checkmate` });
        soundSystem.playGameOver();
      } else if (chess.isDraw()) {
        setGameOver({ result: '1/2-1/2', reason: 'Drawn game' });
        soundSystem.playGameOver();
      }
    }
  }, [fen, chess, turn]);

  // Bot move trigger
  useEffect(() => {
    const currentTurn = chess.turn();
    const isHumanTurn =
      (playerSide === 'white' && currentTurn === 'w') ||
      (playerSide === 'black' && currentTurn === 'b');

    if (gameOver || isHumanTurn || isExecutingBotRef.current) {
      return;
    }

    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
    }

    setIsBotThinking(true);
    botTimerRef.current = setTimeout(async () => {
      if (isExecutingBotRef.current || chess.isGameOver()) {
        setIsBotThinking(false);
        return;
      }

      isExecutingBotRef.current = true;
      try {
        const turnNow = chess.turn();
        const isStillBotTurn =
          (playerSide === 'white' && turnNow === 'b') ||
          (playerSide === 'black' && turnNow === 'w');

        if (!isStillBotTurn) {
          setIsBotThinking(false);
          isExecutingBotRef.current = false;
          return;
        }

        const move = await stockfishService.getMove(chess.fen(), botLevel);
        const res = chess.move({
          from: move.from,
          to: move.to,
          promotion: (move.promotion as 'q' | 'r' | 'b' | 'n') || 'q',
        });

        if (res) {
          setFen(chess.fen());
          setLastMove({ from: move.from, to: move.to });
          soundSystem.playMoveEvent({
            check: chess.inCheck(),
            promotion: !!res.promotion,
            captured: !!res.captured,
          });
        }
      } catch {
        // No legal moves
      } finally {
        isExecutingBotRef.current = false;
        setIsBotThinking(false);
      }
    }, 40);

    return () => {
      if (botTimerRef.current) {
        clearTimeout(botTimerRef.current);
      }
    };
  }, [fen, playerSide, gameOver, botLevel, chess]);

  const handleMakeMove = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (gameOver || !isPlayerTurn || isBotThinking || isExecutingBotRef.current) return;

    try {
      const res = chess.move({
        from,
        to,
        promotion: promotion || 'q',
      });

      if (res) {
        setFen(chess.fen());
        setLastMove({ from, to });
        soundSystem.playMoveEvent({
          check: chess.inCheck(),
          promotion: !!res.promotion,
          captured: !!res.captured,
        });
      }
    } catch {
      // Illegal move
    }
  };

  const getLegalMovesForSquare = (square: string): string[] => {
    if (gameOver || !isPlayerTurn || isBotThinking || isExecutingBotRef.current) return [];
    return chess.moves({ square: square as any, verbose: true }).map((m) => m.to);
  };

  const handleStartNewGame = (side: 'white' | 'black') => {
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
    }
    isExecutingBotRef.current = false;
    chess.reset();
    setFen(chess.fen());
    setLastMove(null);
    setGameOver(null);
    setIsBotThinking(false);
    setPlayerSide(side);
    setBoardOrientation(side);
  };

  const handleRestart = () => {
    handleStartNewGame(playerSide);
  };

  const handleToggleFlip = () => {
    setBoardOrientation((prev) => (prev === 'white' ? 'black' : 'white'));
  };

  const handleResign = () => {
    if (gameOver) return;
    const winner = playerSide === 'white' ? 'Black' : 'White';
    setGameOver({ result: winner === 'White' ? '1-0' : '0-1', reason: `${playerSide} resigned` });
    soundSystem.playGameOver();
  };

  const moveHistory = useMemo(() => chess.history(), [fen]);
  const currentBot = BOT_LEVEL_CONFIGS.find((b) => b.level === botLevel) || BOT_LEVEL_CONFIGS[2];

  const topColor = orientation === 'white' ? 'black' : 'white';
  const bottomColor = orientation === 'white' ? 'white' : 'black';

  const isTopPlayer = playerSide === topColor;
  const isBottomPlayer = playerSide === bottomColor;

  const topLabel = isTopPlayer
    ? `You - ${topColor === 'white' ? 'White' : 'Black'}`
    : `${currentBot.name} - ${topColor === 'white' ? 'White' : 'Black'}`;

  const bottomLabel = isBottomPlayer
    ? `You - ${bottomColor === 'white' ? 'White' : 'Black'}`
    : `${currentBot.name} - ${bottomColor === 'white' ? 'White' : 'Black'}`;

  const topElo = isTopPlayer ? 'Player' : `Elo: ${currentBot.elo}`;
  const bottomElo = isBottomPlayer ? 'Player' : `Elo: ${currentBot.elo}`;

  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 sm:gap-6 py-3 sm:py-6 px-2 sm:px-4">
      {/* Left Column: Bot Difficulty Picker */}
      <div className="w-full max-w-[min(100vw-16px,calc(100vh-220px))] sm:max-w-[540px] md:max-w-[620px] lg:max-w-none lg:w-72 flex flex-col gap-4 order-2 lg:order-1">
        <div className="bg-wood-900 border border-wood-800 rounded-2xl p-4 shadow-xl flex flex-col gap-3">
          <h2 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-300 flex items-center gap-2">
            <Bot className="w-4 h-4 text-brass-400" />
            <span>Select Bot Opponent</span>
          </h2>

          <div className="flex flex-col gap-2 max-h-[480px] overflow-y-auto pr-1">
            {BOT_LEVEL_CONFIGS.map((bot) => (
              <button
                key={bot.level}
                onClick={() => setBotLevel(bot.level)}
                className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-1 cursor-pointer ${
                  botLevel === bot.level
                    ? 'border-brass-400 bg-wood-850 shadow-md ring-1 ring-brass-400/20'
                    : 'border-wood-800 bg-wood-950/60 hover:bg-wood-850'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-parchment-100">{bot.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                      bot.level === 8
                        ? 'bg-salon-crimson/20 text-red-300 border border-salon-crimson/30 font-bold'
                        : 'bg-wood-950 text-brass-400'
                    }`}
                  >
                    ~{bot.elo} Elo
                  </span>
                </div>
                <p className="text-[10px] text-parchment-400 leading-tight">
                  {bot.desc}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Middle Column: Board & Eval Bar */}
      <div className="flex flex-col items-center w-full max-w-[min(100vw-16px,calc(100vh-220px))] sm:max-w-[540px] md:max-w-[620px] order-1 lg:order-2">
        {/* Top Header */}
        <div className="w-full flex items-center justify-between mb-1.5 sm:mb-2 px-1">
          <div className="flex items-center gap-2">
            <div
              className={`w-3 h-3 rounded-full ${
                topColor === 'black' ? 'bg-wood-950 border border-brass-500/40' : 'bg-parchment-100 shadow'
              }`}
            />
            <span className="text-xs font-serif font-bold text-parchment-300">
              {topLabel}
            </span>
            <CapturedPieces
              captured={topColor === 'white' ? whiteCaptured : blackCaptured}
              advantage={topColor === 'white' ? whiteAdvantage : blackAdvantage}
            />
            {isBotThinking && !isTopPlayer && (
              <span className="text-[10px] text-brass-400 animate-pulse font-mono flex items-center gap-1">
                <Bot className="w-3 h-3" />
                <span>Thinking...</span>
              </span>
            )}
            {turn === (topColor === 'white' ? 'w' : 'b') && !gameOver && (
              <span className="w-2 h-2 rounded-full bg-brass-400 animate-ping" />
            )}
          </div>
          <span className="text-[11px] font-mono text-parchment-400">
            {topElo}
          </span>
        </div>

        {/* Board with Eval Bar */}
        <div className="w-full flex gap-2 sm:gap-3 items-stretch justify-center">
          <div className="w-6 sm:w-8 md:w-10 shrink-0 flex flex-col">
            <EvaluationBar
              score={evalResult.score}
              text={evalResult.text}
              isCheckmate={evalResult.isCheckmate}
              orientation={orientation}
            />
          </div>

          <div className="flex-1 min-w-0">
            <Chessboard
              fen={fen}
              orientation={orientation}
              themeColors={themeColors}
              showCoordinates={settings.showCoordinates}
              highlightLastMove={settings.highlightLastMove}
              highlightLegalMoves={settings.highlightLegalMoves}
              autoQueen={settings.autoQueenPromotion}
              lastMove={lastMove}
              isCheck={isCheck}
              turn={turn}
              onMakeMove={handleMakeMove}
              getLegalMovesForSquare={getLegalMovesForSquare}
              disabled={!!gameOver || !isPlayerTurn || isBotThinking}
            />
          </div>
        </div>

        {/* Bottom Header */}
        <div className="w-full flex items-center justify-between mt-2 px-1">
          <div className="flex items-center gap-2">
            <div
              className={`w-3 h-3 rounded-full ${
                bottomColor === 'white' ? 'bg-parchment-100 shadow' : 'bg-wood-950 border border-brass-500/40'
              }`}
            />
            <span className="text-xs font-serif font-bold text-parchment-100">
              {bottomLabel}
            </span>
            <CapturedPieces
              captured={bottomColor === 'white' ? whiteCaptured : blackCaptured}
              advantage={bottomColor === 'white' ? whiteAdvantage : blackAdvantage}
            />
            {turn === (bottomColor === 'white' ? 'w' : 'b') && !gameOver && (
              <span className="w-2 h-2 rounded-full bg-brass-400 animate-ping" />
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-parchment-400">
              {bottomElo}
            </span>
            <button
              onClick={handleToggleFlip}
              className="p-1.5 bg-wood-900 hover:bg-wood-850 text-parchment-300 rounded-lg border border-wood-800 text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Flip Board View"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="text-[10px]">Flip Board</span>
            </button>
          </div>
        </div>

        {/* Game Over Banner */}
        {gameOver && (
          <div className="w-full mt-4 p-4 rounded-xl bg-wood-900 border border-brass-500/40 text-center flex items-center justify-center gap-3 animate-fadeIn shadow-2xl">
            <Trophy className="w-5 h-5 text-brass-400" />
            <span className="font-serif font-bold text-parchment-100 text-sm">
              Game Over: {gameOver.result} ({gameOver.reason})
            </span>
            <button
              onClick={() => {
                const level = BOT_LEVEL_CONFIGS.find((c) => c.level === botLevel);
                const id = stashComputerGame({
                  moves: moveHistory,
                  playerColor: playerSide === 'white' ? 'w' : 'b',
                  headers: {
                    White: playerSide === 'white' ? 'You' : `Computer${level ? ' · ' + level.name : ''}`,
                    Black: playerSide === 'black' ? 'You' : `Computer${level ? ' · ' + level.name : ''}`,
                    Result: gameOver.result,
                  },
                });
                router.push(`/review/${id}`);
              }}
              disabled={moveHistory.length < 2}
              className="ml-2 px-3 py-1.5 rounded-lg border border-brass-500/60 text-brass-300 hover:bg-brass-500/10 disabled:opacity-40 text-[11px] font-serif font-bold uppercase tracking-wider cursor-pointer"
            >
              Game Review
            </button>
          </div>
        )}
      </div>

      {/* Right Column: Move History, Play As, and Actions */}
      <div className="w-full lg:w-72 flex flex-col gap-4 order-3">
        {/* Move History */}
        <div className="bg-wood-900 border border-wood-800 rounded-xl p-4 shadow-xl flex flex-col h-[260px]">
          <h3 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-400 mb-2">
            Move History ({Math.ceil(moveHistory.length / 2)})
          </h3>

          <div className="flex-1 overflow-y-auto pr-1 space-y-1 font-mono text-xs">
            {moveHistory.length === 0 ? (
              <p className="text-parchment-500 italic text-center py-10">Make your first move...</p>
            ) : (
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                {Array.from({ length: Math.ceil(moveHistory.length / 2) }).map((_, i) => (
                  <React.Fragment key={i}>
                    <div className="flex items-center gap-2 p-1.5 rounded bg-wood-950 text-parchment-300">
                      <span className="text-parchment-500 w-4 text-right">{i + 1}.</span>
                      <span className="text-parchment-100 font-semibold">{moveHistory[i * 2]}</span>
                    </div>
                    <div className="flex items-center gap-2 p-1.5 rounded bg-wood-950 text-parchment-300">
                      {moveHistory[i * 2 + 1] ? (
                        <span className="text-parchment-100 font-semibold">{moveHistory[i * 2 + 1]}</span>
                      ) : (
                        <span className="text-parchment-500">...</span>
                      )}
                    </div>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Play As Side Selection */}
        <div className="bg-wood-900 border border-wood-800 rounded-2xl p-4 shadow-xl flex flex-col gap-2.5">
          <span className="text-[11px] font-serif font-bold uppercase tracking-wider text-parchment-400">Play As</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleStartNewGame('white')}
              className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                playerSide === 'white'
                  ? 'border-brass-400 bg-wood-850 text-parchment-100 shadow'
                  : 'border-wood-800 bg-wood-950 text-parchment-400 hover:text-parchment-200'
              }`}
            >
              <div className="w-3.5 h-3.5 rounded-full bg-parchment-100 shadow border border-wood-700" />
              <span>White</span>
            </button>
            <button
              onClick={() => handleStartNewGame('black')}
              className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                playerSide === 'black'
                  ? 'border-brass-400 bg-wood-850 text-parchment-100 shadow'
                  : 'border-wood-800 bg-wood-950 text-parchment-400 hover:text-parchment-200'
              }`}
            >
              <div className="w-3.5 h-3.5 rounded-full bg-wood-950 border border-brass-500/40" />
              <span>Black</span>
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleRestart}
            className="py-2.5 px-2 bg-wood-900 hover:bg-wood-850 text-parchment-300 rounded-xl border border-wood-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-brass-400" />
            <span>New Game</span>
          </button>

          <button
            onClick={handleResign}
            disabled={!!gameOver}
            className="py-2.5 px-2 rounded-xl border border-wood-800 bg-wood-900 hover:bg-wood-850 text-parchment-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Flag className="w-4 h-4 text-salon-crimson" />
            <span>Resign</span>
          </button>
        </div>
      </div>
    </div>
  );
}

