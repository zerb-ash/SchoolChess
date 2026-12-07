'use client';

import { PageHeader } from '../../components/ui/PageHeader';
import { authHeaders, socketProtocols } from '../../lib/authHeaders';
import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Swords,
  Plus,
  KeyRound,
  AlertCircle,
  ArrowRight,
  X,
  Bot,
  SlidersHorizontal,
  Dices,
} from 'lucide-react';
import { BulletIcon, BlitzIcon, RapidIcon, ClassicalIcon } from '../../components/icons/ChessModeIcons';
import { useAuth } from '../../lib/useAuth';
import { AuthModal } from '../../components/auth/AuthModal';
import { getClientPlayerId, getClientPlayerUsername } from '../../lib/guestPlayer';

import { getApiBaseUrl } from '../../lib/config';

const API_BASE = getApiBaseUrl();

type CategoryFilter = 'all' | 'bullet' | 'blitz' | 'rapid' | 'classical';

export default function PlayPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [authRequiredModalOpen, setAuthRequiredModalOpen] = useState(false);

  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');

  const [activeQueue, setActiveQueue] = useState<{
    timeControl: string;
    waitSeconds: number;
    ratingRange: number;
  } | null>(null);

  const [joinCode, setJoinCode] = useState('');
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  const [joiningCode, setJoiningCode] = useState(false);

  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [challengeTimeControl, setChallengeTimeControl] = useState('5+0');
  const [challengeSide, setChallengeSide] = useState<'white' | 'black' | 'random'>('random');
  const [challengeRated, setChallengeRated] = useState(true);
  const [creatingChallenge, setCreatingChallenge] = useState(false);

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const currentQueueTokenRef = useRef<string | null>(null);

  const [queueCounts, setQueueCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    let isMounted = true;
    const fetchCounts = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/matchmaking/counts`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.counts) {
            setQueueCounts(data.counts);
          }
        }
      } catch {}
    };

    fetchCounts();
    const interval = setInterval(fetchCounts, 3000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('schoolchess_matchmaking_bus');
    channel.onmessage = (event) => {
      const data = event.data;
      if (data?.type === 'QUEUE_STARTED') {
        if (data.queueToken && data.queueToken !== currentQueueTokenRef.current) {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          currentQueueTokenRef.current = null;
          setActiveQueue(null);
        }
      } else if (data?.type === 'QUEUE_CANCELLED' || data?.type === 'QUEUE_MATCHED') {
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
        currentQueueTokenRef.current = null;
        setActiveQueue(null);
      }
    };
    return () => {
      channel.close();
    };
  }, []);

  const categories = [
    { id: 'all', label: 'All Modes' },
    { id: 'bullet', label: 'Bullet' },
    { id: 'blitz', label: 'Blitz' },
    { id: 'rapid', label: 'Rapid' },
    { id: 'classical', label: 'Classical' },
  ] as const;

  const timeControls = [
    { title: '1 min', sub: 'Bullet', speed: '1+0', category: 'bullet', icon: BulletIcon },
    { title: '1 | 1', sub: 'Bullet', speed: '1+1', category: 'bullet', icon: BulletIcon },
    { title: '2 | 1', sub: 'Bullet', speed: '2+1', category: 'bullet', icon: BulletIcon },
    { title: '3 min', sub: 'Blitz', speed: '3+0', category: 'blitz', icon: BlitzIcon },
    { title: '3 | 2', sub: 'Blitz', speed: '3+2', category: 'blitz', icon: BlitzIcon },
    { title: '5 min', sub: 'Blitz', speed: '5+0', category: 'blitz', icon: BlitzIcon },
    { title: '5 | 3', sub: 'Blitz', speed: '5+3', category: 'blitz', icon: BlitzIcon },
    { title: '10 min', sub: 'Rapid', speed: '10+0', category: 'rapid', icon: RapidIcon },
    { title: '15 | 10', sub: 'Rapid', speed: '15+10', category: 'rapid', icon: RapidIcon },
    { title: '30 min', sub: 'Rapid', speed: '30+0', category: 'rapid', icon: RapidIcon },
    { title: '30 | 20', sub: 'Classical', speed: '30+20', category: 'classical', icon: ClassicalIcon },
    { title: '60 min', sub: 'Classical', speed: '60+0', category: 'classical', icon: ClassicalIcon },
  ];

  const filteredControls =
    activeCategory === 'all'
      ? timeControls
      : timeControls.filter((tc) => tc.category === activeCategory);

  const handleJoinQueue = async (speed: string) => {
    if (!user) {
      setAuthRequiredModalOpen(true);
      return;
    }

    const userId = user.id;
    const username = user.username;
    const tcObj = timeControls.find((t) => t.speed === speed);
    const cat = tcObj?.category || 'blitz';
    const modeRating = user?.ratings?.byCategory?.[cat]?.fide ?? user?.ratings?.fide ?? 200;

    try {
      const res = await fetch(`${API_BASE}/api/v1/matchmaking/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          userId,
          username,
          timeControl: speed,
          rating: modeRating,
        }),
      });

      if (!res.ok) throw new Error('Failed to join queue');

      const data = await res.json();
      if (data.status === 'matched' && data.gameId) {
        if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('schoolchess_matchmaking_bus');
          ch.postMessage({ type: 'QUEUE_MATCHED', gameId: data.gameId });
          ch.close();
        }
        router.push(`/game/${data.gameId}?color=${data.color || 'white'}`);
        return;
      }

      const queueToken = data.queueToken;
      currentQueueTokenRef.current = queueToken;

      // Broadcast to other tabs to immediately cancel their matchmaking UI
      if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('schoolchess_matchmaking_bus');
        ch.postMessage({ type: 'QUEUE_STARTED', speed, queueToken, userId });
        ch.close();
      }

      setActiveQueue({
        timeControl: speed,
        waitSeconds: 0,
        ratingRange: 50,
      });

      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = setInterval(async () => {
        try {
          const statusRes = await fetch(`${API_BASE}/api/v1/matchmaking/status?userId=${userId}`, { headers: authHeaders() });
          if (!statusRes.ok) return;
          const statusData = await statusRes.json();
          if (statusData.status === 'matched' && statusData.gameId) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
            currentQueueTokenRef.current = null;
            if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
              const ch = new BroadcastChannel('schoolchess_matchmaking_bus');
              ch.postMessage({ type: 'QUEUE_MATCHED', gameId: statusData.gameId });
              ch.close();
            }
            router.push(`/game/${statusData.gameId}?color=${statusData.color || 'white'}`);
          } else if (statusData.status === 'queued') {
            // Verify if queue was superseded in another tab/mode
            if (
              (statusData.queueToken && currentQueueTokenRef.current && statusData.queueToken !== currentQueueTokenRef.current) ||
              statusData.timeControl !== speed
            ) {
              if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
              }
              currentQueueTokenRef.current = null;
              setActiveQueue(null);
              return;
            }

            setActiveQueue({
              timeControl: statusData.timeControl,
              waitSeconds: statusData.waitSeconds,
              ratingRange: statusData.ratingRange,
            });
          } else if (statusData.status === 'idle') {
            // Queue was cancelled or ended by administrator
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            currentQueueTokenRef.current = null;
            setActiveQueue(null);
          }
        } catch {
          // Continue polling
        }
      }, 1500);
    } catch (err: any) {
      console.error('Queue join error:', err);
      setActiveQueue(null);
    }
  };

  const handleCancelQueue = async () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    currentQueueTokenRef.current = null;
    setActiveQueue(null);

    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('schoolchess_matchmaking_bus');
      ch.postMessage({ type: 'QUEUE_CANCELLED', userId: user?.id });
      ch.close();
    }

    const userId = user?.id || '';
    if (userId) {
      try {
        await fetch(`${API_BASE}/api/v1/matchmaking/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ userId }),
        });
      } catch {
        // Ignore
      }
    }
  };

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinCodeError(null);
    if (!joinCode.trim()) return;

    setJoiningCode(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/challenges/join-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ code: joinCode.trim() }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Room code not found or expired');
      }

      const data = await res.json();
      router.push(`/challenge/${data.token}`);
    } catch (err: unknown) {
      setJoinCodeError(err instanceof Error ? err.message : 'Invalid code');
      setJoiningCode(false);
    }
  };

  const handleCreateChallenge = async () => {
    setCreatingChallenge(true);
    try {
      const myId = getClientPlayerId(user?.id);
      const myUsername = getClientPlayerUsername(user?.username);

      const res = await fetch(`${API_BASE}/api/v1/challenges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          creatorId: myId,
          guestKey: socketProtocols()[1].slice(2),
          creatorUsername: myUsername,
          timeControl: challengeTimeControl,
          side: challengeSide,
          rated: challengeRated,
        }),
      });

      if (!res.ok) throw new Error('Failed to create challenge');

      const data = await res.json();
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(`created_challenge_${data.challenge.token}`, 'true');
        sessionStorage.setItem(`challenge_creator_id_${data.challenge.token}`, data.challenge.creatorId);
      }
      router.push(`/challenge/${data.challenge.token}`);
    } catch {
      setCreatingChallenge(false);
    }
  };

  const [lastTc, setLastTc] = useState<string | null>(null);
  useEffect(() => {
    // ?timeControl= preselects a card; '+' arrives as a space when not encoded
    const q = new URLSearchParams(window.location.search).get('timeControl')?.replace(' ', '+');
    setLastTc(q && timeControls.some(t => t.speed === q) ? q : localStorage.getItem('xchess_last_tc'));
  }, []);
  const quickTc = lastTc || '5+0';
  const play = (speed: string) => {
    localStorage.setItem('xchess_last_tc', speed);
    setLastTc(speed);
    handleJoinQueue(speed);
  };
  const totalWaiting = Object.values(queueCounts).reduce((x, y) => x + y, 0);

  return (
    <div className="page">
      <PageHeader title="Play" sub={totalWaiting > 0 ? `${totalWaiting} waiting for a game now` : 'Pick a clock. We find the opponent.'}>
        <button onClick={() => setChallengeModalOpen(true)} className="btn-secondary"><SlidersHorizontal className="w-4 h-4" />Play a friend</button>
      </PageHeader>

      {activeQueue ? (
        <div className="card p-8 sm:p-12 flex flex-col items-center text-center gap-4 animate-fadeIn">
          <div className="relative w-24 h-24 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full animate-[spin_4s_linear_infinite]" aria-hidden="true">
              <circle cx="50" cy="50" r="46" fill="none" strokeWidth="4" className="stroke-wood-800" />
              <circle cx="50" cy="50" r="46" fill="none" strokeWidth="4" strokeLinecap="round" strokeDasharray="72 217" className="stroke-brass-500" />
            </svg>
            <span className="w-14 text-center font-serif text-2xl font-bold tabular-nums">{activeQueue.waitSeconds}s</span>
          </div>
          <h2 className="h2">Finding an opponent for {activeQueue.timeControl}</h2>
          <div className="chip-off flex items-center">Rating range ±{activeQueue.ratingRange}</div>
          <button onClick={handleCancelQueue} className="btn-secondary w-full max-w-xs">Cancel</button>
        </div>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
            {categories.map(cat => (
              <button key={cat.id} onClick={() => setActiveCategory(cat.id)} className={activeCategory === cat.id ? 'chip-on' : 'chip-off'}>{cat.label}</button>
            ))}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3">
            {filteredControls.map(tc => {
              const Icon = tc.icon;
              const waiting = queueCounts[tc.speed] || 0;
              return (
                <button key={tc.speed} onClick={() => play(tc.speed)} className={`card card-hover p-3 sm:p-4 flex flex-col items-center gap-1 cursor-pointer ${quickTc === tc.speed ? '!border-brass-500' : ''}`}>
                  <Icon className="w-5 h-5" />
                  <span className="text-lg sm:text-xl font-extrabold">{tc.title}</span>
                  <span className="text-[11px] text-parchment-500">{tc.sub}</span>
                  <span className={`text-[10px] font-bold flex items-center gap-1 ${waiting ? 'text-mint-400' : 'text-parchment-600'}`}>
                    {waiting > 0 && <span className="w-1.5 h-1.5 rounded-full bg-mint-400 animate-pulse" />}{waiting} waiting
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Join Room Code Section */}
      <div className="card p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-xl">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-wood-950 border border-brass-500/30 flex items-center justify-center shrink-0 shadow-inner">
            <KeyRound className="w-5 h-5 text-brass-400" />
          </div>
          <div>
            <h3 className="font-serif text-base font-bold text-parchment-100">Join by Room Code</h3>
            <p className="text-xs text-parchment-400">
              Enter an opponent's 6-character room code to join their game directly.
            </p>
          </div>
        </div>

        <form onSubmit={handleJoinByCode} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          {joinCodeError && (
            <div className="text-xs text-salon-crimson flex items-center gap-1.5 bg-red-950/40 px-3 py-2 rounded-xl border border-red-900/40">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{joinCodeError}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="E.G. K9W42B"
              className="flex-1 min-w-0 md:w-48 h-11 px-4 rounded-xl bg-wood-950 border border-wood-700 focus:border-brass-500 focus:ring-1 focus:ring-brass-500/50 text-sm font-mono tracking-widest text-parchment-100 placeholder:text-parchment-600 outline-none uppercase transition-colors"
            />
            <button
              type="submit"
              disabled={joiningCode || !joinCode.trim()}
              className="h-11 px-5 rounded-xl bg-brass-600 hover:bg-brass-500 text-wood-950 text-xs font-bold tracking-wide uppercase disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 active:scale-98 shadow"
            >
              <span>{joiningCode ? 'Joining...' : 'Join'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>

      {/* Custom Challenge Modal */}
      {challengeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-wood-900 border border-wood-700 p-5 sm:p-6 shadow-2xl text-parchment-100 flex flex-col gap-5">
            <div className="flex items-center justify-between pb-3 border-b border-wood-800">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-brass-400" />
                <h3 className="font-serif text-lg font-bold text-parchment-100">Create Private Match</h3>
              </div>
              <button
                onClick={() => setChallengeModalOpen(false)}
                className="p-1 text-parchment-400 hover:text-parchment-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {/* Time Control Options */}
              <div>
                <label className="block text-xs font-medium text-parchment-300 uppercase tracking-wider mb-2">
                  Time Control
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {['1+0', '2+1', '3+0', '3+2', '5+0', '5+3', '10+0', '15+10', '30+0', '60+0'].map((tc) => (
                    <button
                      key={tc}
                      type="button"
                      onClick={() => setChallengeTimeControl(tc)}
                      className={`py-2 text-xs font-mono font-semibold rounded-lg border transition-all cursor-pointer ${
                        challengeTimeControl === tc
                          ? 'bg-brass-600 text-wood-950 border-brass-500 font-bold shadow-sm'
                          : 'bg-wood-950 text-parchment-300 border-wood-800 hover:border-wood-700'
                      }`}
                    >
                      {tc}
                    </button>
                  ))}
                </div>
              </div>

              {/* Side Selection */}
              <div>
                <label className="block text-xs font-medium text-parchment-300 uppercase tracking-wider mb-2">
                  Play As
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'random', label: 'Random', icon: Dices },
                    { id: 'white', label: 'White', color: 'bg-parchment-100' },
                    { id: 'black', label: 'Black', color: 'bg-wood-950 border border-wood-700' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setChallengeSide(s.id as 'white' | 'black' | 'random')}
                      className={`py-2.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        challengeSide === s.id
                          ? 'bg-brass-600 text-wood-950 border-brass-500 font-bold shadow-sm'
                          : 'bg-wood-950 text-parchment-300 border-wood-800 hover:border-wood-700'
                      }`}
                    >
                      {s.color && <span className={`w-3 h-3 rounded-full ${s.color}`} />}
                      {s.icon && <s.icon className="w-3.5 h-3.5" />}
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Rated vs Casual Toggle */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-wood-950 border border-wood-800">
                <div>
                  <div className="text-xs font-semibold text-parchment-200">Rated Game</div>
                  <div className="text-[11px] text-parchment-500">
                    Results update player ratings when both opponents have accounts.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChallengeRated(!challengeRated)}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                    challengeRated ? 'bg-brass-600' : 'bg-wood-800'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-parchment-100 shadow transition-transform absolute top-1 ${
                      challengeRated ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleCreateChallenge}
                  disabled={creatingChallenge}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-brass-600 to-brass-500 hover:from-brass-500 hover:to-brass-400 text-wood-950 font-bold text-xs uppercase tracking-wider transition-all shadow-lg shadow-brass-700/20 cursor-pointer disabled:opacity-50"
                >
                  {creatingChallenge ? 'Generating Room...' : 'Create Match & Get Code'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AuthModal
        isOpen={authRequiredModalOpen}
        onClose={() => setAuthRequiredModalOpen(false)}
        defaultMode="register"
      />
    </div>
  );
}
