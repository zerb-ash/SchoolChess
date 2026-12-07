'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Check, ChevronLeft, RotateCcw } from 'lucide-react';
import { TrainerBoard, BOARD_WRAP } from './TrainerBoard';
import { Drill } from '../../lib/drills';
import { stockfishService } from '../../lib/stockfishService';
import { completeQuest, patchProgress } from '../../lib/progress';
import { soundSystem } from '../../lib/audio';

const GOAL = { mate: 'Checkmate', promote: 'Queen the pawn safely', draw: 'Hold the draw' };

export function EndgameDrill({ drill, onBack }: { drill: Drill; onBack: () => void }) {
  const [fen, setFen] = useState(drill.fen);
  const [last, setLast] = useState<{ from: string; to: string } | null>(null);
  const [used, setUsed] = useState(0);
  const [result, setResult] = useState<{ won: boolean; text: string } | null>(null);
  const run = useRef(0);
  const me = drill.fen.split(' ')[1] as 'w' | 'b';
  const game = new Chess(fen);
  useEffect(() => { stockfishService.warmUp(); return () => { run.current++; }; }, []);

  const finish = (won: boolean, text: string) => {
    setResult({ won, text });
    if (!won) return;
    patchProgress(p => { if (!p.drills.includes(drill.id)) p.drills.push(drill.id); });
    completeQuest('train');
  };

  /** Returns true when the drill is over. */
  const judge = (g: Chess, moves: number) => {
    if (g.isCheckmate()) { finish(g.turn() !== me, g.turn() !== me ? 'Checkmate.' : 'You got mated.'); return true; }
    if (g.isDraw()) { finish(drill.goal === 'draw', drill.goal === 'draw' ? 'Drawn. You held it.' : 'That is a draw. The win slipped.'); return true; }
    if (drill.goal === 'promote') {
      // a new queen that survived the reply counts; so does being left with only a bare king to beat
      const mine = g.board().flat().filter(p => p && p.color === me);
      if (g.turn() === me && mine.some(p => p!.type === 'q')) { finish(true, 'Promoted.'); return true; }
      if (g.turn() === me && !mine.some(p => p!.type === 'p' || p!.type === 'q')) { finish(false, 'The pawn is gone.'); return true; }
    }
    if (moves >= drill.moves && g.turn() === me) {
      finish(drill.goal === 'draw', drill.goal === 'draw' ? 'You held on long enough.' : 'Out of moves.');
      return true;
    }
    return false;
  };

  const onMove = async (from: string, to: string, promotion?: string) => {
    if (result || game.turn() !== me) return;
    const g = new Chess(fen);
    let m;
    try { m = g.move({ from, to, promotion: promotion || 'q' }); } catch { return; }
    soundSystem.playMoveEvent({ check: g.inCheck(), captured: !!m.captured, promotion: !!m.promotion });
    setFen(g.fen()); setLast({ from, to });
    const moves = used + 1;
    setUsed(moves);
    if (judge(g, moves)) return;
    const id = run.current;
    const best = await stockfishService.getMove(g.fen(), 8);
    if (id !== run.current) return;
    const reply = g.move({ from: best.from, to: best.to, promotion: (best.promotion as any) || 'q' });
    soundSystem.playMoveEvent({ check: g.inCheck(), captured: !!reply.captured, promotion: !!reply.promotion });
    setFen(g.fen()); setLast({ from: reply.from, to: reply.to });
    judge(g, moves);
  };

  const reset = () => { run.current++; setFen(drill.fen); setLast(null); setUsed(0); setResult(null); };

  return (
    <div className="flex flex-col lg:flex-row gap-5 lg:items-start">
      <div className={BOARD_WRAP}>
        <TrainerBoard game={game} orientation={me === 'w' ? 'white' : 'black'} lastMove={last} onMove={onMove} disabled={!!result || game.turn() !== me} />
      </div>
      <div className="flex-1 flex flex-col gap-3 min-w-0">
        <button onClick={onBack} className="chip-off self-start inline-flex items-center gap-1"><ChevronLeft className="w-3.5 h-3.5" />All drills</button>
        <div><h2 className="h2">{drill.name}</h2><p className="text-sm text-parchment-400">{drill.idea}</p></div>
        <div aria-live="polite" className={`h-24 overflow-hidden rounded-xl border p-4 ${result ? (result.won ? 'bg-mint-600/30 border-mint-500' : 'bg-salon-crimson/20 border-salon-crimson/60') : 'bg-wood-900 border-wood-800'}`}>
          <div className="h2 flex items-center gap-2">{result?.won && <Check className="w-5 h-5" />}{result ? result.text : game.turn() === me ? 'Your move' : 'Engine is replying…'}</div>
          <div className="text-sm text-parchment-300">Goal: {GOAL[drill.goal]}. Move {used} of {drill.moves}.</div>
        </div>
        <button className="btn-secondary" onClick={reset}><RotateCcw className="w-4 h-4" />Start over</button>
      </div>
    </div>
  );
}
