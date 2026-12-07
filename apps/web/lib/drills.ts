/** Technique drills: play the position out against the engine. */
export interface Drill { id: string; name: string; level: 'Basic' | 'Club' | 'Expert' | 'Master'; goal: 'mate' | 'promote' | 'draw'; moves: number; fen: string; idea: string }

export const DRILLS: Drill[] = [
  { id: 'two-rooks', name: 'Two rooks mate', level: 'Basic', goal: 'mate', moves: 15, fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1', idea: 'Take turns cutting off ranks, like a ladder.' },
  { id: 'queen', name: 'King and queen mate', level: 'Basic', goal: 'mate', moves: 20, fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', idea: 'Shrink the box with the queen, then bring your king. Watch for stalemate.' },
  { id: 'rook', name: 'King and rook mate', level: 'Club', goal: 'mate', moves: 35, fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', idea: 'Cut the king off, take the opposition, then check.' },
  { id: 'pawn-key', name: 'King leads the pawn', level: 'Basic', goal: 'promote', moves: 20, fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', idea: 'With your king two squares ahead of nothing to stop it, step sideways first and push last.' },
  { id: 'opposition', name: 'Take the opposition', level: 'Club', goal: 'promote', moves: 25, fen: '8/4k3/8/4K3/8/4P3/8/8 w - - 0 1', idea: 'Spend the spare pawn move to take the opposition, then advance your king.' },
  { id: 'hold-pawn', name: 'Hold the draw against a pawn', level: 'Club', goal: 'draw', moves: 20, fen: '8/8/8/4k3/4p3/8/4K3/8 w - - 0 1', idea: 'Stay in front and meet the king head on.' },
  { id: 'two-bishops', name: 'Two bishops mate', level: 'Expert', goal: 'mate', moves: 45, fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', idea: 'Side by side, the bishops build a wall. Drive the king to a corner.' },
  { id: 'lucena', name: 'Lucena position', level: 'Expert', goal: 'promote', moves: 30, fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', idea: 'Build a bridge: rook to the fourth rank, then shelter behind it.' },
  { id: 'philidor', name: 'Philidor defence', level: 'Expert', goal: 'draw', moves: 25, fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', idea: 'Hold your third rank; when the pawn advances, check from behind.' },
  { id: 'queen-vs-pawn', name: 'Queen against a seventh-rank pawn', level: 'Expert', goal: 'mate', moves: 45, fen: '8/8/8/8/1Q6/8/3pk3/6K1 w - - 0 1', idea: 'Check the king in front of the pawn, and use each such moment to step your king closer.' },
  { id: 'queen-vs-rook', name: 'Queen against rook', level: 'Master', goal: 'mate', moves: 50, fen: '8/8/8/3rk3/8/8/8/3QK3 w - - 0 1', idea: 'Force king and rook apart, then fork.' },
  { id: 'bishop-knight', name: 'Bishop and knight mate', level: 'Master', goal: 'mate', moves: 50, fen: '8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1', idea: 'Drive the king to the corner your bishop controls. The hardest basic mate.' },
  { id: 'queen-rook', name: 'Queen and rook mate', level: 'Basic', goal: 'mate', moves: 10, fen: '4k3/8/8/8/8/8/8/R2QK3 w - - 0 1', idea: 'Cut with one heavy piece, check with the other.' },
  { id: 'back-rank', name: 'Finish on the back rank', level: 'Basic', goal: 'mate', moves: 5, fen: '6k1/8/5K2/8/8/8/8/R7 w - - 0 1', idea: 'Your king already takes the escape squares.' },
  { id: 'corner-queen', name: 'Queen from the far corner', level: 'Basic', goal: 'mate', moves: 18, fen: '7k/8/8/8/2Q5/8/8/K7 w - - 0 1', idea: "Keep a knight's move from the king and walk yours over." },
  { id: 'three-pawns', name: 'Three pawns march', level: 'Basic', goal: 'promote', moves: 20, fen: '4k3/8/8/8/8/8/PPP5/4K3 w - - 0 1', idea: 'Advance together and escort with the king.' },
  { id: 'square-rule', name: 'Outrun the king', level: 'Basic', goal: 'promote', moves: 6, fen: '8/8/8/P5k1/8/8/8/6K1 w - - 0 1', idea: 'If the king is outside the square of the pawn, just run.' },
  { id: 'connected', name: 'Connected passers', level: 'Basic', goal: 'promote', moves: 20, fen: '8/8/4k3/8/3PP3/4K3/8/8 w - - 0 1', idea: 'Side by side they protect their own advance.' },
  { id: 'rook-escort', name: 'Rook and pawn', level: 'Basic', goal: 'promote', moves: 20, fen: '4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1', idea: 'Use the rook to keep the enemy king away.' },
  { id: 'rook-bishop', name: 'Rook and bishop mate', level: 'Basic', goal: 'mate', moves: 20, fen: '8/8/8/4k3/8/8/8/R1B1K3 w - - 0 1', idea: 'Cut with the rook, cover squares with the bishop.' },
  { id: 'rook-knight', name: 'Rook and knight mate', level: 'Club', goal: 'mate', moves: 25, fen: '8/8/8/4k3/8/8/8/RN2K3 w - - 0 1', idea: 'Box the king to the edge before bringing the knight.' },
  { id: 'breakthrough', name: 'Pawn breakthrough', level: 'Club', goal: 'promote', moves: 10, fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', idea: 'Push the middle pawn first.' },
  { id: 'outside-passer', name: 'Outside passed pawn', level: 'Club', goal: 'promote', moves: 30, fen: '8/5pk1/6p1/8/P5P1/5P2/5K2/8 w - - 0 1', idea: 'The far pawn drags their king away so yours can feast.' },
  { id: 'right-bishop', name: 'Bishop and the right rook pawn', level: 'Club', goal: 'promote', moves: 20, fen: '8/6k1/8/7P/5K2/8/8/2B5 w - - 0 1', idea: 'Your bishop controls the queening square, so it wins.' },
  { id: 'minor-escort', name: 'Knight escorts a pawn', level: 'Club', goal: 'promote', moves: 30, fen: '4k3/8/8/8/8/8/3PN3/4K3 w - - 0 1', idea: 'King first, knight second, pawn last.' },
  { id: 'king-behind', name: 'Draw with the king in front', level: 'Club', goal: 'draw', moves: 20, fen: '8/4k3/8/4P3/4K3/8/8/8 b - - 0 1', idea: 'Stay in front and take the opposition when their king steps up.' },
  { id: 'rook-pawn-draw', name: 'The rook pawn draw', level: 'Club', goal: 'draw', moves: 20, fen: '7k/8/8/7P/6K1/8/8/8 b - - 0 1', idea: 'Never leave the corner.' },
  { id: 'wrong-bishop', name: 'The wrong bishop', level: 'Expert', goal: 'draw', moves: 25, fen: '7k/8/8/7P/5K2/3B4/8/8 b - - 0 1', idea: 'Their bishop cannot touch the corner. Sit in it.' },
  { id: 'reti', name: "Reti's study", level: 'Master', goal: 'draw', moves: 15, fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1', idea: 'Walk diagonally: chase the pawn and support yours at once.' },
  { id: 'queen-vs-bishop', name: 'Queen against bishop', level: 'Expert', goal: 'mate', moves: 35, fen: '8/8/8/3bk3/8/8/8/3QK3 w - - 0 1', idea: 'Gain time with checks that also attack the bishop.' },
  { id: 'queen-vs-knight', name: 'Queen against knight', level: 'Expert', goal: 'mate', moves: 40, fen: '8/8/8/3nk3/8/8/8/3QK3 w - - 0 1', idea: 'Keep clear of forks while you squeeze.' },
  { id: 'rooks-vs-bishop', name: 'Two rooks against bishop', level: 'Expert', goal: 'mate', moves: 40, fen: '4k3/4b3/8/8/8/8/8/R3K2R w - - 0 1', idea: 'Use one rook to cut and one to win the bishop.' },
  { id: 'knight-pawn-seventh', name: 'Queen against a knight pawn', level: 'Expert', goal: 'mate', moves: 45, fen: '8/4Q3/8/8/8/8/1pk5/6K1 w - - 0 1', idea: 'Force the king in front of the pawn, then approach.' },
];

const LEVELS = ['Basic', 'Club', 'Expert', 'Master'];
DRILLS.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
