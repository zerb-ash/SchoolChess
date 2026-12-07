// Placeholders shaped like the content that is coming, so nothing jumps when it arrives.
import React from 'react';

export const Bone = ({ className = '' }: { className?: string }) => <span aria-hidden className={`skeleton block ${className}`} />;

export function CardGrid({ count = 9, card = 'h-28', cols = 'sm:grid-cols-2 lg:grid-cols-3' }: { count?: number; card?: string; cols?: string }) {
  return (
    <div role="status" aria-label="Loading" className={`grid ${cols} gap-3`}>
      {Array.from({ length: count }, (_, i) => <Bone key={i} className={card} />)}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading profile" className="page !max-w-4xl">
      <Bone className="h-72" />
      <Bone className="h-12" />
      <CardGrid count={3} card="h-32" cols="grid-cols-3" />
      <Bone className="h-72" />
    </div>
  );
}
