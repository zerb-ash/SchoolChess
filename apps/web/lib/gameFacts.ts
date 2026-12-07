/** What the server says about one finished rated game. */
export interface GameFact { color: 'w' | 'b'; outcome: 'win' | 'loss' | 'draw'; plies: number; opening: string[]; mate: boolean; castleLong: boolean; promo: boolean }
