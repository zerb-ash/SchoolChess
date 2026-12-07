export interface Line { id: string; name: string; side: 'w' | 'b'; idea: string; moves: string }
export const LINES: Line[] = [
  { id: 'italian', name: 'Italian Game', side: 'w', idea: 'Aim the bishop at f7, castle early, then build the centre.', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O' },
  { id: 'ruy', name: 'Ruy Lopez', side: 'w', idea: 'Pressure the knight that defends e5.', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3' },
  { id: 'scotch', name: 'Scotch Game', side: 'w', idea: 'Open the centre on move three.', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5' },
  { id: 'queens', name: "Queen's Gambit", side: 'w', idea: 'Offer the c-pawn to pull Black off the centre.', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3' },
  { id: 'london', name: 'London System', side: 'w', idea: 'One solid setup against almost anything.', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3' },
  { id: 'sicilian', name: 'Sicilian Najdorf', side: 'b', idea: 'Fight for d4 from the side and keep the game unbalanced.', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { id: 'french', name: 'French Defence', side: 'b', idea: 'Lock the centre, then hit it with ...c5.', moves: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7' },
  { id: 'caro', name: 'Caro-Kann', side: 'b', idea: 'Challenge e4 while keeping the light bishop free.', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6' },
  { id: 'kid', name: "King's Indian", side: 'b', idea: 'Let White take the centre, then strike back.', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5' },
];
