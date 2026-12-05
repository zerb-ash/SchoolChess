import { Chess } from 'chess.js';
import { reviewGame, lookupOpening, AnalysisData, PlayedMove, PositionAnalysis, EngineLine, GameReviewResult, winPct } from '@schoolchess/game-review';
import os from 'node:os';
import { UciEngine } from './engine.js';

export interface AnalyzerConfig {
  workers: number;
  nodes1: number;     // pass-1 nodes per position
  nodes2: number;     // pass-2 nodes per position
  secPerPly: number;  // total wall-clock budget = secPerPly * plies
}

export function defaultConfig(): AnalyzerConfig {
  const cpus = os.cpus().length || 2;
  return {
    workers: Math.max(1, Math.min(+(process.env.REVIEW_WORKERS || 2), cpus)),
    nodes1: +(process.env.REVIEW_NODES1 || 12000),
    nodes2: +(process.env.REVIEW_NODES2 || 100000),
    secPerPly: +(process.env.REVIEW_SEC_PER_PLY || 0.1),
  };
}

export const CONFIG_VERSION = 'v1-sf17-p12k-p100k';

export interface Hooks {
  onProgress?: (stage: 'pass1' | 'pass2', fraction: number) => void;
  onPartial?: (r: GameReviewResult) => void;
}

interface Prepared { moves: PlayedMove[]; positions: PositionAnalysis[]; legal: number[]; over: boolean[]; }

export function prepare(sanMoves: string[]): Prepared {
  const board = new Chess();
  const moves: PlayedMove[] = [];
  const positions: PositionAnalysis[] = [];
  const legal: number[] = [];
  const over: boolean[] = [];
  for (let ply = 0; ply <= sanMoves.length; ply++) {
    positions.push({ ply, fen: board.fen(), turn: board.turn(), lines: [] });
    legal.push(board.moves().length);
    over.push(board.isGameOver());
    if (ply < sanMoves.length) {
      const m = board.move(sanMoves[ply]); // throws on illegal move
      moves.push({ san: m.san, from: m.from, to: m.to, uci: m.from + m.to + (m.promotion || ''), color: m.color });
    }
  }
  return { moves, positions, legal, over };
}

/** Run `indices` positions through one engine in order (keeps the hash warm). */
async function runChunk(
  engine: UciEngine, prep: Prepared, indices: number[], nodesFor: (i: number) => number, mpvFor: (i: number) => number,
  out: Map<number, { lines: EngineLine[]; nodes: number; ms: number }>, tick: () => void, deadline?: number,
) {
  let mpv = -1;
  for (const i of indices) {
    if (deadline && Date.now() > deadline) break;
    if (prep.over[i]) { out.set(i, { lines: [], nodes: 0, ms: 0 }); tick(); continue; }
    const want = Math.min(mpvFor(i), prep.legal[i]);
    if (want !== mpv) { await engine.setMultiPv(want); mpv = want; }
    const r = await engine.search(prep.positions[i].fen, { nodes: nodesFor(i) });
    out.set(i, { lines: r.lines, nodes: r.nodes, ms: r.ms });
    tick();
  }
}

