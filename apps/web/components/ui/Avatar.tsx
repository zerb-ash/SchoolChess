import React from 'react';

/** Profile picture with an initial behind it, so a missing or broken image still reads. */
export function Avatar({ name, url, className = 'w-8 h-8' }: { name: string; url?: string; className?: string }) {
  return (
    <span className={`relative shrink-0 overflow-hidden rounded bg-brass-500 text-wood-950 flex items-center justify-center text-sm font-bold ${className}`}>
      {name.charAt(0).toUpperCase()}
      {url && <img key={url} src={url} alt="" className="absolute inset-0 w-full h-full object-cover" onError={e => { e.currentTarget.style.display = 'none'; }} />}
    </span>
  );
}
