// The openings that have their own accomplishments. `uses` looks at the SAN moves of a game.
export interface Family { id: string; name: string; match: RegExp; side: 'w' | 'b'; uses: (m: string[]) => boolean }
const starts = (line: string) => (m: string[]) => line.split(' ').every((san, i) => m[i] === san);

export const FAMILIES: Family[] = [
  { id: 'italian', name: 'Italian Game', match: /^Italian/, side: 'w', uses: starts('e4 e5 Nf3 Nc6 Bc4') },
  { id: 'ruy', name: 'Ruy Lopez', match: /^Ruy Lopez/, side: 'w', uses: starts('e4 e5 Nf3 Nc6 Bb5') },
  { id: 'scotch', name: 'Scotch Game', match: /^Scotch/, side: 'w', uses: starts('e4 e5 Nf3 Nc6 d4') },
  { id: 'queens', name: "Queen's Gambit", match: /^Queen's Gambit/, side: 'w', uses: starts('d4 d5 c4') },
  { id: 'london', name: 'London System', match: /London/, side: 'w', uses: m => m[0] === 'd4' && (m[2] === 'Bf4' || m[4] === 'Bf4') },
  { id: 'english', name: 'English Opening', match: /^English/, side: 'w', uses: starts('c4') },
  { id: 'kings-gambit', name: "King's Gambit", match: /^King's Gambit/, side: 'w', uses: starts('e4 e5 f4') },
  { id: 'sicilian', name: 'Sicilian', match: /^Sicilian/, side: 'b', uses: starts('e4 c5') },
  { id: 'french', name: 'French Defence', match: /^French/, side: 'b', uses: starts('e4 e6') },
  { id: 'caro', name: 'Caro-Kann', match: /^Caro-Kann/, side: 'b', uses: starts('e4 c6') },
  { id: 'kid', name: "King's Indian", match: /^King's Indian/, side: 'b', uses: starts('d4 Nf6 c4 g6') },
  { id: 'scandi', name: 'Scandinavian', match: /^Scandinavian/, side: 'b', uses: starts('e4 d5') },
];