export async function analyzeGame(sanMoves: string[], cfg: AnalyzerConfig, hooks: Hooks = {}, meta: { headers?: Record<string, string> } = {}): Promise<AnalysisData> {
  const t0 = Date.now();
  const prep = prepare(sanMoves);
  const n = prep.positions.length;
  const budgetMs = cfg.secPerPly * 1000 * Math.max(sanMoves.length, 10);
  const engines = await Promise.all(Array.from({ length: cfg.workers }, async () => { const e = new UciEngine({ hashMb: 32 }); await e.init(); return e; }));
  const results = new Map<number, { lines: EngineLine[]; nodes: number; ms: number }>();
  try {
    // ---- pass 1: everything, contiguous chunks per worker, hash kept between positions
    const isBook = (i: number) => i > 0 && i <= 16 && !!lookupOpening(prep.positions[i].fen);
    const nodes1 = (i: number) => (prep.legal[i] === 1 ? 1500 : isBook(i) ? 3000 : cfg.nodes1);
    const mpv1 = (i: number) => (isBook(i) ? 1 : 2);
    let done1 = 0;
    const per = Math.ceil(n / cfg.workers);
    await Promise.all(engines.map((e, w) => {
      const idx = Array.from({ length: n }, (_, i) => i).slice(w * per, (w + 1) * per);
      return runChunk(e, prep, idx, nodes1, mpv1, results, () => hooks.onProgress?.('pass1', ++done1 / n));
    }));

    const build = (): AnalysisData => ({
      headers: meta.headers, version: 'Stockfish 17.1', depth: cfg.nodes2, multipv: 3,
      totalMs: Date.now() - t0, moves: prep.moves,
      positions: prep.positions.map((p, i) => ({ ...p, lines: results.get(i)?.lines ?? [] })),
    });
    hooks.onPartial?.(reviewGame(build()));

    // ---- pass 2: deepen the most important positions until the time budget is used
    const R1 = reviewGame(build(), { book: false });
    let nodesSum = 0, msSum = 0;
    results.forEach((r) => { nodesSum += r.nodes; msSum += r.ms; });
    const nps = nodesSum && msSum ? nodesSum / msSum : 280; // nodes per ms per worker
    const costMs = cfg.nodes2 / nps / cfg.workers; // wall-clock cost of one pass-2 position
    let left = budgetMs - (Date.now() - t0);
    const wpOf = (l: EngineLine, color: 'w' | 'b') => { const w = l.kind === 'mate' ? (l.val > 0 ? 100 : 0) : winPct(l.val); return color === 'w' ? w : 100 - w; };
    const cand: { i: number; pr: number }[] = [];
    R1.moves.forEach((m, i) => {
      if (prep.over[i] || prep.legal[i] === 1) return;
      const l = prep.positions[i] && results.get(i)?.lines;
      const gap = l && l[1] ? Math.abs(m.wpBefore - wpOf(l[1], m.color)) : 0;
      const swing = Math.abs(R1.graph[i + 1] - R1.graph[i]);
      const crit = m.cls === 'brilliant' || m.cls === 'great' ? 20 : 0;
      const bad = ['miss', 'mistake', 'blunder', 'inaccuracy'].includes(m.cls) ? 10 : 0;
      const pr = Math.max(m.loss, crit, gap >= 7 && m.wpBefore > 8 && m.wpBefore < 92 ? 8 : 0, swing >= 5 ? swing : 0, bad);
      if (pr >= 3) cand.push({ i, pr });
    });
    cand.sort((a, b) => b.pr - a.pr);
    const chosen: number[] = [];
    const seen = new Set<number>();
    for (const c of cand) {
      const add = [c.i, c.i + 1].filter((x) => x < n && !seen.has(x) && !prep.over[x] && prep.legal[x] > 1);
      const cost = add.length * costMs;
      if (cost <= left) { add.forEach((x) => { seen.add(x); chosen.push(x); }); left -= cost; }
    }
    if (chosen.length) {
      chosen.sort((a, b) => a - b);
      const pass2 = new Map<number, { lines: EngineLine[]; nodes: number; ms: number }>();
      let done2 = 0;
      const deadline = t0 + budgetMs + 1500; // small grace
      const queue = [...chosen];
      await Promise.all(engines.map(async (e) => {
        await e.setMultiPv(3);
        for (;;) {
          const i = queue.shift();
          if (i === undefined) break;
          if (Date.now() > deadline) break;
          const r = await e.search(prep.positions[i].fen, { nodes: cfg.nodes2 });
          pass2.set(i, { lines: r.lines, nodes: r.nodes, ms: r.ms });
          hooks.onProgress?.('pass2', ++done2 / chosen.length);
        }
      }));
      pass2.forEach((r, i) => { if (r.lines.length) results.set(i, r); });
    }
    return build();
  } finally {
    engines.forEach((e) => e.kill());
  }
}
