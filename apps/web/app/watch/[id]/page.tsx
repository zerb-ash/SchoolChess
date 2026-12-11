'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Chess } from 'chess.js';
import { ArrowUpDown, Eye, X } from 'lucide-react';
import { Avatar } from '../../../components/ui/Avatar';
import { OwnerBadge, isOwner } from '../../../components/ui/OwnerBadge';
import { CapturedPieces } from '../../../components/board/CapturedPieces';
import { PieceSvg, PieceSymbol } from '../../../components/board/PieceSvg';
import { computeCapturedPieces } from '../../../lib/chessCaptured';
import { getApiBaseUrl, getWsBaseUrl } from '../../../lib/config';
import { socketProtocols } from '../../../lib/authHeaders';
import { LiveGame, MAX_SPECTATORS, byRating, endingText, formatClock } from '../../../lib/live';

const API_BASE = getApiBaseUrl();
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

interface PlayerInfo { username: string; rating: number; avatarUrl?: string | null }
interface View {
  white: PlayerInfo;
  black: PlayerInfo;
  rated: boolean;
  timeControl: string;
  history: string[];
  fen: string;
  last: { from: string; to: string } | null;
  turn: 'w' | 'b';
  whiteMs: number;
  blackMs: number;
  at: number; // when the clocks above were true (local time)
  spectators: number;
  whiteConnected: boolean;
  blackConnected: boolean;
  awayUntil: number | null; // local time the absent player forfeits
}
interface Over { result: string; termination: string }
type Conn = 'connecting' | 'ok' | 'lost' | 'full';

/** Replays the game so the last move can be highlighted. */
function lastMoveOf(history: string[]): { from: string; to: string } | null {
  if (!history.length) return null;
  try {
    const c = new Chess();
    let m = null as ReturnType<Chess['move']> | null;
    for (const san of history) m = c.move(san);
    return m ? { from: m.from, to: m.to } : null;
  } catch { return null; }
}

