'use client';
import React from 'react';
import { CLASS_META, ReviewMove } from '../../lib/review/types';

const NOTABLE = new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']);

export const EvalGraph: React.FC<{
  graph: number[]; moves: ReviewMove[]; current: number; onSelect: (ply: number) => void;
}> = ({ graph, moves, current, onSelect }) => {
  const W = 600, H = 110, n = graph.length - 1 || 1;
  const x = (i: number) => (i / n) * W;
  const y = (wp: number) => H - (wp / 100) * H;
  const line = graph.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${W} ${H} L0 ${H} Z`;

  const pick = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onSelect(Math.max(0, Math.min(graph.length - 1, Math.round(((e.clientX - r.left) / r.width) * n))));
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-[90px] shrink-0 rounded-md cursor-pointer bg-wood-950 border border-wood-800" onClick={pick}>
      <rect width={W} height={H} fill="#1b1612" />
      <path d={area} fill="#e9dfc7" opacity={0.92} />
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#c5a858" strokeWidth={0.8} strokeDasharray="4 4" opacity={0.6} />
      <path d={line} fill="none" stroke="#c5a858" strokeWidth={1.4} />
      {moves.filter(m => NOTABLE.has(m.cls)).map(m => (
        <circle key={m.ply} cx={x(m.ply)} cy={y(graph[m.ply])} r={4.2} fill={CLASS_META[m.cls].color} stroke="#1b1612" strokeWidth={1.2} />
      ))}
      <line x1={x(current)} x2={x(current)} y1={0} y2={H} stroke="#fff" strokeWidth={1.2} opacity={0.85} />
    </svg>
  );
};
