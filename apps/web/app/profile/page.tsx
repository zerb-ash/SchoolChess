'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/useAuth';

/** /profile has no content of its own: send signed-in players to their profile, everyone else home. */
export default function ProfileRedirectPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (user) router.replace(`/profile/@${user.username}`);
    else if (!loading) router.replace('/');
  }, [user, loading, router]);

  return <div className="max-w-sm mx-auto mt-24 text-center text-parchment-400 text-sm animate-pulse">Opening your profile…</div>;
}
