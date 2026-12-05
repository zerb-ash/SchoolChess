import { spawn, ChildProcessWithoutNullStreams } from 'node:child_process';
import os from 'node:os';
import type { EngineLine } from '@schoolchess/game-review';

/** Command used to start Stockfish. Override with REVIEW_STOCKFISH_CMD (e.g. an ssh command for local testing). */
export function engineCommand(): { cmd: string; args: string[] } {
  const raw = (process.env.REVIEW_STOCKFISH_CMD || 'stockfish').trim();
  const parts = raw.split(/\s+/);
  return { cmd: parts[0], args: parts.slice(1) };
}

export interface SearchResult {
  lines: EngineLine[]; // white point of view
  nodes: number;
  ms: number;
  depth: number;
  best: string | null;
}

/** One long-lived UCI engine process. Searches run strictly one at a time. */
export class UciEngine {
  private proc: ChildProcessWithoutNullStreams;
  private buf = '';
  private waiter: ((line: string) => void) | null = null;
  private closed = false;

  constructor(private opts: { hashMb?: number; multipv?: number } = {}) {
    const { cmd, args } = engineCommand();
    this.proc = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc.on('error', () => { this.closed = true; this.waiter?.('__error__'); });
    this.proc.on('close', () => { this.closed = true; this.waiter?.('__error__'); });
    this.proc.stderr.on('data', () => {});
    this.proc.stdout.on('data', (d: Buffer) => {
      this.buf += d.toString();
      let i: number;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        this.waiter?.(line);
      }
    });
    try { if (this.proc.pid && process.platform !== 'win32') os.setPriority(this.proc.pid, 10); } catch { /* ignore */ }
  }

  private send(s: string) { if (!this.closed) this.proc.stdin.write(s + '\n'); }

  private until(pred: (l: string) => boolean, on?: (l: string) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      this.waiter = (l) => {
        if (l === '__error__') { this.waiter = null; return reject(new Error('Stockfish process ended')); }
        on?.(l);
        if (pred(l)) { this.waiter = null; resolve(l); }
      };
    });
  }

  async init(): Promise<void> {
    this.send('uci');
    await this.until((l) => l === 'uciok');
    this.send('setoption name Threads value 1');
    this.send(`setoption name Hash value ${this.opts.hashMb ?? 32}`);
    this.send(`setoption name MultiPV value ${this.opts.multipv ?? 1}`);
    this.send('ucinewgame');
    this.send('isready');
    await this.until((l) => l === 'readyok');
  }

  async setMultiPv(n: number): Promise<void> {
    this.send(`setoption name MultiPV value ${n}`);
    this.send('isready');
    await this.until((l) => l === 'readyok');
  }

  /** Search a position by node count (deterministic) or movetime. Returned scores are White-POV. */
  async search(fen: string, limit: { nodes?: number; movetime?: number }): Promise<SearchResult> {
    const lines: Record<number, EngineLine> = {};
    let tot = { nodes: 0, ms: 0, depth: 0 };
    this.send(`position fen ${fen}`);
    this.send(limit.nodes ? `go nodes ${limit.nodes}` : `go movetime ${limit.movetime ?? 500}`);
    const last = await this.until((l) => l.startsWith('bestmove'), (l) => {
      if (!l.startsWith('info') || !l.includes(' pv ') || l.includes('lowerbound') || l.includes('upperbound')) return;
      const q = l.split(/\s+/);
      const g = (k: string) => q[q.indexOf(k) + 1];
      const mpv = q.includes('multipv') ? +g('multipv') : 1;
      const si = q.indexOf('score');
      if (si < 0) return;
      const L: EngineLine = {
        kind: q[si + 1] === 'mate' ? 'mate' : 'cp', val: +q[si + 2],
        depth: +g('depth'), nodes: +g('nodes'), pv: q.slice(q.indexOf('pv') + 1),
      };
      lines[mpv] = L;
      if (mpv === 1) tot = { nodes: L.nodes ?? 0, ms: +g('time') || 0, depth: L.depth ?? 0 };
    });
    const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
    const ordered = Object.keys(lines).map(Number).sort((a, b) => a - b).map((k) => ({ ...lines[k], val: lines[k].val * sign }));
    const bm = last.split(/\s+/)[1];
    return { lines: ordered, ...tot, best: bm && bm !== '(none)' ? bm : null };
  }

  kill() {
    try { this.send('quit'); } catch { /* ignore */ }
    setTimeout(() => { try { this.proc.kill(); } catch { /* ignore */ } }, 500);
  }
}
