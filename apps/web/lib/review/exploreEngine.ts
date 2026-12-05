'use client';

import { evalPositionApi, getToken } from './api';

/**
 * Small Stockfish helper used only by the review page's "try a line" mode.
 * Design phase: uses the browser engine already shipped in /public/stockfish.
 * Backend phase: swap `evaluate` for the VPS review endpoint (same signature).
 */
export interface ExploreEval {
  cp: number | null;   // centipawns, White's point of view
  mate: number | null; // mate in N (+ White mates, - Black mates)
  wp: number;          // White winning chances 0-100
  text: string;        // "+1.4", "-0.3", "M3"
  best: string | null; // best move (uci)
}

export function cpToWinPct(cp: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function formatEval(cp: number | null, mate: number | null): string {
  if (mate !== null) return mate === 0 ? '#' : `${mate > 0 ? '' : '-'}M${Math.abs(mate)}`;
  const v = (cp ?? 0) / 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}`;
}

class ExploreEngine {
  private worker: Worker | null = null;
  private chain: Promise<unknown> = Promise.resolve();

  private ensure(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;
    try {
      this.worker = new Worker('/stockfish/stockfish.wasm.js');
      this.worker.postMessage('uci');
    } catch { this.worker = null; }
    return this.worker;
  }

  async evaluate(fen: string, movetime = 700): Promise<ExploreEval | null> {
    // Signed-in accounts use the VPS engine; the browser engine is only a fallback for the signed-out demo.
    if (getToken()) {
      try { return await evalPositionApi(fen); } catch { return null; }
    }
    return this.evaluateLocal(fen, movetime);
  }

  private evaluateLocal(fen: string, movetime = 700): Promise<ExploreEval | null> {
    const run = () => new Promise<ExploreEval | null>((resolve) => {
      const w = this.ensure();
      if (!w) return resolve(null);
      const black = fen.split(' ')[1] === 'b';
      let cp: number | null = null, mate: number | null = null;
      const timer = setTimeout(() => finish(null), movetime + 4000);
      const onMsg = (e: MessageEvent) => {
        const line = String(e.data);
        const m = line.match(/score (cp|mate) (-?\d+)/);
        if (m && !/lowerbound|upperbound/.test(line)) {
          const v = parseInt(m[2], 10) * (black ? -1 : 1);
          if (m[1] === 'cp') { cp = v; mate = null; } else { mate = v; cp = null; }
        }
        if (line.startsWith('bestmove')) finish(line.split(' ')[1] || null);
      };
      const finish = (best: string | null) => {
        clearTimeout(timer);
        w.removeEventListener('message', onMsg);
        if (cp === null && mate === null) return resolve(null);
        const wp = mate !== null ? (mate > 0 ? 100 : 0) : cpToWinPct(cp!);
        resolve({ cp, mate, wp, text: formatEval(cp, mate), best });
      };
      w.addEventListener('message', onMsg);
      w.postMessage('setoption name Hash value 16');
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go movetime ${movetime}`);
    });
    const p = this.chain.then(run, run);
    this.chain = p;
    return p;
  }
}

export const exploreEngine = new ExploreEngine();
