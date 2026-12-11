// Shared by the Watch page and the spectator view.
export interface LivePlayer { username: string; rating: number; avatarUrl?: string | null }
export interface LiveGame {
  gameId: string;
  white: LivePlayer;
  black: LivePlayer;
  timeControl: string;
  rated: boolean;
  fen: string;
  turn: 'w' | 'b';
  moveNumber: number;
  whiteClockMs: number;
  blackClockMs: number;
  spectators: number;
  whiteConnected: boolean;
  blackConnected: boolean;
  status: 'active' | 'completed' | 'aborted' | 'pending';
  result: string | null;
  termination: string | null;
  serverTimestamp: number;
}

export const MAX_SPECTATORS = 10;

export function categoryOf(tc?: string): 'Bullet' | 'Blitz' | 'Rapid' | 'Classical' {
  const base = parseInt((tc || '5+0').split('+')[0], 10) || 5;
  return base <= 2 ? 'Bullet' : base <= 5 ? 'Blitz' : base <= 30 ? 'Rapid' : 'Classical';
}

export const averageRating = (g: LiveGame) => (g.white.rating + g.black.rating) / 2;

/** Highest rated first; the game id breaks ties so the order never flickers. */
export const byRating = (a: LiveGame, b: LiveGame) => averageRating(b) - averageRating(a) || a.gameId.localeCompare(b.gameId);

export function formatClock(ms: number): string {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  if (ms < 20000) return `0:${String(s).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function endingText(termination?: string | null): string {
  switch (termination) {
    case 'resignation': return 'by resignation';
    case 'checkmate': return 'by checkmate';
    case 'timeout': return 'on time';
    case 'abandoned': return 'by abandonment';
    case 'draw_agreement': return 'by agreement';
    case 'stalemate': return 'by stalemate';
    case 'aborted': return 'game aborted';
    default: return '';
  }
}
