import { Chess } from 'chess.js';
import { lookupOpening } from './book.js';
import {
  AnalysisData, CLASS_KEYS, EngineLine, GameReviewResult, MoveClass, ReviewArrow, ReviewMove, SideSummary,
} from './types.js';

type Color = 'w' | 'b';
type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export const VAL: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<PieceType, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Lichess win-probability curve (centipawns -> 0..100). */
export const winPct = (cp: number): number => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);

/** Win-% lost thresholds (same scale as chess.com "expected points" x100). */
export const THRESH = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 };

const whiteWp = (line: EngineLine): number => (line.kind === 'mate' ? (line.val > 0 ? 100 : 0) : winPct(line.val));
const wpOf = (line: EngineLine | undefined | null, color: Color): number => {
  if (!line) return 50;
  const w = whiteWp(line);
  return color === 'w' ? w : 100 - w;
};
const mateFor = (line: EngineLine | undefined | null, color: Color): number | null =>
  line && line.kind === 'mate' && (color === 'w' ? line.val > 0 : line.val < 0) ? Math.abs(line.val) : null;
const mateAgainst = (line: EngineLine | undefined | null, color: Color): number | null =>
  line && line.kind === 'mate' && (color === 'w' ? line.val < 0 : line.val > 0) ? Math.abs(line.val) : null;
const material = (chess: Chess, color: Color): number => {
  let s = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.color === color) s += VAL[p.type as PieceType];
  return s;
};
const fmtEval = (line: EngineLine | undefined | null): string =>
  !line ? '0.0' : line.kind === 'mate' ? (line.val > 0 ? `+M${line.val}` : `-M${-line.val}`) : (line.val >= 0 ? '+' : '') + (line.val / 100).toFixed(1);

const mv = (c: Chess, u: string) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const pvSan = (fen: string, pv: string[], n = 4): string[] => {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of pv.slice(0, n)) {
    try { out.push(mv(c, u).san); } catch { break; }
  }
  return out;
};

export interface ReviewOptions {
  /** Label opening moves as Book (default true). Disabled while planning pass 2. */
  book?: boolean;
}

