'use client';

import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Chess } from 'chess.js';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ArrowUpDown, ArrowLeft, Play, Pause, Undo2, RotateCcw } from 'lucide-react';
import { ReviewBoard } from '../../../components/review/ReviewBoard';
import { ReviewSummary } from '../../../components/review/ReviewSummary';
import { CoachBubble } from '../../../components/review/CoachBubble';
import { ReviewMoveList } from '../../../components/review/ReviewMoveList';
import { EvalGraph } from '../../../components/review/EvalGraph';
import { GameReview, START_FEN } from '../../../lib/review/types';
import { useAuth } from '../../../lib/useAuth';
import { Avatar } from '../../../components/ui/Avatar';
import { useAppSettings } from '../../../lib/useSettings';
import { soundSystem } from '../../../lib/audio';
import { exploreEngine, ExploreEval } from '../../../lib/review/exploreEngine';
import { getReview, getToken, PENDING_KEY, ReviewJobView, submitReview } from '../../../lib/review/api';

interface BranchMove { san: string; uci: string; fen: string; color: 'w' | 'b'; eval: ExploreEval | null; over: boolean; }
interface Branch { basePly: number; baseFen: string; moves: BranchMove[]; }

const AUTOPLAY_MS = 1200;

function playFor(san: string, cls?: string, over = false) {
  if (san.includes('#') || (over && san.includes('#'))) { soundSystem.playCheckmate(); return; }
  if (cls === 'brilliant') { soundSystem.playBrilliant(); return; }
  soundSystem.playMoveEvent({
    gameOver: over,
    check: san.includes('+'),
    promotion: san.includes('='),
    captured: san.includes('x'),
  });
}

