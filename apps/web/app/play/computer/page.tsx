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
import { Bot, RotateCcw, Flag, ArrowUpDown, Trophy, Undo2, Lightbulb } from 'lucide-react';
import { completeQuest, patchProgress } from '../../../lib/progress';
import { useAuth } from '../../../lib/useAuth';
import { Avatar } from '../../../components/ui/Avatar';

export default function PlayComputerPage() {
  const { currentThemeColors: themeColors, settings } = useAppSettings();

  const router = useRouter();
  const { user } = useAuth();
  const myName = user?.username ?? 'You';
  const myElo = user?.ratings?.fide ?? (user ? 200 : null);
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

  const [hint, setHint] = useState<{ from: string; to: string } | null>(null);
  const [hinting, setHinting] = useState(false);
  useEffect(() => { setHint(null); }, [fen]);
  useEffect(() => {
    if (!gameOver) return;
    if (moveHistory.length >= 10) completeQuest('bot');
    const color = playerSide === 'white' ? 'w' : 'b';
    const outcome = gameOver.result === '1/2-1/2' ? 'draw' : (gameOver.result === '1-0') === (color === 'w') ? 'win' : 'loss';
    if (outcome === 'win' && moveHistory.length >= 10) patchProgress(p => { p.bot += 1; });
  }, [gameOver]);

  const handleHint = async () => {
    setHinting(true);
    const asked = chess.fen();
    try {
      const best = await stockfishService.getMove(asked, 8);
      if (chess.fen() === asked) setHint({ from: best.from, to: best.to });
    } catch {} finally { setHinting(false); }
  };

  const canTakeback = !isBotThinking && !gameOver && moveHistory.length >= (playerSide === 'white' ? 2 : 3);
  const handleTakeback = () => {
    if (!canTakeback) return;
    chess.undo();
    chess.undo();
    const prev = chess.history({ verbose: true }).pop();
    setLastMove(prev ? { from: prev.from, to: prev.to } : null);
    setFen(chess.fen());
  };

  const reviewGameNow = () => {
    const id = stashComputerGame({
      moves: moveHistory,
      playerColor: playerSide === 'white' ? 'w' : 'b',
      headers: {
        White: playerSide === 'white' ? myName : `Computer · ${currentBot.name}`,
        Black: playerSide === 'black' ? myName : `Computer · ${currentBot.name}`,
        Result: gameOver!.result,
      },
    });
    router.push(`/review/${id}`);
  };

  const topColor = orientation === 'white' ? 'black' : 'white';
  const bottomColor = orientation === 'white' ? 'white' : 'black';

  const playerRow = (color: 'white' | 'black') => {
    const mine = playerSide === color;
    const active = turn === color[0] && !gameOver;
    return (
      <div className={`w-full flex items-center gap-2.5 pl-2 pr-0.5 py-1 border-l-4 ${active ? 'border-brass-500' : 'border-transparent'}`}>
        {mine ? <Avatar name={myName} url={user?.avatarUrl} /> : <span className="w-8 h-8 rounded flex items-center justify-center shrink-0 bg-wood-800 text-mint-300"><Bot className="w-5 h-5" /></span>}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold truncate">{mine ? myName : currentBot.name}<span className="ml-2 text-xs font-mono text-parchment-500">{mine ? myElo : currentBot.elo}</span></div>
          <div className="h-6"><CapturedPieces captured={color === 'white' ? whiteCaptured : blackCaptured} advantage={color === 'white' ? whiteAdvantage : blackAdvantage} /></div>
        </div>
        {!mine && isBotThinking && <span className="text-xs text-brass-400 animate-pulse font-bold">Thinking…</span>}
      </div>
    );
  };

  return (
    <div className="w-full mx-auto my-auto flex flex-col lg:flex-row lg:items-start justify-center gap-3 sm:gap-5 px-2 sm:px-4 py-2 sm:py-5">
      <div className="flex flex-col gap-1.5 w-full max-w-[min(100%,calc(100dvh-260px),640px)] min-w-[280px] mx-auto lg:mx-0">
        {playerRow(topColor)}
        <div className="flex gap-1.5 items-stretch">
          <div className="w-4 sm:w-7 shrink-0 flex flex-col">
            <EvaluationBar score={evalResult.score} text={evalResult.text} isCheckmate={evalResult.isCheckmate} orientation={orientation} />
          </div>
          <div className="flex-1 min-w-0">
            <Chessboard
              fen={fen} orientation={orientation} themeColors={themeColors}
              showCoordinates={settings.showCoordinates} highlightLastMove={settings.highlightLastMove}
              highlightLegalMoves={settings.highlightLegalMoves} autoQueen={settings.autoQueenPromotion}
              lastMove={lastMove} premove={hint} isCheck={isCheck} turn={turn}
              onMakeMove={handleMakeMove} getLegalMovesForSquare={getLegalMovesForSquare}
              disabled={!!gameOver || !isPlayerTurn || isBotThinking}
            />
          </div>
        </div>
        {playerRow(bottomColor)}
      </div>

      <div className="w-full lg:w-80 flex flex-col gap-3">
        {gameOver && (
          <div className="card !border-brass-500/60 p-4 flex flex-col gap-3 text-center animate-pop">
            <Trophy className="w-7 h-7 text-brass-400 mx-auto" />
            <div className="h2 capitalize">{gameOver.reason}</div>
            <button onClick={reviewGameNow} disabled={moveHistory.length < 2} className="btn-primary">Game Review</button>
            <button onClick={handleRestart} className="btn-secondary">Rematch</button>
          </div>
        )}

        <div className="grid grid-cols-4 gap-2">
          {[
            { label: hinting ? '…' : 'Hint', icon: Lightbulb, onClick: handleHint, disabled: hinting || !!gameOver || !isPlayerTurn || isBotThinking },
            { label: 'Undo', icon: Undo2, onClick: handleTakeback, disabled: !canTakeback },
            { label: 'Flip', icon: ArrowUpDown, onClick: handleToggleFlip, disabled: false },
            { label: 'Resign', icon: Flag, onClick: handleResign, disabled: !!gameOver || !moveHistory.length },
          ].map(({ label, icon: Icon, onClick, disabled }) => (
            <button key={label} onClick={onClick} disabled={disabled} className="btn-secondary !flex-col !gap-1 !px-1 !min-h-[52px] !text-xs"><Icon className="w-5 h-5" />{label}</button>
          ))}
        </div>

        <div className="card p-3 flex lg:flex-col gap-1.5 overflow-auto lg:h-44 font-mono text-sm">
          {moveHistory.length === 0 ? (
            <span className="text-parchment-500 text-xs">Make your first move.</span>
          ) : (
            Array.from({ length: Math.ceil(moveHistory.length / 2) }).map((_, i) => (
              <div key={i} className="flex gap-3 shrink-0 px-1"><span className="text-parchment-600 w-6">{i + 1}.</span><span className="lg:w-16">{moveHistory[i * 2]}</span><span className="lg:w-16">{moveHistory[i * 2 + 1]}</span></div>
            ))
          )}
        </div>

        <div className="card p-3 flex flex-col gap-3">
          <h2 className="h2">Opponent</h2>
          <div className="grid grid-cols-4 gap-2">
            {BOT_LEVEL_CONFIGS.map(bot => (
              <button key={bot.level} onClick={() => setBotLevel(bot.level)} title={bot.desc}
                className={`rounded-xl border py-2 flex flex-col items-center cursor-pointer transition ${botLevel === bot.level ? 'border-brass-500 bg-wood-800' : 'border-wood-800 bg-wood-950/60 hover:border-wood-600'}`}>
                <Bot className={`w-5 h-5 ${botLevel === bot.level ? 'text-brass-400' : 'text-parchment-500'}`} />
                <span className="text-xs font-mono font-bold">{bot.elo}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-parchment-400"><b className="text-parchment-100">{currentBot.name}.</b> {currentBot.desc}</p>
          <div className="grid grid-cols-2 gap-2">
            {(['white', 'black'] as const).map(side => (
              <button key={side} onClick={() => handleStartNewGame(side)} className={playerSide === side ? 'chip-on' : 'chip-off'}>New as {side}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