export function reviewGame(data: AnalysisData, opts: ReviewOptions = {}): GameReviewResult {
  const useBook = opts.book !== false;
  const { moves, positions } = data;
  const out: ReviewMove[] = [];
  let prevLoss = 0;
  let opening: [string, string] | null = null;

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i], pos = positions[i], next = positions[i + 1], color = m.color;
    const lines = pos.lines, top = lines[0];
    const fenAfter = new Chess(pos.fen);
    mv(fenAfter, m.uci);
    const over = fenAfter.isGameOver();
    const playedIdx = lines.findIndex((l) => l.pv[0] === m.uci);
    const isTop = playedIdx === 0;
    const wpBest = wpOf(top, color);
    const afterLine: EngineLine | undefined = playedIdx >= 0 ? lines[playedIdx] : next?.lines[0];
    const wpPlayed = over ? (fenAfter.isCheckmate() ? 100 : 50) : wpOf(afterLine, color);
    const loss = isTop ? 0 : Math.max(0, wpBest - wpPlayed);
    const bestSan = top ? pvSan(pos.fen, top.pv, 1)[0] ?? null : null;
    const bestLine = top ? pvSan(pos.fen, top.pv, 5) : [];
    const second = lines[1];

    // Opponent's best reply after the played move.
    const replyUci = over ? null : playedIdx >= 0 ? lines[playedIdx].pv[1] : next?.lines[0]?.pv[0];
    let replySan: string | null = null;
    let hung: { piece: PieceType; square: string } | null = null;
    let sacrifice = 0;
    if (replyUci) {
      const c = new Chess(fenAfter.fen());
      try {
        const r = mv(c, replyUci);
        replySan = r.san;
        const base = new Chess(pos.fen);
        const mover0 = material(base, color), opp0 = material(base, color === 'w' ? 'b' : 'w');
        const mover1 = material(c, color), opp1 = material(c, color === 'w' ? 'b' : 'w');
        sacrifice = (mover1 - mover0) - (opp1 - opp0);
        if (r.captured && VAL[r.captured as PieceType] >= 3) hung = { piece: r.captured as PieceType, square: r.to };
      } catch { /* illegal reply in stale PV: ignore */ }
    }

    // Settled sacrifice: follow the engine line 4 plies, let recaptures happen, material must still be down.
    let sacrifice4 = sacrifice;
    if (playedIdx >= 0 && lines[playedIdx].pv.length >= 2) {
      const c = new Chess(pos.fen);
      const m0 = material(c, color), o0 = material(c, color === 'w' ? 'b' : 'w');
      let ok = true;
      for (const u of lines[playedIdx].pv.slice(0, 4)) {
        try { mv(c, u); } catch { ok = false; break; }
      }
      if (ok) {
        const hist = c.history({ verbose: true });
        const last = hist[hist.length - 1];
        if (last && last.color !== color && last.captured && !c.isGameOver()) {
          const rec = c.moves({ verbose: true })
            .filter((x) => x.to === last.to && x.captured)
            .sort((a, b) => VAL[a.piece as PieceType] - VAL[b.piece as PieceType])[0];
          if (rec) c.move(rec);
        }
        sacrifice4 = (material(c, color) - m0) - (material(c, color === 'w' ? 'b' : 'w') - o0);
      }
      if (c.isCheckmate()) sacrifice4 = Math.min(sacrifice4, sacrifice);
    }

    const prior = prevLoss;
    let cls: MoveClass;
    if (isTop || loss <= 0.05) cls = 'best';
    else if (loss <= THRESH.excellent) cls = 'excellent';
    else if (loss <= THRESH.good) cls = 'good';
    else if (loss <= THRESH.inaccuracy) cls = 'inaccuracy';
    else if (loss <= THRESH.mistake) cls = 'mistake';
    else cls = 'blunder';
    if ((cls === 'mistake' || cls === 'blunder') && prior >= 10 && wpBest >= 60 && wpPlayed >= 40) cls = 'miss';
    if (cls === 'best' && second && !over && wpBest - wpOf(second, color) >= 12 && wpBest < 92 && wpBest > 12) cls = 'great';
    const isBrilliant =
      (cls === 'best' || cls === 'great' || cls === 'excellent') &&
      loss <= 2 && sacrifice <= -3 && sacrifice4 <= -3 && wpPlayed >= 55;
    if (isBrilliant) cls = 'brilliant';
    const bk = useBook ? lookupOpening(fenAfter.fen()) : null;
    if (bk && !over) { cls = 'book'; opening = bk; }

    // ---- explanations (mover voice = "you", opponent voice = "they") ----
    const pct = (x: number) => Math.round(x) + '%';
    const mF = mateFor(top, color);
    const mA = next && !over ? mateAgainst(next.lines[0], color) : null;
    let motif: string | null = null;
    const secondSan = second ? pvSan(pos.fen, second.pv, 1)[0] : undefined;
    const mt = playedIdx >= 0 ? mateFor(lines[playedIdx], color) : null;
    const chances = (v: boolean) => (v ? 'Your winning chances' : 'Their winning chances');
    const text = { you: '', they: '' };

    if (cls === 'brilliant') {
      motif = 'sacrifice';
      const tail = bestLine.length > 1 ? ` Main line: ${bestLine.join(' ')}.` : '';
      const net = Math.abs(sacrifice);
      text.you = `${m.san} is brilliant! A sound sacrifice — you give up material (net ${net} points after ${replySan || 'the reply'}) ` +
        (mt ? `but it forces checkmate in ${mt}.` : `but your position stays ${wpPlayed >= 70 ? 'winning' : 'healthy'}.`) + tail;
      text.they = `${m.san} is brilliant! A sound sacrifice — they give up material (net ${net} points after ${replySan || 'the reply'}) ` +
        (mt ? `but it forces checkmate in ${mt}.` : `but their position stays ${wpPlayed >= 70 ? 'winning' : 'healthy'}.`) + tail;
    } else if (cls === 'great') {
      const w2 = pct(wpOf(second, color));
      text.you = `${m.san} is a great move — it's the only move that keeps your position. The next best option (${secondSan}) drops your winning chances to ${w2}.`;
      text.they = `${m.san} is a great move — it's the only move that keeps their position. The next best option (${secondSan}) drops their winning chances to ${w2}.`;
    } else if (cls === 'best') {
      text.you = text.they = `${m.san} is the best move.`;
    } else if (cls === 'book') {
      text.you = text.they = `${m.san} is a book move${opening ? ' — ' + opening[1] + ' (' + opening[0] + ')' : ''}.`;
    } else if (cls === 'excellent') {
      text.you = text.they = `${m.san} is an excellent move. ${bestSan} was only slightly more accurate.`;
    } else if (cls === 'good') {
      text.you = text.they = `${m.san} is a good move. ${bestSan} was a little stronger (${pct(wpBest)} vs ${pct(wpPlayed)} winning chances).`;
    } else {
      const why = { you: '', they: '' };
      if (mF && loss > 0) {
        motif = 'missed_mate';
        why.you = `You missed a forced checkmate in ${mF} with ${bestSan}.`;
        why.they = `They missed a forced checkmate in ${mF} with ${bestSan}.`;
      } else if (mA) {
        motif = 'allows_mate';
        why.you = why.they = `This allows ${replySan || 'a reply'} and a forced checkmate in ${mA}.`;
      } else if (hung) {
        motif = 'hangs_piece';
        why.you = `This lets your opponent play ${replySan} and win your ${NAME[hung.piece]} on ${hung.square}.`;
        why.they = `This lets you play ${replySan} and win their ${NAME[hung.piece]} on ${hung.square}.`;
      } else if (bestSan && /x/.test(bestSan)) {
        motif = 'missed_capture';
        why.you = `You missed the capture ${bestSan}.`;
        why.they = `They missed the capture ${bestSan}.`;
      } else if (bestSan && /\+/.test(bestSan)) {
        motif = 'missed_check';
        why.you = why.they = `${bestSan} was a stronger forcing move.`;
      }
      const label = cls === 'inaccuracy' ? 'an inaccuracy' : 'a ' + cls;
      const head = {
        you: cls === 'miss' ? `${m.san} is a miss — your opponent just erred and you didn't make them pay.` : `${m.san} is ${label}.`,
        they: cls === 'miss' ? `${m.san} is a miss — you slipped, but they didn't make you pay.` : `${m.san} is ${label}.`,
      };
      const tail = ` Best was ${bestSan}${bestLine.length > 1 ? ' (' + bestLine.join(' ') + ')' : ''}.`;
      text.you = `${head.you} ${chances(true)} fell from ${pct(wpBest)} to ${pct(wpPlayed)}. ${why.you}${tail}`.replace(/\s+/g, ' ');
      text.they = `${head.they} ${chances(false)} fell from ${pct(wpBest)} to ${pct(wpPlayed)}. ${why.they}${tail}`.replace(/\s+/g, ' ');
    }

    const arrows: ReviewArrow[] = [];
    if (bestSan && !isTop && top) arrows.push({ from: top.pv[0].slice(0, 2), to: top.pv[0].slice(2, 4), kind: 'best' });
    arrows.push({ from: m.from, to: m.to, kind: 'played' });
    if (isTop && second) arrows.push({ from: second.pv[0].slice(0, 2), to: second.pv[0].slice(2, 4), kind: 'alt' });

    out.push({
      ply: i + 1, san: m.san, uci: m.uci, color, cls,
      loss: +loss.toFixed(1), wpBefore: +wpBest.toFixed(1), wpAfter: +wpPlayed.toFixed(1),
      evalBefore: fmtEval(top), evalAfter: over ? (fenAfter.isCheckmate() ? '#' : '0.0') : fmtEval(afterLine),
      best: bestSan, bestLine, replySan, text: text.you, textOpp: text.they, motif, arrows,
      fen: fenAfter.fen(), fenBefore: pos.fen,
    });
    prevLoss = loss;
  }

  // Evaluation graph (White's win %), including the start position.
  const graph = positions.map((p) => {
    if (p.lines[0]) return whiteWp(p.lines[0]);
    if (moves.length && p.ply === moves.length) {
      const g = new Chess(p.fen);
      return g.isCheckmate() ? (moves[moves.length - 1].color === 'w' ? 100 : 0) : 50;
    }
    return 50;
  });

  const summary = {} as { w: SideSummary; b: SideSummary };
  for (const c of ['w', 'b'] as const) {
    const side = out.filter((x) => x.color === c);
    const accs = side.map((x) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * x.loss) - 3.1669)));
    const mean = accs.reduce((a, b) => a + b, 0) / (accs.length || 1);
    const harm = accs.length / accs.reduce((t, v) => t + 1 / Math.max(v, 0.5), 0);
    const accuracy = accs.length ? +((mean + harm) / 2).toFixed(1) : 0;
    const counts = Object.fromEntries(CLASS_KEYS.map((k) => [k, side.filter((x) => x.cls === k).length])) as Record<MoveClass, number>;
    summary[c] = {
      accuracy, counts,
      rating: Math.round(Math.max(100, 400 + 2600 * Math.pow(accuracy / 100, 3)) / 50) * 50,
    };
  }

  return {
    opening: opening ? { eco: opening[0], name: opening[1] } : null,
    headers: data.headers, engine: data.version, depth: data.depth, multipv: data.multipv, totalMs: data.totalMs,
    positions: positions.length, graph, summary, moves: out,
  };
}
