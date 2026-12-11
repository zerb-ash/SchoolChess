'use client';
// The site's decals: page art, notation tape and the round seal.
import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { usePathname } from 'next/navigation';

const ART: Record<string, { piece: string; word: string }> = {
  '/play': { piece: 'knight', word: 'FIGHT' },
  '/watch': { piece: 'knight', word: 'LIVE' },
  '/puzzles': { piece: 'bishop', word: 'SOLVE' },
  '/learn': { piece: 'rook', word: 'STUDY' },
  '/leaderboards': { piece: 'king', word: 'RANKS' },
  '/find': { piece: 'pawn', word: 'RIVALS' },
  '/achievements': { piece: 'queen', word: 'GLORY' },
  '/settings': { piece: 'rook', word: 'SETUP' },
  '/sandbox': { piece: 'pawn', word: 'SANDBOX' },
  '/admin': { piece: 'king', word: 'CONTROL' },
};

/** Poster header behind the title of each section page. */
export function PageArt() {
  const art = ART[usePathname()];
  if (!art) return null;
  return (
    <div aria-hidden className="page-art">
      <span className="page-art-slash" />
      <span className="page-art-word">{art.word}</span>
      <img src={`/art/${art.piece}.webp`} alt="" className="page-art-piece" />
    </div>
  );
}

const TAPE = ['1. e4', 'CHECK', 'O-O-O', '!!', 'Nf7 FORK', '★', 'Qxh7#', 'NO TAKEBACKS', '0-1', 'EN PASSANT', '★', 'THE BEST MOVE WINS'];

export function Tape({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`tape ${className}`}>
      <div className="tape-run">
        {[0, 1].map(i => <span key={i}>{TAPE.map((t, k) => <b key={k}>{t}</b>)}</span>)}
      </div>
    </div>
  );
}

export function Seal({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 120" className={`seal ${className}`}>
      <circle cx="60" cy="60" r="58" className="fill-brass-500" />
      <circle cx="60" cy="60" r="52" fill="none" stroke="#fff" strokeWidth="1" strokeDasharray="3 3" />
      <path id="seal-ring" d="M60 60m-40 0a40 40 0 1 1 80 0a40 40 0 1 1 -80 0" fill="none" />
      <text fill="#fff" fontSize="10.5" letterSpacing="1.6" className="font-serif">
        <textPath href="#seal-ring" textLength="248">FREE TO PLAY ★ NO PAYWALL ★ FOREVER ★</textPath>
      </text>
      <path fill="#fff" transform="translate(40 38) scale(1.65)" d="M5 19h14v2H5zM4 7l4 4 4-7 4 7 4-4-2 10H6z" />
    </svg>
  );
}

/** Appears once you are well down a long page. */
export function BackToTop() {
  const [far, setFar] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const check = () => setFar(window.scrollY > window.innerHeight);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [path]);
  const up = () => window.scrollTo({ top: 0, behavior: document.documentElement.getAttribute('data-motion') === 'off' ? 'auto' : 'smooth' });
  return (
    <button onClick={up} aria-label="Back to top" title="Back to top" tabIndex={far ? 0 : -1} aria-hidden={!far}
      className={`fixed right-4 bottom-36 lg:bottom-24 z-30 w-12 h-12 flex items-center justify-center bg-mint-500 text-white border-2 border-parchment-100 shadow-[4px_4px_0_rgb(0_0_0/0.6)] cursor-pointer transition duration-200 hover:-translate-y-1 ${far ? 'opacity-100' : 'opacity-0 translate-y-3 pointer-events-none'}`}>
      <ArrowUp className="w-5 h-5" />
    </button>
  );
}