function Board({ fen, last, flipped }: { fen: string; last: View['last']; flipped: boolean }) {
  const cells = useMemo(() => {
    let board: ReturnType<Chess['board']>;
    try { board = new Chess(fen).board(); } catch { board = new Chess().board(); }
    const out: { sq: string; piece: PieceSymbol | null; light: boolean; file: boolean; rank: boolean }[] = [];
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const rr = flipped ? 7 - r : r, ff = flipped ? 7 - f : f;
      const p = board[rr][ff];
      out.push({ sq: `${FILES[ff]}${8 - rr}`, piece: p ? (`${p.color}${p.type.toUpperCase()}` as PieceSymbol) : null, light: (rr + ff) % 2 === 0, file: r === 7, rank: f === 0 });
    }
    return out;
  }, [fen, flipped]);
  return (
    <div className="relative w-full max-w-[620px] aspect-square select-none board-border rounded-xl overflow-hidden bg-wood-950">
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {cells.map(({ sq, piece, light, file, rank }) => (
          <div key={sq} style={{ backgroundColor: light ? 'var(--board-light, #f0d9b5)' : 'var(--board-dark, #b58863)' }} className="chess-square !cursor-default">
            {last && (last.from === sq || last.to === sq) && <div className="absolute inset-0 pointer-events-none" style={{ background: 'rgb(var(--hl) / 0.45)' }} />}
            {rank && <span className="absolute top-0.5 left-1 text-[10px] sm:text-xs font-bold opacity-70 pointer-events-none" style={{ color: light ? 'var(--board-dark, #b58863)' : 'var(--board-light, #f0d9b5)' }}>{sq[1]}</span>}
            {file && <span className="absolute bottom-0.5 right-1 text-[10px] sm:text-xs font-bold opacity-70 pointer-events-none" style={{ color: light ? 'var(--board-dark, #b58863)' : 'var(--board-light, #f0d9b5)' }}>{sq[0]}</span>}
            {piece && <PieceSvg piece={piece} />}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SpectatePage() {
  const { id: gameId } = useParams<{ id: string }>();
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const [conn, setConn] = useState<Conn>('connecting');
  const [flipped, setFlipped] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [next, setNext] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const closing = useRef(false);
  const overRef = useRef(false);
  const retries = useRef(0);

  const applyAvatars = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/live`, { cache: 'no-store' });
      const games = ((await res.json()) as { games: LiveGame[] }).games;
      const me = games.find((g) => g.gameId === gameId);
      if (me) setView((v) => (v ? { ...v, white: { ...v.white, avatarUrl: me.white.avatarUrl }, black: { ...v.black, avatarUrl: me.black.avatarUrl } } : v));
      setNext(games.filter((g) => g.status === 'active' && g.gameId !== gameId && g.spectators < MAX_SPECTATORS).sort(byRating)[0]?.gameId ?? null);
    } catch { /* avatars are decoration */ }
  }, [gameId]);

  const connect = useCallback(() => {
    if (closing.current || overRef.current) return;
    const ws = new WebSocket(getWsBaseUrl(), socketProtocols());
    wsRef.current = ws;
    let announcedOver = false;
    ws.onopen = () => ws.send(JSON.stringify({ type: 'game:watch', payload: { gameId } }));
    ws.onmessage = (ev) => {
      let msg: { type: string; payload: any };
      try { msg = JSON.parse(ev.data); } catch { return; }
      const p = msg.payload;
      const t = Date.now();
      if (msg.type === 'game:state') {
        retries.current = 0;
        setConn('ok');
        setView((old) => ({
          white: { ...p.white, avatarUrl: old?.white.avatarUrl },
          black: { ...p.black, avatarUrl: old?.black.avatarUrl },
          rated: p.rated, timeControl: p.timeControl,
          history: p.history || [], fen: p.fen, last: lastMoveOf(p.history || []),
          turn: p.turn, whiteMs: p.whiteClockMs, blackMs: p.blackClockMs, at: t,
          spectators: p.spectators ?? 0, whiteConnected: p.whiteConnected ?? true, blackConnected: p.blackConnected ?? true,
          awayUntil: p.abandonAt ? t + (p.abandonAt - p.serverTimestamp) : null,
        }));
        if (p.status !== 'active') { overRef.current = true; }
        applyAvatars();
      } else if (msg.type === 'game:move_applied') {
        setView((v) => v && ({ ...v, history: [...v.history, p.move.san], fen: p.fen, last: { from: p.move.from, to: p.move.to }, turn: p.turn, whiteMs: p.whiteClockMs, blackMs: p.blackClockMs, at: t }));
      } else if (msg.type === 'game:presence') {
        setView((v) => v && ({ ...v, spectators: p.spectators ?? v.spectators, whiteConnected: p.whiteConnected, blackConnected: p.blackConnected, awayUntil: p.abandonAt ? t + (p.abandonAt - p.serverTimestamp) : null }));
      } else if (msg.type === 'game:over') {
        overRef.current = true;
        announcedOver = true;
        setOver({ result: p.result, termination: p.termination });
        setView((v) => v && ({ ...v, awayUntil: null }));
        applyAvatars();
      }
    };
    ws.onclose = (ev) => {
      if (closing.current || wsRef.current !== ws) return;
      if (ev.code === 1013) { setConn('full'); return; }      // every seat was taken
      if (announcedOver || overRef.current) return;            // finished: nothing to reconnect to
      setConn('lost');
      const wait = Math.min(1000 * 2 ** retries.current++, 8000);
      setTimeout(() => { if (!closing.current) { setConn('connecting'); connect(); } }, wait);
    };
  }, [gameId, applyAvatars]);

  useEffect(() => {
    closing.current = false;
    overRef.current = false;
    connect();
    // closing the tab or leaving frees the seat at once: the server sees the socket close
    const bye = () => { closing.current = true; wsRef.current?.close(); };
    window.addEventListener('pagehide', bye);
    return () => { window.removeEventListener('pagehide', bye); bye(); };
  }, [connect]);

  // a ticking clock only while a game is running
  const running = !!view && !over && conn === 'ok';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [running]);

  const leave = () => { closing.current = true; wsRef.current?.close(); router.push('/watch'); };
  const caps = useMemo(() => computeCapturedPieces(view?.fen || ''), [view?.fen]);

  if (!view) {
    return (
      <div className="w-full max-w-md mx-auto my-auto px-4 py-20 text-center flex flex-col items-center gap-4">
        {conn === 'full' ? (
          <><h1 className="h2">Seats full</h1><p className="text-sm text-parchment-400">All {MAX_SPECTATORS} seats for this game are taken.</p></>
        ) : over ? (
          <><h1 className="h2">This game has ended</h1><p className="text-sm text-parchment-400">{over.result === '*' ? 'It was aborted.' : `Result ${over.result} ${endingText(over.termination)}`}</p></>
        ) : (
          <p className="text-sm text-parchment-400">{conn === 'lost' ? 'Connection lost. Retrying…' : 'Joining the game…'}</p>
        )}
        <Link href="/watch" className="btn-primary">Live games</Link>
      </div>
    );
  }

  const live = !over && !overRef.current;
  const elapsed = running ? now - view.at : 0;
  const clock = (c: 'w' | 'b') => (c === 'w' ? view.whiteMs : view.blackMs) - (running && view.turn === c ? elapsed : 0);
  const top = flipped ? 'w' : 'b';
  const bot = flipped ? 'b' : 'w';
  const awayColor: 'w' | 'b' | null = !live ? null : view.whiteConnected && !view.blackConnected ? 'b' : !view.whiteConnected && view.blackConnected ? 'w' : null;
  const bothAway = live && !view.whiteConnected && !view.blackConnected;
  const awaySec = view.awayUntil ? Math.max(0, Math.ceil((view.awayUntil - now) / 1000)) : null;
  const winner = over ? (over.result === '1-0' ? view.white.username : over.result === '0-1' ? view.black.username : null) : null;

  const row = (c: 'w' | 'b') => {
    const p = c === 'w' ? view.white : view.black;
    const ms = clock(c);
    const active = live && view.turn === c;
    const low = ms < 20000 && live;
    return (
      <div className="w-full flex items-center gap-2.5 px-0.5 py-1">
        <Avatar name={p.username} url={p.avatarUrl || undefined} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold truncate flex items-center gap-1">
            {p.username} ({p.rating}){isOwner(p.username) && <OwnerBadge size="xs" />}
            {awayColor === c && <span className="ml-1 px-1.5 py-0.5 rounded bg-salon-crimson text-white text-[10px] font-extrabold uppercase tracking-wider">Away</span>}
          </div>
          <div className="h-6"><CapturedPieces captured={c === 'w' ? caps.whiteCaptured : caps.blackCaptured} advantage={c === 'w' ? caps.whiteAdvantage : caps.blackAdvantage} /></div>
        </div>
        <div role="timer" className={`w-[92px] px-2.5 py-1 rounded border border-wood-700 text-right text-xl font-mono font-semibold tabular-nums transition-colors ${active ? (low ? 'bg-salon-crimson text-white' : 'bg-parchment-100 text-wood-950') : low ? 'bg-wood-900 text-red-400' : 'bg-wood-900 text-parchment-400'}`}>{formatClock(ms)}</div>
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto my-auto flex flex-col lg:flex-row lg:items-start justify-center gap-3 sm:gap-5 px-2 sm:px-4 py-2 sm:py-5">
      <div className="flex flex-col gap-1 w-full max-w-[min(100%,calc(100dvh-260px),620px)] min-w-[280px] mx-auto lg:mx-0">
        {row(top)}
        <div className="relative w-full aspect-square">
          <div className="absolute inset-x-2 top-2 z-10 flex flex-col gap-1 pointer-events-none">
        {conn === 'lost' && live && <div className="watch-banner !mb-0 bg-wood-950"><b>Your connection dropped.</b><span className="text-parchment-400">Reconnecting…</span></div>}
        {conn !== 'lost' && awayColor && live && <div className="watch-banner !mb-0 bg-wood-950"><b>{(awayColor === 'w' ? view.white : view.black).username} lost connection.</b><span className="text-parchment-400">{awaySec !== null ? `Waiting ${awaySec}s…` : 'Waiting…'}</span></div>}
        {conn !== 'lost' && bothAway && <div className="watch-banner !mb-0 bg-wood-950"><b>Both players are away.</b><span className="text-parchment-400">The clocks keep running.</span></div>}
          </div>
          <div className={conn === 'ok' || !live ? '' : 'opacity-50 grayscale'}><Board fen={view.fen} last={view.last} flipped={flipped} /></div>
          {(over || conn === 'full') && (
            <div className="watch-over rounded-xl">
              <div className="card text-center px-6 py-5 w-full max-w-sm" style={{ boxShadow: '8px 8px 0 rgb(0 0 0 / .6)' }}>
                {conn === 'full' && !over ? (
                  <><div className="kicker">Seats full</div><div className="h1 !text-3xl mt-2 mb-4">Your seat was taken</div></>
                ) : (
                  <>
                    <div className="kicker">{over!.result === '*' ? 'Aborted' : 'Game over'}</div>
                    <div className="h1 !text-4xl mt-2">{over!.result === '*' ? 'No result' : winner ? `${winner} wins` : 'Draw'}</div>
                    <div className="font-mono text-xl mt-2 mb-4" style={{ color: '#e0b24a' }}>{over!.result === '*' ? '—' : over!.result} · {endingText(over!.termination)}</div>
                  </>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  <Link href="/watch" className="btn-primary">Live games</Link>
                  {next && <Link href={`/watch/${next}`} className="btn-secondary">Watch another</Link>}
                  {over && over.result !== '*' && <Link href={`/review/${gameId}`} className="btn-secondary">Review</Link>}
                </div>
              </div>
            </div>
          )}
        </div>
        {row(bot)}
      </div>

      <div className="card w-full lg:w-72 lg:mt-10 flex flex-col overflow-hidden">
        <div className="px-3 min-h-[40px] border-b border-wood-800 flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-2"><span className={`w-2 h-2 rounded-full ${conn === 'ok' ? 'bg-mint-400' : 'bg-red-500 animate-pulse'}`} />{conn === 'ok' ? 'Connected' : conn === 'full' ? 'No seat' : 'Reconnecting...'}</span>
          <span className="flex items-center gap-1.5 text-parchment-500">{live ? <><Eye className="w-3.5 h-3.5" />Spectating</> : 'Finished'}</span>
        </div>
        <div className="p-3 flex lg:flex-col gap-1.5 overflow-auto lg:h-80 font-mono text-sm">
          {view.history.length === 0 ? <span className="text-parchment-500 text-xs">Moves will appear here.</span> : (
            Array.from({ length: Math.ceil(view.history.length / 2) }).map((_, i) => (
              <div key={i} className="flex gap-3 shrink-0 px-1 lg:py-1 lg:odd:bg-wood-950/50 rounded">
                <span className="text-parchment-600 w-6">{i + 1}.</span>
                <span className="lg:w-20 font-semibold">{view.history[i * 2]}</span>
                <span className="lg:w-20 font-semibold">{view.history[i * 2 + 1]}</span>
              </div>
            ))
          )}
        </div>
        <div className="px-3 py-2 border-t border-wood-800 flex items-center justify-between text-xs text-parchment-400">
          <span>{view.rated ? 'Rated' : 'Casual'} · {view.timeControl}</span>
          {live && <span className="font-mono">{Math.min(view.spectators, MAX_SPECTATORS)}/{MAX_SPECTATORS} watching</span>}
        </div>
        <div className="grid grid-cols-2 gap-px bg-wood-800 border-t border-wood-800">
          <button onClick={() => setFlipped((f) => !f)} className="btn !rounded-none !border-0 !px-2 bg-wood-900 hover:bg-wood-850"><ArrowUpDown className="w-4 h-4" />Flip</button>
          <button onClick={leave} className="btn !rounded-none !border-0 !px-2 bg-wood-900 hover:bg-wood-850"><X className="w-4 h-4" />Leave</button>
        </div>
      </div>
    </div>
  );
}
