'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Lightbulb, Eye, RotateCcw, ArrowRight } from 'lucide-react';
import { TrainerBoard, BOARD_WRAP } from './TrainerBoard';
import { RawPuzzle, puzzleStart, uci, THEME_INFO } from '../../lib/library';
import { soundSystem } from '../../lib/audio';
import { bandOf } from '../../lib/library';
import { patchProgress } from '../../lib/progress';
import { markDone, markServed } from '../../lib/seen';
import { useAppSettings } from '../../lib/useSettings';

interface Props {
  puzzle: RawPuzzle;
  themes: string[];
  /** called when solved (or failed in rush). flawless = no hint, no shown move, no wrong move */
  onDone: (flawless: boolean) => void;
  onNext?: () => void;
  /** rush: no help, a wrong move ends the puzzle */
  rush?: boolean;
  header?: React.ReactNode;
}

/** Mount with a key per puzzle so state resets between puzzles. */
export function PuzzlePlayer({ puzzle, themes, onDone, onNext, rush, header }: Props) {
  const [start] = useState(() => puzzleStart(puzzle));
  const line = puzzle[1].split(' ').slice(1);
  const [fen, setFen] = useState(start.fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string }>(start.lastMove);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<'play' | 'wrong' | 'done'>('play');
  const [help, setHelp] = useState<0 | 1 | 2>(0);
  const [clean, setClean] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { markServed(puzzle); }, [puzzle]);
  const { settings } = useAppSettings();
  useEffect(() => {
    if (status !== 'done' || !clean || rush || !onNext || !settings.puzzleAutoNext) return;
    const t = setTimeout(onNext, 1200);
    return () => clearTimeout(t);
  }, [status]);
  const game = new Chess(fen);
  const expected = line[step] ? uci(line[step]) : null;

  const sound = (g: Chess, m: { captured?: string; promotion?: string }) =>
    soundSystem.playMoveEvent({ check: g.inCheck(), captured: !!m.captured, promotion: !!m.promotion });

  const onMove = (from: string, to: string, promotion?: string) => {
    if (status !== 'play') return;
    const g = new Chess(fen);
    let m;
    try { m = g.move({ from, to, promotion: promotion || 'q' }); } catch { return; }
    sound(g, m);
    setFen(g.fen()); setLastMove({ from, to });
    if (m.lan !== line[step] && !g.isCheckmate()) { // any mate counts
      setClean(false);
      setStatus('wrong');
      if (rush) { onDone(false); return; }
      timer.current = setTimeout(() => { setFen(fen); setLastMove(lastMove); setStatus('play'); }, 700);
      return;
    }
    setHelp(0);
    if (g.isCheckmate() || step + 1 >= line.length) { setStatus('done');
      markDone(puzzle);
      if (clean) patchProgress(s => {
        s.solved += 1;
        const band = bandOf(puzzle[2]);
        s.bands[band] = (s.bands[band] ?? 0) + 1;
        puzzle[3].forEach(t => { s.themes[themes[t]] = (s.themes[themes[t]] ?? 0) + 1; });
      });
      onDone(clean); return; }
    timer.current = setTimeout(() => {
      const after = new Chess(g.fen());
      const reply = after.move(uci(line[step + 1]));
      sound(after, reply);
      setFen(after.fen()); setLastMove({ from: reply.from, to: reply.to }); setStep(step + 2);
    }, 350);
  };

  const reset = () => { clearTimeout(timer.current); setFen(start.fen); setLastMove(start.lastMove); setStep(0); setStatus('play'); setHelp(0); setClean(true); };
  const ask = (level: 1 | 2) => { setHelp(level); setClean(false); };
  const myTurn = status === 'play' && game.turn() === start.solver;

  const side = start.solver === 'w' ? 'White' : 'Black';
  const banner =
    status === 'wrong' ? ['bg-salon-crimson/20 border-salon-crimson/60', 'Not that one.', rush ? 'One life lost.' : 'The piece goes back. Try again.']
    : status === 'done' && clean ? ['bg-mint-600/30 border-mint-500', 'Flawless.', 'Solved with no help and no mistakes.']
    : status === 'done' ? ['bg-wood-850 border-brass-600', 'Solved, but not flawless.', 'Retry it clean to complete it.']
    : ['bg-wood-900 border-wood-800', `${side} to move`, help === 1 ? `Hint: look at the piece on ${expected?.from}.` : help === 2 ? `Move ${expected?.from} to ${expected?.to}.` : 'Find the best move.'];

  return (
    <div className="flex flex-col lg:flex-row gap-5 lg:items-start">
      <div className={BOARD_WRAP}>
        <TrainerBoard game={game} orientation={start.solver === 'w' ? 'white' : 'black'} lastMove={lastMove} onMove={onMove}
          disabled={!myTurn} arrow={help === 2 && myTurn ? expected : null} />
      </div>
      <div className="flex-1 flex flex-col gap-3 min-w-0">
        {header}
        <div className={`h-24 rounded-xl border p-4 overflow-hidden ${banner[0]}`} aria-live="polite">
          <div className="h2">{banner[1]}</div>
          <div className="text-sm text-parchment-300">{banner[2]}</div>
        </div>
        <div className="h-5 text-xs text-parchment-500 truncate">
          {settings.puzzleShowRating || status === 'done' ? `Rated ${puzzle[2]}` : 'Rating hidden'}{status === 'done' && puzzle[3].length ? `: ${puzzle[3].map(t => THEME_INFO[themes[t]]?.[0]).join(', ')}` : ''}
        </div>
        {!rush && (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-secondary" onClick={() => ask(1)} disabled={status === 'done'}><Lightbulb className="w-4 h-4" />Hint</button>
            <button className="btn-secondary" onClick={() => ask(2)} disabled={status === 'done'}><Eye className="w-4 h-4" />Show move</button>
            <button className="btn-secondary" onClick={reset}><RotateCcw className="w-4 h-4" />Retry</button>
            <button className="btn-primary" onClick={onNext} disabled={!onNext}>Next puzzle<ArrowRight className="w-4 h-4" /></button>
          </div>
        )}
      </div>
    </div>
  );
}
