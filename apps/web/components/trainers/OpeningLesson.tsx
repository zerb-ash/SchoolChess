'use client';
import React, { useEffect, useState } from 'react';
import { Chess, Move } from 'chess.js';
import { Check, ChevronLeft, ChevronRight, Eye, RotateCcw } from 'lucide-react';
import { TrainerBoard, BOARD_WRAP } from './TrainerBoard';
import { completeQuest, patchProgress } from '../../lib/progress';
import { soundSystem } from '../../lib/audio';

export interface Lesson { name: string; moves: string; side: 'w' | 'b'; idea?: string }

const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const;
function explain(m: Move): string {
  const who = m.color === 'w' ? 'White' : 'Black';
  if (m.san.startsWith('O-O')) return `${who} castles ${m.san.startsWith('O-O-O') ? 'queenside' : 'kingside'}: the king gets safe and a rook joins in.`;
  let s = m.captured ? `${who}'s ${PIECE[m.piece]} takes the ${PIECE[m.captured]} on ${m.to}` : `${who}'s ${PIECE[m.piece]} goes to ${m.to}`;
  if (m.san.includes('+')) s += ', giving check';
  else if (!m.captured && m.piece === 'p' && ['d4', 'd5', 'e4', 'e5'].includes(m.to)) s += ', claiming the centre';
  else if ((m.piece === 'n' || m.piece === 'b') && (m.from[1] === '1' || m.from[1] === '8')) s += ', developing a piece';
  return s + '.';
}

