import React from 'react';

/** Arrow overlay for hints and lessons. Knight moves bend like an L. */
export function MoveArrow({ from, to, flipped }: { from: string; to: string; flipped: boolean }) {
  const pos = (sq: string) => {
    let f = sq.charCodeAt(0) - 97, r = 8 - Number(sq[1]);
    if (flipped) { f = 7 - f; r = 7 - r; }
    return { f, r, x: f * 12.5 + 6.25, y: r * 12.5 + 6.25 };
  };
  const s = pos(from), e = pos(to);
  const adf = Math.abs(e.f - s.f), adr = Math.abs(e.r - s.r);
  const corner = adf * adr === 2 ? (adf === 2 ? { x: e.x, y: s.y } : { x: s.x, y: e.y }) : null;
  const last = corner ?? s;
  const len = Math.hypot(e.x - last.x, e.y - last.y) || 1;
  const end = { x: e.x - ((e.x - last.x) / len) * 3.4, y: e.y - ((e.y - last.y) / len) * 3.4 };
  const points = [s, ...(corner ? [corner] : []), end].map(p => `${p.x},${p.y}`).join(' ');
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none z-20" aria-label={`Move ${from} to ${to}`}>
      <defs>
        <marker id="hint-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#f0a030" /></marker>
      </defs>
      <polyline points={points} fill="none" stroke="#f0a030" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.92" markerEnd="url(#hint-head)" />
    </svg>
  );
}