export default function ReviewPage() {
  const { user } = useAuth();
  const { id } = useParams<{ id: string }>();
  useAppSettings(); // applies board theme CSS variables + sound settings
  const [review, setReview] = useState<GameReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ply, setPly] = useState(0);
  const [started, setStarted] = useState(false);
  const [flip, setFlip] = useState(false);
  const [showBest, setShowBest] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [me, setMe] = useState<'w' | 'b'>('w');
  const [branch, setBranch] = useState<Branch | null>(null);
  const [thinking, setThinking] = useState(false);
  const branchRef = useRef<Branch | null>(null);
  branchRef.current = branch;

  const [job, setJob] = useState<ReviewJobView | null>(null);
  const firstApply = useRef(true);

  useEffect(() => {
    if (id === 'demo') {
      const as = new URLSearchParams(window.location.search).get('as') === 'black' ? 'b' : 'w';
      setMe(as); setFlip(as === 'b');
      fetch('/review-demo/opera.json').then(r => r.json()).then((d: GameReview) => setReview({ ...d, playerColor: as })).catch(() => setError('Could not load demo review.'));
      return;
    }
    if (!getToken()) { setError('SIGNIN'); return; }
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const apply = (j: ReviewJobView, extraHeaders?: Record<string, string>) => {
      setJob(j);
      if (j.status === 'error') { setError(j.error || 'Analysis failed.'); return; }
      if (j.result) {
        const color = j.playerColor ?? (extraHeaders ? undefined : null);
        setReview({ ...j.result, headers: { ...(j.result.headers || {}), ...(j.headers || {}), ...(extraHeaders || {}) }, playerColor: color ?? j.playerColor });
        if (firstApply.current) {
          firstApply.current = false;
          const c = j.playerColor ?? 'w';
          setMe(c); setFlip(c === 'b');
        }
      }
    };
    (async () => {
      try {
        let first: ReviewJobView;
        let extra: Record<string, string> | undefined;
        if (id.startsWith('c-')) {
          const raw = sessionStorage.getItem(PENDING_KEY(id));
          if (!raw) { setError('This computer game is no longer available. Play a new game and review it right after it ends.'); return; }
          const d = JSON.parse(raw);
          extra = d.headers;
          first = await submitReview(d);
        } else {
          first = await submitReview({ gameId: id });
        }
        const loop = async (j: ReviewJobView) => {
          if (stop) return;
          apply(j, extra);
          if (j.status === 'done' || j.status === 'error') return;
          timer = setTimeout(async () => {
            try { await loop(await getReview(j.id)); } catch (e) { if (!stop) setError(e instanceof Error ? e.message : 'Lost connection to the review server.'); }
          }, 900);
        };
        await loop(first);
      } catch (e) {
        if (!stop) setError(e instanceof Error ? e.message : 'Could not start the review.');
      }
    })();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [id]);

  const total = review?.moves.length ?? 0;

  const go = useCallback((p: number, silent = false) => {
    const t = Math.max(0, Math.min(total, p));
    setBranch(null);
    setShowBest(false);
    setStarted(true);
    setPly((cur) => {
      if (!silent && t !== cur && t > 0 && review) playFor(review.moves[t - 1].san, review.moves[t - 1].cls);
      return t;
    });
  }, [total, review]);

  // Auto-play
  useEffect(() => {
    if (!playing) return;
    if (ply >= total || branch) { setPlaying(false); return; }
    const t = setTimeout(() => go(ply + 1), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [playing, ply, total, branch, go]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { setPlaying(false); go(ply - 1); }
      else if (e.key === 'ArrowRight') { setPlaying(false); go(ply + 1); }
      else if (e.key === 'Home') { setPlaying(false); go(0); }
      else if (e.key === 'End') { setPlaying(false); go(total); }
      else if (e.key === ' ') { e.preventDefault(); setPlaying(p => !p); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [ply, total, go]);

  const move = review && ply > 0 ? review.moves[ply - 1] : null;
  const baseFen = move ? move.fen : START_FEN;
  const lastB = branch && branch.moves.length ? branch.moves[branch.moves.length - 1] : null;
  const fen = lastB ? lastB.fen : baseFen;

  const mateFen = lastB ? (lastB.over && lastB.san.includes('#') ? lastB.fen : null) : (move && move.san.includes('#') ? move.fen : null);
  const mateSquare = useMemo(() => {
    if (!mateFen) return null;
    const g = new Chess(mateFen);
    const turn = g.turn();
    for (const row of g.board()) for (const c of row) if (c && c.type === 'k' && c.color === turn) return c.square;
    return null;
  }, [mateFen]);
  const mateWinner = mateFen ? (mateFen.split(' ')[1] === 'b' ? 'White' : 'Black') : null;

  const onBoardMove = useCallback((from: string, to: string) => {
    if (!review) return;
    setPlaying(false);
    setStarted(true);
    const cur = branchRef.current;
    const startFen = cur && cur.moves.length ? cur.moves[cur.moves.length - 1].fen : (cur ? cur.baseFen : baseFen);
    const g = new Chess(startFen);
    let m;
    try { m = g.move({ from, to, promotion: 'q' }); } catch { return; }
    if (!m) return;
    const over = g.isGameOver();
    const bm: BranchMove = { san: m.san, uci: from + to + (m.promotion || ''), fen: g.fen(), color: m.color, eval: null, over };
    const nb: Branch = cur
      ? { ...cur, moves: [...cur.moves, bm] }
      : { basePly: ply, baseFen, moves: [bm] };
    playFor(m.san, undefined, over);
    setBranch(nb);
    setShowBest(false);
    const idx = nb.moves.length - 1;
    if (over) {
      const wp = g.isCheckmate() ? (m.color === 'w' ? 100 : 0) : 50;
      const text = g.isCheckmate() ? '#' : '0.0';
      setBranch(b => b && ({ ...b, moves: b.moves.map((x, i) => i === idx ? { ...x, eval: { cp: null, mate: g.isCheckmate() ? 0 : null, wp, text, best: null } } : x) }));
      return;
    }
    setThinking(true);
    exploreEngine.evaluate(bm.fen).then((ev) => {
      setBranch(b => (b && b.moves[idx] && b.moves[idx].fen === bm.fen)
        ? { ...b, moves: b.moves.map((x, i) => i === idx ? { ...x, eval: ev } : x) } : b);
      setThinking(false);
    });
  }, [review, baseFen, ply]);

  const undoBranch = () => {
    setBranch(b => (!b || b.moves.length <= 1) ? null : { ...b, moves: b.moves.slice(0, -1) });
  };

  const wp = branch
    ? (lastB?.eval?.wp ?? (branch.moves.length > 1 ? branch.moves[branch.moves.length - 2].eval?.wp : undefined) ?? (review ? review.graph[branch.basePly] : 50))
    : (review ? review.graph[ply] : 50);

  const arrows = useMemo(() => {
    if (!move || branch) return [];
    return showBest ? move.arrows.filter(a => a.kind !== 'played') : move.arrows.filter(a => a.kind === 'played');
  }, [move, showBest, branch]);

  if (error === 'SIGNIN') return (
    <div className="max-w-md mx-auto mt-24 text-center text-parchment-300 px-4">
      <h2 className="font-serif font-bold text-xl text-parchment-100 mb-2">Sign in to use Game Review</h2>
      <p className="text-sm">Game Review is available to signed-in accounts. Use the Sign In button at the top of the page, then come back to this game.</p>
      <Link href="/review/demo" className="inline-block mt-5 text-brass-400 underline text-sm">Or look at a demo review</Link>
    </div>
  );
  if (error) return <div className="max-w-xl mx-auto mt-24 text-center text-parchment-300 px-4">{error}<div className="mt-4"><Link href="/review/demo" className="text-brass-400 underline">View demo review</Link></div></div>;
  if (!review) {
    const pct = Math.round((job?.progress ?? 0) * 100);
    return (
      <div className="max-w-sm mx-auto mt-24 text-center px-4">
        <h2 className="font-serif font-bold text-lg text-parchment-100">Analyzing your game…</h2>
        <p className="text-xs text-parchment-400 mt-1">
          {job?.status === 'queued' ? `Waiting for the engine (position ${job.queuePosition + 1} in line)` : job ? `Stockfish is checking every move — ${pct}%` : 'Starting…'}
        </p>
        <div className="mt-4 h-2 rounded-full bg-wood-900 border border-wood-800 overflow-hidden"><div className="h-full bg-brass-500 transition-all duration-500" style={{ width: `${Math.max(4, pct)}%` }} /></div>
      </div>
    );
  }

  const wLabel = review.headers.White || 'White';
  const bLabel = review.headers.Black || 'Black';
  const you = review.playerColor ?? null;
  const nm = (n: string, c: 'w' | 'b') => (you !== c ? n : user ? (
    <span className="inline-flex items-center gap-2"><Avatar name={user.username} url={user.avatarUrl} className="w-6 h-6" />{user.username} ({user.ratings?.fide ?? 200})</span>
  ) : n);
  const top = flip ? nm(wLabel, 'w') : nm(bLabel, 'b');
  const bottom = flip ? nm(bLabel, 'b') : nm(wLabel, 'w');

  // Comparison of the user's first deviation against the real game
  const first = branch?.moves[0];
  const gameNext = branch && review.moves[branch.basePly] ? review.moves[branch.basePly] : null;
  const gameWp = branch ? (review.graph[Math.min(branch.basePly + 1, review.graph.length - 1)]) : 0;
  let verdict: { text: string; tone: string } | null = null;
  if (branch && first?.eval) {
    const sign = first.color === 'w' ? 1 : -1;
    const diff = (first.eval.wp - gameWp) * sign;
    const same = gameNext && gameNext.uci === first.uci;
    if (same) verdict = { text: 'This is the move that was played in the game.', tone: 'text-parchment-300' };
    else if (diff > 3) verdict = { text: `Better than the move played in the game (${gameNext?.san}). +${diff.toFixed(0)}% winning chances.`, tone: 'text-emerald-400' };
    else if (diff < -3) verdict = { text: `Worse than the move played in the game (${gameNext?.san}). ${diff.toFixed(0)}% winning chances.`, tone: 'text-rose-400' };
    else verdict = { text: `About as good as the move played in the game (${gameNext?.san}).`, tone: 'text-brass-300' };
  }

  const navBtn = 'p-2.5 sm:p-2 rounded-md bg-wood-800 hover:bg-wood-700 active:scale-95 text-parchment-100 cursor-pointer';

  return (
    <div className="w-full max-w-6xl mx-auto my-auto px-2 sm:px-3 py-3 flex flex-col gap-2">
      {job && !job.final && (
        <div className="flex items-center gap-3 text-xs text-parchment-300 bg-wood-900 border border-brass-500/30 rounded-lg px-3 py-2">
          <span className="animate-pulse text-brass-400">●</span>
          <span>Refining the analysis with a deeper search… {Math.round(job.progress * 100)}%. Labels may still change slightly.</span>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,min(644px,calc(100vh-170px)))_400px] justify-center gap-x-4 gap-y-2 items-start">
      <div className="lg:col-start-1 flex flex-col gap-1">
        <Link href={user ? `/profile/@${user.username}` : '/profile'} className="inline-flex items-center gap-1 text-xs text-parchment-400 hover:text-brass-300 w-fit"><ArrowLeft className="w-3 h-3" />Back</Link>
        <div className="text-xs font-serif text-parchment-200 px-1 truncate">{top}</div>
      </div>

      <div className="lg:col-start-1 lg:row-start-2 flex gap-2 items-stretch w-full">
        <div className="w-3 sm:w-4 rounded-sm overflow-hidden border border-wood-800 bg-wood-950 flex flex-col shrink-0" title={`White ${wp.toFixed(0)}%`}>
          <div className="bg-wood-900 transition-all duration-300" style={{ height: `${flip ? wp : 100 - wp}%` }} />
          <div className="bg-parchment-100 transition-all duration-300 flex-1" />
        </div>
        <div className="flex-1 min-w-0">
          <ReviewBoard fen={fen} orientation={flip ? 'black' : 'white'}
            interactive
            mateSquare={mateSquare}
            onMove={onBoardMove}
            lastMove={lastB ? { from: lastB.uci.slice(0, 2), to: lastB.uci.slice(2, 4) } : move ? { from: move.uci.slice(0, 2), to: move.uci.slice(2, 4) } : null}
            arrows={arrows}
            badge={!branch && move ? { square: move.uci.slice(2, 4), cls: move.cls } : null} />
        </div>
      </div>

      <div className="lg:col-start-1 lg:row-start-3 text-xs font-serif text-parchment-200 px-1 truncate">{bottom}</div>

      {/* Panel: same height as the board on desktop */}
      <div className="lg:col-start-2 lg:row-start-2 lg:relative lg:self-stretch w-full">
        <div className="lg:absolute lg:inset-0 overflow-y-auto flex flex-col gap-3 bg-wood-900 border border-wood-800 rounded-xl p-3 sm:p-4 shadow-xl max-lg:mb-16">
          {!started ? (
            <ReviewSummary me={user ? `${user.username} (${user.ratings?.fide ?? 200})` : undefined} review={review} current={ply} onSelect={(p) => go(p)} onStart={() => go(1)} />
          ) : (
            <>
              <EvalGraph graph={review.graph} moves={review.moves} current={branch ? branch.basePly : ply} onSelect={(p) => { setPlaying(false); go(p); }} />
              {branch ? (
                <div className="h-40 shrink-0 overflow-y-auto no-scrollbar rounded-xl bg-wood-950/70 border border-brass-500/50 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-widest font-mono text-brass-400 font-bold">Your line (analysis)</span>
                    <span className="font-mono text-sm text-parchment-100 bg-wood-900 px-2 py-0.5 rounded">
                      {thinking && !lastB?.eval ? '…' : (lastB?.eval?.text ?? '—')}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-parchment-200 flex flex-wrap gap-x-2 gap-y-0.5">
                    {branch.moves.map((m, i) => (
                      <span key={i} className={i === branch.moves.length - 1 ? 'text-brass-300 font-bold' : ''}>
                        {m.color === 'w' ? `${Math.floor((branch.basePly + i) / 2) + 1}.` : (i === 0 ? `${Math.floor((branch.basePly + i) / 2) + 1}...` : '')}{m.san}
                      </span>
                    ))}
                  </div>
                  {lastB?.over && <p className="text-sm font-semibold text-parchment-100">{lastB.eval?.mate === 0 ? 'Checkmate!' : 'Game over — draw.'}</p>}
                  {verdict && <p className={`text-sm leading-snug ${verdict.tone}`}>{verdict.text}</p>}
                  {!verdict && thinking && <p className="text-xs text-parchment-400 animate-pulse">Engine is checking your move…</p>}
                  <div className="flex gap-2 mt-1">
                    <button onClick={undoBranch} className="flex-1 flex items-center justify-center gap-1.5 text-xs px-3 py-2 rounded-md border border-wood-700 text-parchment-200 hover:bg-wood-800 cursor-pointer"><Undo2 className="w-3.5 h-3.5" />Undo move</button>
                    <button onClick={() => setBranch(null)} className="flex-1 flex items-center justify-center gap-1.5 text-xs px-3 py-2 rounded-md bg-brass-500 text-wood-950 font-bold hover:bg-brass-400 cursor-pointer"><RotateCcw className="w-3.5 h-3.5" />Back to game</button>
                  </div>
                </div>
              ) : (
                <CoachBubble mateWinner={mateWinner} mine={!move || move.color === me} move={move} showingBest={showBest} onShowBest={() => setShowBest(s => !s)} />
              )}
              <div className="h-64 lg:h-auto lg:flex-1 lg:min-h-0 overflow-y-auto [scrollbar-gutter:stable] pr-1 rounded-lg bg-wood-950/50 p-1">
                <ReviewMoveList moves={review.moves} current={branch ? branch.basePly : ply} onSelect={(p) => { setPlaying(false); go(p); }} />
              </div>
              <p className="text-[10px] text-parchment-500 text-center -mb-1">Tip: tap any piece on the board to try your own moves.</p>
              <div className="flex items-center justify-center gap-1.5 sm:gap-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-lg:z-30 max-lg:bg-wood-900 max-lg:py-2 max-lg:border-t max-lg:border-wood-800">
                <button className={navBtn} onClick={() => { setPlaying(false); go(0); }} aria-label="First"><ChevronFirst className="w-5 h-5" /></button>
                <button className={navBtn} onClick={() => { setPlaying(false); go(ply - 1); }} aria-label="Previous"><ChevronLeft className="w-5 h-5" /></button>
                <button className={`${navBtn} !bg-brass-600 hover:!bg-brass-500 !text-wood-950`} onClick={() => { if (ply >= total) go(0, true); setPlaying(p => !p); }} aria-label="Auto play" title="Auto play (space)">
                  {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                </button>
                <button className={navBtn} onClick={() => { setPlaying(false); go(ply + 1); }} aria-label="Next"><ChevronRight className="w-5 h-5" /></button>
                <button className={navBtn} onClick={() => { setPlaying(false); go(total); }} aria-label="Last"><ChevronLast className="w-5 h-5" /></button>
                <button className={`${navBtn} ml-1`} onClick={() => setFlip(f => !f)} title="Flip board" aria-label="Flip"><ArrowUpDown className="w-5 h-5" /></button>
                <button onClick={() => { setPlaying(false); setBranch(null); setStarted(false); setPly(0); }} className="ml-1 text-xs text-brass-300 hover:underline cursor-pointer">Summary</button>
              </div>
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
