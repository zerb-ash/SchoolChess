import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import type { GameReviewResult } from '@schoolchess/game-review';
import { analyzeGame, AnalyzerConfig, CONFIG_VERSION, defaultConfig } from './analyzer.js';
import { UciEngine } from './engine.js';
import { winPct } from '@schoolchess/game-review';

export const MAX_PLIES = 150;
const MAX_QUEUE = 20;
const MAX_NEW_PER_HOUR = 10;
const MAX_ACTIVE_PER_USER = 2;
const CACHE_DAYS = +(process.env.REVIEW_CACHE_DAYS || 30);

export interface JobMeta {
  gameId?: string;
  playerColor?: 'w' | 'b' | null;
  headers?: Record<string, string>;
  plies: number;
}

export interface Job {
  id: string;
  status: 'queued' | 'running' | 'done' | 'error';
  stage: 'queued' | 'pass1' | 'pass2' | 'done';
  progress: number;
  partial?: GameReviewResult;
  result?: GameReviewResult;
  error?: string;
  meta: JobMeta;
  userId: string;
  moves: string[];
  createdAt: number;
}

const cacheDir = () => process.env.REVIEW_CACHE_DIR || path.resolve(process.cwd(), 'data', 'reviews');

export class ReviewService {
  private jobs = new Map<string, Job>();
  private queue: Job[] = [];
  private running = false;
  private history = new Map<string, number[]>(); // userId -> timestamps of new analyses
  private cfg: AnalyzerConfig;

  constructor(cfg?: AnalyzerConfig) {
    this.cfg = cfg ?? defaultConfig();
    this.pruneCache();
  }

  /** Key of the engine analysis (shared by everyone who reviews the same moves). */
  static analysisKey(moves: string[]): string {
    return crypto.createHash('sha1').update(CONFIG_VERSION + '|' + moves.join(' ')).digest('hex').slice(0, 24);
  }

  /** Job ids are per user so each viewer sees their own colour and player names. */
  static jobId(userId: string, moves: string[]): string {
    return crypto.createHash('sha1').update(ReviewService.analysisKey(moves) + '|' + userId).digest('hex').slice(0, 24);
  }

  private pruneCache() {
    try {
      const dir = cacheDir();
      if (!fs.existsSync(dir)) return;
      const cutoff = Date.now() - CACHE_DAYS * 86400_000;
      for (const f of fs.readdirSync(dir)) {
        const fp = path.join(dir, f);
        if (fs.statSync(fp).mtimeMs < cutoff) fs.unlinkSync(fp);
      }
    } catch { /* ignore */ }
  }

  private readCache(id: string): { result: GameReviewResult; meta: JobMeta } | null {
    try {
      const fp = path.join(cacheDir(), id + '.json');
      if (!fs.existsSync(fp)) return null;
      return JSON.parse(fs.readFileSync(fp, 'utf8'));
    } catch { return null; }
  }

  private writeCache(job: Job) {
    try {
      fs.mkdirSync(cacheDir(), { recursive: true });
      fs.writeFileSync(path.join(cacheDir(), ReviewService.analysisKey(job.moves) + '.json'), JSON.stringify({ result: job.result, meta: { plies: job.meta.plies } }), 'utf8');
    } catch { /* cache is best-effort */ }
  }

  /** Validate a SAN move list from the standard start position. */
  static validate(moves: string[]): string | null {
    if (!Array.isArray(moves) || moves.length < 1) return 'No moves to review';
    if (moves.length > MAX_PLIES) return `Games longer than ${MAX_PLIES} moves (plies) can't be reviewed yet`;
    const c = new Chess();
    try { for (const m of moves) c.move(m); } catch { return 'Move list contains an illegal move'; }
    return null;
  }