/** Step 1: walk through the line with arrows. Step 2: play it from memory. Only a clean run completes it. */
export function OpeningLesson({ lesson, onBack }: { lesson: Lesson; onBack: () => void }) {
  const sans = lesson.moves.split(' ');
  const [side, setSide] = useState(lesson.side);
  const [phase, setPhase] = useState<'learn' | 'test'>('learn');
  const [ply, setPly] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [shown, setShown] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);

  const game = new Chess();
  let last: Move | null = null;
  for (const san of sans.slice(0, ply)) last = game.move(san);
  const done = ply >= sans.length;
  const next = done ? null : new Chess(game.fen()).move(sans[ply]);
  const myTurn = !done && game.turn() === side;
  const clean = mistakes === 0;

  const forward = () => {
    if (!next) return;
    soundSystem.playMoveEvent({ check: next.san.includes('+'), captured: !!next.captured, promotion: !!next.promotion });
    setPly(ply + 1); setShown(false); setWrong(null);
  };

  useEffect(() => {
    if (phase !== 'test' || done || myTurn) return;
    const t = setTimeout(forward, 450);
    return () => clearTimeout(t);
  }, [phase, ply, side]);

  useEffect(() => {
    if (phase !== 'test' || !done || !clean) return;
    completeQuest('train');
    patchProgress(p => {
      if (!p.lines.includes(lesson.name)) p.lines.push(lesson.name);
      p.lineRuns[lesson.name] = (p.lineRuns[lesson.name] ?? 0) + 1;
    });
  }, [phase, done]);

  const restart = (to: 'learn' | 'test') => { setPhase(to); setPly(0); setMistakes(0); setShown(false); setWrong(null); };

  const onMove = (from: string, to: string, promotion?: string) => {
    let m;
    try { m = new Chess(game.fen()).move({ from, to, promotion: promotion || 'q' }); } catch { return; }
    if (next && m.from === next.from && m.to === next.to) { forward(); return; }
    setWrong(m.san);
    if (phase === 'test') setMistakes(mistakes + 1);
  };

  const title = phase === 'learn'
    ? (done ? 'That is the whole line.' : `Move ${Math.floor(ply / 2) + 1}: ${next!.san}`)
    : done ? (clean ? 'Flawless. Opening completed.' : 'Finished, but not flawless.')
    : wrong ? `${wrong} is not the move.` : myTurn ? 'Your move, from memory.' : 'Opponent replies…';
  const body = phase === 'learn'
    ? (done ? 'Now play it yourself with no help to complete it.' : wrong ? `Follow the arrow: ${next!.san}.` : explain(next!))
    : done ? (clean ? 'No help, no mistakes.' : 'Play it again with no help to complete it.')
    : shown && next ? `Move ${next.from} to ${next.to}. This run no longer counts.`
    : clean ? 'No help. One wrong move and the run does not count.' : 'This run will not count. Finish it, or restart.';

  return (
    <div className="flex flex-col lg:flex-row gap-5 lg:items-start">
      <div className={BOARD_WRAP}>
        <TrainerBoard game={game} orientation={side === 'w' ? 'white' : 'black'} lastMove={last} onMove={onMove}
          disabled={done || (phase === 'test' && !myTurn)} arrow={next && (phase === 'learn' || shown) ? next : null} />
      </div>
      <div className="flex-1 flex flex-col gap-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button onClick={onBack} className="chip-off inline-flex items-center gap-1"><ChevronLeft className="w-3.5 h-3.5" />Library</button>
          <div className="flex gap-1.5">
            {(['w', 'b'] as const).map(c => <button key={c} onClick={() => { setSide(c); restart(phase); }} className={side === c ? 'chip-on' : 'chip-off'}>Play {c === 'w' ? 'White' : 'Black'}</button>)}
          </div>
        </div>
        <div>
          <h2 className="h2">{lesson.name}</h2>
          {lesson.idea && <p className="text-sm text-parchment-400">{lesson.idea}</p>}
        </div>
        <div className="grid grid-cols-2 border-b border-wood-800 text-sm font-semibold">
          <button onClick={() => restart('learn')} className={`h-10 border-b-2 cursor-pointer ${phase === 'learn' ? 'border-brass-500' : 'border-transparent text-parchment-500'}`}>1. Learn it</button>
          <button onClick={() => restart('test')} className={`h-10 border-b-2 cursor-pointer ${phase === 'test' ? 'border-brass-500' : 'border-transparent text-parchment-500'}`}>2. Play from memory</button>
        </div>
        <div className={`h-28 overflow-hidden rounded-xl border p-4 ${phase === 'test' && done && clean ? 'bg-mint-600/30 border-mint-500' : phase === 'test' && (wrong || (done && !clean)) ? 'bg-salon-crimson/20 border-salon-crimson/60' : 'bg-wood-900 border-wood-800'}`} aria-live="polite">
          <div className="h2 flex items-center gap-2">{phase === 'test' && done && clean && <Check className="w-5 h-5" />}{title}</div>
          <div className="text-sm text-parchment-300">{body}</div>
        </div>
        <div className="h-1.5 rounded-full bg-wood-800 overflow-hidden"><div className="h-full bg-brass-500 transition-all" style={{ width: `${(ply / sans.length) * 100}%` }} /></div>
        <div className="card h-24 overflow-y-auto p-3 flex flex-wrap content-start gap-x-3 gap-y-1 text-sm font-mono">
          {sans.slice(0, ply).map((h, i) => <span key={i}>{i % 2 === 0 ? `${i / 2 + 1}. ` : ''}{h}</span>)}
        </div>
        {phase === 'learn' ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-secondary" disabled={ply === 0} onClick={() => { setPly(ply - 1); setWrong(null); }}><ChevronLeft className="w-4 h-4" />Back</button>
            {done
              ? <button className="btn-primary" onClick={() => restart('test')}>Play from memory</button>
              : <button className="btn-primary" onClick={forward}>Next move<ChevronRight className="w-4 h-4" /></button>}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-secondary" disabled={!myTurn} onClick={() => { setShown(true); setMistakes(mistakes + 1); }}><Eye className="w-4 h-4" />Show move</button>
            <button className="btn-secondary" onClick={() => restart('test')}><RotateCcw className="w-4 h-4" />Restart</button>
          </div>
        )}
      </div>
    </div>
  );
}