  /** Submit a review. Returns the job (possibly already finished from cache). */
  submit(userId: string, moves: string[], meta: JobMeta): { job?: Job; error?: { code: number; message: string } } {
    const id = ReviewService.jobId(userId, moves);
    const existing = this.jobs.get(id);
    if (existing && existing.status !== 'error') return { job: existing };
    const cached = this.readCache(ReviewService.analysisKey(moves));
    if (cached) {
      const job: Job = { id, status: 'done', stage: 'done', progress: 1, result: cached.result, meta: { ...meta, plies: moves.length }, userId, moves, createdAt: Date.now() };
      this.jobs.set(id, job);
      return { job };
    }
    const now = Date.now();
    const recent = (this.history.get(userId) || []).filter((t) => now - t < 3600_000);
    if (recent.length >= MAX_NEW_PER_HOUR) return { error: { code: 429, message: 'Review limit reached (10 new reviews per hour). Try again later.' } };
    const active = [...this.jobs.values()].filter((j) => j.userId === userId && (j.status === 'queued' || j.status === 'running')).length;
    if (active >= MAX_ACTIVE_PER_USER) return { error: { code: 429, message: 'You already have reviews in progress.' } };
    if (this.queue.length >= MAX_QUEUE) return { error: { code: 503, message: 'The review queue is full. Try again in a minute.' } };
    recent.push(now);
    this.history.set(userId, recent);
    const job: Job = { id, status: 'queued', stage: 'queued', progress: 0, meta: { ...meta, plies: moves.length }, userId, moves, createdAt: now };
    this.jobs.set(id, job);
    this.queue.push(job);
    void this.pump();
    return { job };
  }

  get(id: string): Job | null {
    return this.jobs.get(id) ?? null;
  }

  queuePosition(job: Job): number {
    const i = this.queue.indexOf(job);
    return i < 0 ? 0 : i + (this.running ? 1 : 0);
  }

  private async pump() {
    if (this.running) return;
    const job = this.queue.shift();
    if (!job) return;
    this.running = true;
    job.status = 'running';
    job.stage = 'pass1';
    try {
      const data = await analyzeGame(job.moves, this.cfg, {
        onProgress: (stage, f) => { job.stage = stage; job.progress = stage === 'pass1' ? f * 0.6 : 0.6 + f * 0.4; },
        onPartial: (r) => { job.partial = r; },
      }, { headers: job.meta.headers });
      const { reviewGame } = await import('@schoolchess/game-review');
      job.result = reviewGame(data);
      job.partial = undefined;
      job.status = 'done';
      job.stage = 'done';
      job.progress = 1;
      this.writeCache(job);
    } catch (e) {
      job.status = 'error';
      job.error = e instanceof Error ? e.message : 'Analysis failed';
    } finally {
      this.running = false;
      void this.pump();
    }
  }
}

/** Single-position evaluation for the "try a line" mode (serialised on one lazily started engine). */
export class PositionEvaluator {
  private engine: UciEngine | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private idle: NodeJS.Timeout | null = null;
  private pending = 0;
  private perUser = new Map<string, number[]>();

  allow(userId: string): boolean {
    const now = Date.now();
    const arr = (this.perUser.get(userId) || []).filter((t) => now - t < 60_000);
    if (arr.length >= 40 || this.pending >= 12) return false;
    arr.push(now);
    this.perUser.set(userId, arr);
    return true;
  }

  evaluate(fen: string, movetime = 700) {
    this.pending++;
    const run = async () => {
      try {
        if (!this.engine) { this.engine = new UciEngine({ hashMb: 32, multipv: 1 }); await this.engine.init(); }
        if (this.idle) clearTimeout(this.idle);
        const r = await this.engine.search(fen, { movetime });
        this.idle = setTimeout(() => { this.engine?.kill(); this.engine = null; }, 60_000);
        const top = r.lines[0];
        if (!top) return null;
        const wp = top.kind === 'mate' ? (top.val > 0 ? 100 : 0) : winPct(top.val);
        const text = top.kind === 'mate' ? `${top.val > 0 ? '' : '-'}M${Math.abs(top.val)}` : `${top.val >= 0 ? '+' : ''}${(top.val / 100).toFixed(1)}`;
        return { cp: top.kind === 'cp' ? top.val : null, mate: top.kind === 'mate' ? top.val : null, wp, text, best: r.best };
      } catch {
        this.engine = null;
        return null;
      } finally {
        this.pending--;
      }
    };
    const p = this.chain.then(run, run);
    this.chain = p;
    return p as Promise<{ cp: number | null; mate: number | null; wp: number; text: string; best: string | null } | null>;
  }
}
