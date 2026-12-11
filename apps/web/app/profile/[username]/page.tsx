'use client';

import { authHeaders } from '../../../lib/authHeaders';
import React, { useState, useEffect, useLayoutEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '../../../lib/useAuth';
import {
  Gem,
  Calendar,
  Eye,
  Clock,
  Flame,
  Edit3,
  Check,
  X,
  Swords,
  Trophy,
  ShieldAlert,
  User,
  Radio,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { MiniBoard } from '../../../components/board/MiniBoard';
import { BulletIcon, BlitzIcon, RapidIcon, ClassicalIcon } from '../../../components/icons/ChessModeIcons';
import { OwnerBadge, isOwner } from '../../../components/ui/OwnerBadge';
import { Chess } from 'chess.js';
import { useProgress } from '../../../lib/progress';
import { ProfileSkeleton } from '../../../components/ui/Skeleton';
import { BadgeCarousel } from '../../../components/achievements/Badges';
import { hasSufficientMaterialToMate } from '@schoolchess/chess-core';

interface UserProfileData {
  id: string;
  username: string;
  bio: string;
  avatarUrl: string;
  bannerUrl?: string;
  views: number;
  createdAt: string;
  lastSeenAt: string;
}

interface ReviewStats {
  games: number;
  avgAccuracy: number;
  counts: Record<string, number>;
}

const QUALITY_ROWS: { key: string; label: string; color: string }[] = [
  { key: 'brilliant', label: 'Brilliant', color: '#26c2a3' },
  { key: 'great', label: 'Great', color: '#5c8bb0' },
  { key: 'best', label: 'Best', color: '#8fb339' },
  { key: 'excellent', label: 'Excellent', color: '#a3c957' },
  { key: 'good', label: 'Good', color: '#97af8b' },
  { key: 'inaccuracy', label: 'Inaccuracy', color: '#f0c15c' },
  { key: 'mistake', label: 'Mistake', color: '#e58f2a' },
  { key: 'miss', label: 'Miss', color: '#ee6b55' },
  { key: 'blunder', label: 'Blunder', color: '#ca3431' },
];

function MoveQualityCard({ stats }: { stats: ReviewStats | null }) {
  const total = stats ? QUALITY_ROWS.reduce((t, r) => t + (stats.counts[r.key] || 0), 0) : 0;
  return (
    <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-300 flex items-center gap-2">
            <img src="/review-icons/best.png" alt="" className="w-4 h-4" />
            <span>Move Quality</span>
          </h3>
          <p className="text-[11px] text-parchment-500 mt-1">
            {stats ? `From ${stats.games} reviewed game${stats.games === 1 ? '' : 's'} • ${total} moves` : 'Totals from games you run through Game Review'}
          </p>
        </div>
        {stats && (
          <div className="text-right">
            <span className="text-3xl font-mono font-bold text-brass-300 leading-none">{stats.avgAccuracy.toFixed(1)}</span>
            <span className="block text-[10px] uppercase tracking-wider text-parchment-500 font-serif mt-1">Avg accuracy</span>
          </div>
        )}
      </div>

      {!stats || total === 0 ? (
        <div className="rounded-xl bg-wood-950/70 border border-dashed border-wood-700 p-6 text-center text-sm text-parchment-400">
          No reviewed games yet. Finish a game and press <span className="text-brass-300 font-semibold">Game Review</span> — your brilliant moves, mistakes and blunders will add up here.
        </div>
      ) : (
        <>
          <div className="w-full h-3 rounded-full bg-wood-950 overflow-hidden flex shadow-inner">
            {QUALITY_ROWS.map((r) => {
              const n = stats.counts[r.key] || 0;
              return n > 0 ? <div key={r.key} style={{ width: `${(n / total) * 100}%`, background: r.color }} title={`${r.label}: ${n}`} /> : null;
            })}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {QUALITY_ROWS.map((r) => {
              const n = stats.counts[r.key] || 0;
              return (
                <div key={r.key} className="rounded-xl bg-wood-950/80 border border-wood-800 px-2.5 py-2 flex flex-col gap-0.5 items-start" style={{ borderTopColor: n > 0 ? r.color : undefined, borderTopWidth: 2 }}>
                  <div className="flex items-center gap-1.5">
                    <img src={`/review-icons/${r.key}.png`} alt="" className="w-4 h-4" />
                    <span className="text-[10px] font-serif uppercase tracking-wider text-parchment-400">{r.label}</span>
                  </div>
                  <span className="text-xl font-mono font-bold" style={{ color: n > 0 ? r.color : '#6b5d4a' }}>{n}</span>
                  <span className="text-[10px] font-mono text-parchment-500">{Math.round((n / total) * 100)}%</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

interface CompletedGame {
  id: string;
  timeControl: string;
  category: string;
  whiteUserId: string;
  whiteUsername: string;
  whiteRating: number;
  whiteAvatarUrl?: string;
  blackUserId: string;
  blackUsername: string;
  blackRating: number;
  blackAvatarUrl?: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  termination: string;
  movesCount: number;
  accuracyWhite?: number;
  accuracyBlack?: number;
  finalFen?: string;
  hasMoves?: boolean;
  playedAt: string;
}

function getPerspectiveTerminationLabel(g: CompletedGame, profileId: string): string {
  const isWhite = g.whiteUserId === profileId;
  const isDraw = g.result === '1/2-1/2';

  if (isDraw && (g.termination === 'timeout' || g.termination === 'insufficient_material')) {
    if (g.finalFen) {
      try {
        const chess = new Chess(g.finalFen);
        const whiteHas = hasSufficientMaterialToMate(chess, 'w');
        const blackHas = hasSufficientMaterialToMate(chess, 'b');

        if (!whiteHas && blackHas) {
          // White lacks material, Black flagged
          return isWhite ? 'Insufficient Material' : 'Timeout';
        }
        if (!blackHas && whiteHas) {
          // Black lacks material, White flagged
          return !isWhite ? 'Insufficient Material' : 'Timeout';
        }
      } catch {}
    }
    return isWhite ? 'Insufficient Material' : 'Timeout';
  }

  if (isDraw && g.termination === 'abandoned') {
    if (g.finalFen) {
      try {
        const chess = new Chess(g.finalFen);
        const whiteHas = hasSufficientMaterialToMate(chess, 'w');
        const blackHas = hasSufficientMaterialToMate(chess, 'b');
        if (!whiteHas && blackHas) return isWhite ? 'Insufficient Material' : 'Abandoned';
        if (!blackHas && whiteHas) return !isWhite ? 'Insufficient Material' : 'Abandoned';
      } catch {}
    }
  }

  switch (g.termination) {
    case 'checkmate':
      return 'Checkmate';
    case 'resignation':
      return 'Resignation';
    case 'timeout':
      return 'Timeout';
    case 'draw_agreed':
    case 'draw_agreement':
      return 'Draw by agreement';
    case 'stalemate':
      return 'Stalemate';
    case 'repetition':
      return 'Repetition';
    case 'insufficient_material':
      return 'Insufficient Material';
    case 'abandoned':
      return 'Abandoned';
    default:
      return g.termination || 'Completed';
  }
}

function getSpeedBadge(timeControl: string, category?: string) {
  const cat = (category || '').toLowerCase();
  const tc = timeControl || '';

  const isBullet = cat === 'bullet' || tc === '1+0' || tc === '1+1' || tc === '2+1';
  const isBlitz = cat === 'blitz' || tc === '3+0' || tc === '3+2' || tc === '5+0' || tc === '5+3';
  const isRapid = cat === 'rapid' || tc === '10+0' || tc === '15+10' || tc === '30+0';

  let timeLabel = tc;
  if (tc === '1+0') timeLabel = '1 min';
  else if (tc === '1+1') timeLabel = '1 | 1';
  else if (tc === '2+1') timeLabel = '2 | 1';
  else if (tc === '3+0') timeLabel = '3 min';
  else if (tc === '3+2') timeLabel = '3 | 2';
  else if (tc === '5+0') timeLabel = '5 min';
  else if (tc === '5+3') timeLabel = '5 | 3';
  else if (tc === '10+0') timeLabel = '10 min';
  else if (tc === '15+10') timeLabel = '15 | 10';
  else if (tc === '30+0') timeLabel = '30 min';
  else if (tc === '30+20') timeLabel = '30 | 20';
  else if (tc === '60+0') timeLabel = '60 min';

  if (isBullet) {
    return {
      name: 'Bullet',
      timeLabel,
      Icon: BulletIcon,
      color: '#f97316',
    };
  }
  if (isBlitz) {
    return {
      name: 'Blitz',
      timeLabel,
      Icon: BlitzIcon,
      color: '#facc15',
    };
  }
  if (isRapid) {
    return {
      name: 'Rapid',
      timeLabel,
      Icon: RapidIcon,
      color: '#22c55e',
    };
  }
  return {
    name: 'Classical',
    timeLabel,
    Icon: ClassicalIcon,
    color: '#eab308',
  };
}

import { getApiBaseUrl } from '../../../lib/config';
import { fetchProfile, forgetProfile, PROFILE_CHANGED } from '../../../lib/profileCache';

// profiles already seen this visit: shown at once, then refreshed quietly
const seenProfiles = new Map<string, any>();

const API_BASE = getApiBaseUrl();

function formatRelativeTime(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Online now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Recently';
  }
}

export default function UserProfilePage() {
  const progress = useProgress();
  const params = useParams();
  const rawUsername = params.username as string;
  const username = decodeURIComponent(rawUsername).replace(/^@/, '');

  const { user: currentUser, updateUser, refreshUser } = useAuth();

  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [ratings, setRatings] = useState<{ rapid: number; blitz: number; bullet: number }>({
    rapid: 200,
    blitz: 200,
    bullet: 200,
  });
  const [games, setGames] = useState<CompletedGame[]>([]);
  const [reviewStats, setReviewStats] = useState<ReviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [bump, setBump] = useState(0);
  // this player edited their profile: load the new one at once
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<{ username: string }>).detail?.username?.toLowerCase() === username.toLowerCase()) {
        seenProfiles.delete(username);
        setBump((b) => b + 1);
      }
    };
    window.addEventListener(PROFILE_CHANGED, on);
    return () => window.removeEventListener(PROFILE_CHANGED, on);
  }, [username]);

  const [activeTab, setActiveTab] = useState<'overview' | 'games' | 'stats'>('overview');
  const [gamesPage, setGamesPage] = useState(1);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editBio, setEditBio] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const isOwnProfile =
    currentUser && currentUser.username.toLowerCase() === username.toLowerCase();

  const show = (data: any) => {
    setProfile(data.user);
    setRatings(data.ratings || { rapid: 200, blitz: 200, bullet: 200 });
    setGames(data.games || []);
    setReviewStats(data.reviewStats || null);
    setEditBio(data.user.bio || '');
    setEditAvatarUrl(data.user.avatarUrl || '');
    setEditBannerUrl(data.user.bannerUrl || '');
    setNotFound(false);
    setLoading(false);
  };

  useLayoutEffect(() => {
    const known = seenProfiles.get(username);
    if (known) show(known); else setLoading(true);
  }, [username]);

  useEffect(() => {
    let isMounted = true;

    fetchProfile(username)
      .then((data) => {
        if (!data) throw new Error('Not found');
        if (!isMounted) return;
        seenProfiles.set(username, data);
        show(data);

        // Record profile view only if visitor is not viewing own profile and hasn't viewed in this session
        const isOwn = currentUser && currentUser.username.toLowerCase() === username.toLowerCase();
        const sessionKey = `viewed_profile_${username}`;
        if (!isOwn && typeof window !== 'undefined' && !sessionStorage.getItem(sessionKey)) {
          sessionStorage.setItem(sessionKey, '1');
          fetch(`${API_BASE}/api/v1/users/${username}/view`, {
            method: 'POST',
            credentials: 'include',
          }).catch(() => {});
        }
      })
      .catch(() => {
        if (isMounted && !seenProfiles.has(username)) {
          setNotFound(true);
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [username, bump]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEdit(true);

    try {
      const res = await fetch(`${API_BASE}/api/v1/users/${username}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          bio: editBio,
          avatarUrl: editAvatarUrl,
          bannerUrl: editBannerUrl,
        }),
      });

      if (res.ok) {
        forgetProfile(username);
        seenProfiles.delete(username);
        setProfile((prev) => (prev ? { ...prev, bio: editBio, avatarUrl: editAvatarUrl, bannerUrl: editBannerUrl } : null));
        if (isOwnProfile) {
          updateUser({ bio: editBio, avatarUrl: editAvatarUrl });
          await refreshUser();
        }
        setEditModalOpen(false);
      }
    } catch {
      // Ignore
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) return <ProfileSkeleton />;

  if (notFound || !profile) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center flex flex-col items-center gap-3">
        <ShieldAlert className="w-10 h-10 text-brass-500/50" />
        <h1 className="font-serif font-bold text-lg text-parchment-100">Player Not Found</h1>
        <p className="text-xs text-parchment-400">No user exists with username @{username}.</p>
      </div>
    );
  }

  const isOnline = formatRelativeTime(profile.lastSeenAt) === 'Online now';

  // Wins between the signed-in viewer and this player (draws are not counted); hidden until they have met.
  const h2h = (() => {
    if (!currentUser || isOwnProfile) return null;
    let me = 0, them = 0;
    for (const g of games) {
      const mine = g.whiteUserId === currentUser.id ? 'w' : g.blackUserId === currentUser.id ? 'b' : null;
      const theirs = g.whiteUserId === profile.id ? 'w' : g.blackUserId === profile.id ? 'b' : null;
      if (!mine || !theirs || mine === theirs) continue;
      if (g.result === '1-0') (mine === 'w' ? me++ : them++);
      else if (g.result === '0-1') (mine === 'b' ? me++ : them++);
    }
    if (me + them === 0) return null;
    const meFirst = me >= them;
    return { meFirst, first: meFirst ? me : them, second: meFirst ? them : me };
  })();

  return (
    <div className="page !max-w-4xl">
      {/* Header Profile Card */}
      <div className="card w-full p-4 sm:p-6 !pt-24 sm:!pt-28 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-36 sm:h-44 bg-mint-600/30 border-b border-brass-500/40">
          <img src="/art/hero.webp" alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover object-[60%_30%]" />
          {profile.bannerUrl && <img key={profile.bannerUrl} src={profile.bannerUrl} alt="" className="relative w-full h-full object-cover" onError={e => { e.currentTarget.style.display = 'none'; }} />}
        </div>
        {/* Avatar */}
        <div className="relative group">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-wood-950 border-2 border-brass-500/40 shadow-inner flex items-center justify-center">
            {profile.avatarUrl ? (
              <img src={profile.avatarUrl} alt={profile.username} className="w-full h-full object-cover" />
            ) : (
              <span className="font-serif font-black text-3xl text-brass-400">
                {profile.username.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          {isOnline && (
            <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-wood-900 shadow" />
          )}
        </div>

        {/* Profile Details */}
        <div className="relative flex-1 min-w-0 flex flex-col gap-2 text-center sm:text-left sm:pt-[5.5rem]">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:min-h-[34px]">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold font-serif text-parchment-100 tracking-wide">
                {profile.username}
              </h1>
              {isOwner(profile.username) && <OwnerBadge size="md" />}
            </div>

            {h2h && (
              <div title={`Your games against ${profile.username}`} className="h-[34px] px-3 rounded-xl border border-wood-700 bg-wood-950 shadow-sm flex items-center gap-2 text-xs font-semibold text-parchment-400">
                <span>{h2h.meFirst ? 'You' : profile.username}</span>
                <span className={`font-mono font-extrabold text-sm leading-none px-1.5 py-1 rounded-md min-w-[24px] text-center ${h2h.first > h2h.second ? 'bg-mint-500 text-white' : 'text-parchment-300'}`}>{h2h.first}</span>
                <span className="text-parchment-500">–</span>
                <span className={`font-mono font-extrabold text-sm leading-none px-1.5 py-1 rounded-md min-w-[24px] text-center ${h2h.second > h2h.first ? 'bg-mint-500 text-white' : 'text-parchment-300'}`}>{h2h.second}</span>
                <span>{h2h.meFirst ? profile.username : 'You'}</span>
              </div>
            )}
            {isOwnProfile && (
              <button
                onClick={() => setEditModalOpen(true)}
                className="px-4 py-2 rounded-xl border border-wood-700 bg-wood-950 hover:bg-wood-850 text-xs font-semibold text-parchment-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Edit3 className="w-3.5 h-3.5 text-brass-400" />
                <span>Edit Profile</span>
              </button>
            )}
          </div>

          {/* Bio */}
          <p className="text-xs text-parchment-300 italic max-w-xl">
            {profile.bio || 'No bio'}
          </p>

          {/* Metadata Row */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 mt-2 text-[11px] text-parchment-400 font-medium">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-brass-500" />
              Joined {formatDate(profile.createdAt)}
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 text-brass-500" />
              {profile.views} Views
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Radio className={`w-3.5 h-3.5 ${isOnline ? 'text-emerald-400' : 'text-parchment-500'}`} />
              {formatRelativeTime(profile.lastSeenAt)}
            </span>
            {isOwnProfile && (
              <span className="flex items-center gap-1 text-brass-300 font-bold" title={`Best: ${progress.best} days`}>
                <Flame className="w-3.5 h-3.5" />{progress.streak} day sign-in streak
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-wood-900 border border-wood-800">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'games', label: `Games (${games.length})` },
          { id: 'stats', label: 'Stats' },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`min-h-[40px] rounded-xl text-sm font-bold transition cursor-pointer ${
                isActive ? 'bg-wood-700 text-parchment-50' : 'text-parchment-500 hover:text-parchment-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="w-full flex flex-col gap-6">
          {/* Rating Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {([['Bullet', BulletIcon, ratings.bullet], ['Blitz', BlitzIcon, ratings.blitz], ['Rapid', RapidIcon, ratings.rapid]] as const).map(([label, Icon, value]) => (
              <div key={label} className="card p-3 sm:p-5 flex flex-col items-center gap-1">
                <Icon className="w-6 h-6" />
                <span className="text-2xl sm:text-3xl font-mono font-extrabold">{value}</span>
                <span className="text-xs text-parchment-500">{label}</span>
              </div>
            ))}
          </div>

          <BadgeCarousel key={profile.username} username={isOwnProfile ? undefined : profile.username} />

          {/* Game History */}
          <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-300 flex items-center gap-2">
                <Swords className="w-4 h-4 text-brass-400" />
                <span>Game History</span>
              </h2>
              {games.length > 5 && (
                <button
                  onClick={() => {
                    setActiveTab('games');
                    setGamesPage(1);
                  }}
                  className="text-xs font-serif font-semibold text-brass-400 hover:text-brass-300 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <span>View All ({games.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {games.length === 0 ? (
              <div className="py-12 text-center text-xs text-parchment-500">
                No recorded player vs player games yet.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-wood-800">
                {games.slice(0, 5).map((g) => {
                  const isWhite = g.whiteUserId === profile.id;
                  const won = (isWhite && g.result === '1-0') || (!isWhite && g.result === '0-1');
                  const draw = g.result === '1/2-1/2';
                  const speed = getSpeedBadge(g.timeControl, g.category);
                  const isWhiteProfile = g.whiteUsername.toLowerCase() === profile.username.toLowerCase();
                  const isBlackProfile = g.blackUsername.toLowerCase() === profile.username.toLowerCase();

                  return (
                    <div key={g.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="flex items-center gap-3.5">
                        {/* Speed Icon & Time */}
                        <div className="flex flex-col items-center justify-center gap-0.5 w-12 shrink-0 text-center">
                          <speed.Icon className="w-5 h-5 drop-shadow-sm" />
                          <span className="text-[10px] font-bold text-parchment-200">{speed.timeLabel}</span>
                        </div>

                        {/* Players */}
                        <div className="flex flex-col gap-1.5">
                          {/* White */}
                          <div className="flex items-center gap-2">
                            {isWhiteProfile ? (
                              <div className="w-6 h-6 rounded-md overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center shrink-0">
                                {g.whiteAvatarUrl ? (
                                  <img src={g.whiteAvatarUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <span className="font-serif font-bold text-[10px] text-brass-400">
                                    {g.whiteUsername.charAt(0).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <Link href={`/profile/${g.whiteUsername}`} className="shrink-0 group/av" title={`View @${g.whiteUsername}'s profile`}>
                                <div className="w-6 h-6 rounded-md overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center group-hover/av:border-brass-400 transition-colors">
                                  {g.whiteAvatarUrl ? (
                                    <img src={g.whiteAvatarUrl} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="font-serif font-bold text-[10px] text-brass-400">
                                      {g.whiteUsername.charAt(0).toUpperCase()}
                                    </span>
                                  )}
                                </div>
                              </Link>
                            )}
                            <span className="w-2.5 h-2.5 rounded-sm bg-parchment-100 border border-wood-700 shrink-0" />
                            {isWhiteProfile ? (
                              <span className="font-bold text-parchment-100">
                                {g.whiteUsername}
                              </span>
                            ) : (
                              <Link
                                href={`/profile/${g.whiteUsername}`}
                                className="font-semibold text-parchment-300 hover:underline hover:text-brass-300 transition-colors"
                              >
                                {g.whiteUsername}
                              </Link>
                            )}
                            <span className="text-parchment-500 font-mono text-[11px]">({g.whiteRating})</span>
                          </div>

                          {/* Black */}
                          <div className="flex items-center gap-2">
                            {isBlackProfile ? (
                              <div className="w-6 h-6 rounded-md overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center shrink-0">
                                {g.blackAvatarUrl ? (
                                  <img src={g.blackAvatarUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <span className="font-serif font-bold text-[10px] text-brass-400">
                                    {g.blackUsername.charAt(0).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <Link href={`/profile/${g.blackUsername}`} className="shrink-0 group/av" title={`View @${g.blackUsername}'s profile`}>
                                <div className="w-6 h-6 rounded-md overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center group-hover/av:border-brass-400 transition-colors">
                                  {g.blackAvatarUrl ? (
                                    <img src={g.blackAvatarUrl} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="font-serif font-bold text-[10px] text-brass-400">
                                      {g.blackUsername.charAt(0).toUpperCase()}
                                    </span>
                                  )}
                                </div>
                              </Link>
                            )}
                            <span className="w-2.5 h-2.5 rounded-sm bg-wood-950 border border-brass-500/40 shrink-0" />
                            {isBlackProfile ? (
                              <span className="font-bold text-parchment-100">
                                {g.blackUsername}
                              </span>
                            ) : (
                              <Link
                                href={`/profile/${g.blackUsername}`}
                                className="font-semibold text-parchment-300 hover:underline hover:text-brass-300 transition-colors"
                              >
                                {g.blackUsername}
                              </Link>
                            )}
                            <span className="text-parchment-500 font-mono text-[11px]">({g.blackRating})</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono ${
                              won
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : draw
                                ? 'bg-wood-800 text-parchment-300'
                                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }`}
                          >
                            {g.result}
                          </span>
                          <span className="text-[10px] text-parchment-500 block mt-0.5">
                            {g.movesCount} moves • {formatDate(g.playedAt)}
                          </span>
                          {g.hasMoves && (
                            <Link href={`/review/${g.id}`} className="inline-block mt-1 text-[10px] font-bold uppercase tracking-wider text-brass-300 hover:text-brass-200 underline">
                              Game Review
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {games.length > 5 && (
              <button
                onClick={() => {
                  setActiveTab('games');
                  setGamesPage(1);
                }}
                className="w-full py-2.5 rounded-xl bg-wood-950 hover:bg-wood-850 border border-wood-800 text-xs font-semibold text-brass-400 hover:text-brass-300 transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                <span>View All Games ({games.length})</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'games' && (() => {
        const totalPages = Math.ceil(games.length / 10) || 1;
        const currentGames = games.slice((gamesPage - 1) * 10, gamesPage * 10);

        return (
          <div className="bg-wood-900 border border-wood-800 rounded-2xl p-5 shadow-xl flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-300 flex items-center gap-2">
                <Swords className="w-4 h-4 text-brass-400" />
                <span>All Games ({games.length})</span>
              </h2>
              <span className="text-xs font-mono text-parchment-400">
                Page {gamesPage} of {totalPages}
              </span>
            </div>

            {games.length === 0 ? (
              <div className="py-16 text-center text-xs text-parchment-500">
                No rated player games recorded for @{profile.username}.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-wood-800/80">
                {currentGames.map((g) => {
                  const isWhite = g.whiteUserId === profile.id;
                  const won = (isWhite && g.result === '1-0') || (!isWhite && g.result === '0-1');
                  const draw = g.result === '1/2-1/2';
                  const userWon = won;
                  const userLost = !won && !draw;

                  const outcomeText = userWon ? 'Won' : userLost ? 'Lost' : 'Draw';
                  const terminationLabel = getPerspectiveTerminationLabel(g, profile.id);

                  const speed = getSpeedBadge(g.timeControl, g.category);
                  const isWhiteProfile = g.whiteUsername.toLowerCase() === profile.username.toLowerCase();
                  const isBlackProfile = g.blackUsername.toLowerCase() === profile.username.toLowerCase();

                  return (
                    <div
                      key={g.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-wood-850/50 -mx-2 sm:-mx-3 px-2 sm:px-3 rounded-xl transition-colors"
                    >
                      {/* Left: Responsive MiniBoard (smaller on mobile, 156px on PC) + Speed Badge + Player details */}
                      <div className="flex items-center gap-2.5 sm:gap-5 min-w-0">
                        {/* Final Position Mini Board Preview: 80px on mobile, 156px on PC */}
                        <div className="shrink-0 rounded-lg overflow-hidden border border-wood-700/60 shadow-md">
                          <MiniBoard
                            fen={g.finalFen}
                            className="w-20 h-20 sm:w-[156px] sm:h-[156px]"
                          />
                        </div>

                        {/* Game Type Logo & Time (compact on mobile, prominent on PC) */}
                        <div className="flex flex-col items-center justify-center gap-0.5 sm:gap-1 w-11 sm:w-16 shrink-0 text-center">
                          <speed.Icon className="w-5 h-5 sm:w-8 sm:h-8 drop-shadow" />
                          <span className="text-[10px] sm:text-xs font-bold text-parchment-200">
                            {speed.timeLabel}
                          </span>
                          <span className="text-[8px] sm:text-[10px] uppercase tracking-wider text-parchment-400 font-bold">
                            {speed.name}
                          </span>
                        </div>

                        {/* Player Names & Ratings with Profile Avatars & Selective Hyperlinks */}
                        <div className="flex flex-col gap-1.5 sm:gap-2.5 min-w-0">
                          {/* White Player */}
                          <div className="flex items-center gap-2 sm:gap-2.5 text-xs sm:text-sm">
                            {isWhiteProfile ? (
                              <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-md sm:rounded-lg overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center shadow-inner shrink-0">
                                {g.whiteAvatarUrl ? (
                                  <img src={g.whiteAvatarUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <span className="font-serif font-bold text-[10px] sm:text-xs text-brass-400">
                                    {g.whiteUsername.charAt(0).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <Link
                                href={`/profile/${g.whiteUsername}`}
                                className="shrink-0 group/av"
                                title={`View @${g.whiteUsername}'s profile`}
                              >
                                <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-md sm:rounded-lg overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center shadow-inner group-hover/av:border-brass-400 transition-colors">
                                  {g.whiteAvatarUrl ? (
                                    <img src={g.whiteAvatarUrl} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="font-serif font-bold text-[10px] sm:text-xs text-brass-400">
                                      {g.whiteUsername.charAt(0).toUpperCase()}
                                    </span>
                                  )}
                                </div>
                              </Link>
                            )}

                            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm bg-parchment-100 border border-wood-700 shrink-0" />
                            {isWhiteProfile ? (
                              <span className="font-bold text-parchment-100 truncate max-w-[85px] xs:max-w-[130px] sm:max-w-[200px]">
                                {g.whiteUsername}
                              </span>
                            ) : (
                              <Link
                                href={`/profile/${g.whiteUsername}`}
                                className="font-semibold text-parchment-300 hover:underline hover:text-brass-300 transition-colors truncate max-w-[85px] xs:max-w-[130px] sm:max-w-[200px]"
                              >
                                {g.whiteUsername}
                              </Link>
                            )}
                            <span className="text-[11px] sm:text-xs font-mono text-parchment-400 font-medium">
                              ({g.whiteRating})
                            </span>
                          </div>

                          {/* Black Player */}
                          <div className="flex items-center gap-2 sm:gap-2.5 text-xs sm:text-sm">
                            {isBlackProfile ? (
                              <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-md sm:rounded-lg overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center shadow-inner shrink-0">
                                {g.blackAvatarUrl ? (
                                  <img src={g.blackAvatarUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <span className="font-serif font-bold text-[10px] sm:text-xs text-brass-400">
                                    {g.blackUsername.charAt(0).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <Link
                                href={`/profile/${g.blackUsername}`}
                                className="shrink-0 group/av"
                                title={`View @${g.blackUsername}'s profile`}
                              >
                                <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-md sm:rounded-lg overflow-hidden bg-wood-950 border border-wood-700 flex items-center justify-center shadow-inner group-hover/av:border-brass-400 transition-colors">
                                  {g.blackAvatarUrl ? (
                                    <img src={g.blackAvatarUrl} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="font-serif font-bold text-[10px] sm:text-xs text-brass-400">
                                      {g.blackUsername.charAt(0).toUpperCase()}
                                    </span>
                                  )}
                                </div>
                              </Link>
                            )}

                            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm bg-wood-950 border border-brass-500/40 shrink-0" />
                            {isBlackProfile ? (
                              <span className="font-bold text-parchment-100 truncate max-w-[85px] xs:max-w-[130px] sm:max-w-[200px]">
                                {g.blackUsername}
                              </span>
                            ) : (
                              <Link
                                href={`/profile/${g.blackUsername}`}
                                className="font-semibold text-parchment-300 hover:underline hover:text-brass-300 transition-colors truncate max-w-[85px] xs:max-w-[130px] sm:max-w-[200px]"
                              >
                                {g.blackUsername}
                              </Link>
                            )}
                            <span className="text-[11px] sm:text-xs font-mono text-parchment-400 font-medium">
                              ({g.blackRating})
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Result Pill, Termination & Date */}
                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1.5 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-wood-800">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-lg text-xs font-bold font-mono tracking-wide ${
                              userWon
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : draw
                                ? 'bg-wood-800 text-parchment-300 border border-wood-700'
                                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }`}
                          >
                            {outcomeText} ({g.result})
                          </span>
                        </div>

                        <div className="text-xs text-parchment-400 flex sm:flex-col items-center sm:items-end gap-1.5 sm:gap-0.5">
                          <span className="text-parchment-300 font-semibold">{terminationLabel}</span>
                          <span className="text-parchment-500 text-[11px]">
                            {g.movesCount} moves • {formatDate(g.playedAt)}
                          </span>
                          {g.hasMoves && (
                            <Link href={`/review/${g.id}`} className="inline-block mt-1 text-[10px] font-bold uppercase tracking-wider text-brass-300 hover:text-brass-200 underline">
                              Game Review
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-wood-800">
                <button
                  onClick={() => setGamesPage((p) => Math.max(1, p - 1))}
                  disabled={gamesPage === 1}
                  className="px-3 py-1.5 rounded-lg bg-wood-950 hover:bg-wood-850 border border-wood-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs text-parchment-300 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }).map((_, idx) => {
                    const pageNum = idx + 1;
                    const isCurrent = pageNum === gamesPage;
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setGamesPage(pageNum)}
                        className={`w-7 h-7 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                          isCurrent
                            ? 'bg-brass-500 text-wood-950 shadow'
                            : 'bg-wood-950 text-parchment-400 hover:bg-wood-850 hover:text-parchment-200 border border-wood-800'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => setGamesPage((p) => Math.min(totalPages, p + 1))}
                  disabled={gamesPage === totalPages}
                  className="px-3 py-1.5 rounded-lg bg-wood-950 hover:bg-wood-850 border border-wood-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs text-parchment-300 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {activeTab === 'stats' && (() => {
        const totalGames = games.length;
        const wins = games.filter((g) => (g.whiteUserId === profile.id && g.result === '1-0') || (g.blackUserId === profile.id && g.result === '0-1')).length;
        const losses = games.filter((g) => (g.whiteUserId === profile.id && g.result === '0-1') || (g.blackUserId === profile.id && g.result === '1-0')).length;
        const draws = games.filter((g) => g.result === '1/2-1/2').length;
        const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;
        const drawRate = totalGames > 0 ? Math.round((draws / totalGames) * 100) : 0;
        const lossRate = totalGames > 0 ? 100 - winRate - drawRate : 0;

        const whiteGames = games.filter((g) => g.whiteUserId === profile.id);
        const blackGames = games.filter((g) => g.blackUserId === profile.id);
        const whiteWins = whiteGames.filter((g) => g.result === '1-0').length;
        const blackWins = blackGames.filter((g) => g.result === '0-1').length;
        const whiteWinPct = whiteGames.length > 0 ? Math.round((whiteWins / whiteGames.length) * 100) : 0;
        const blackWinPct = blackGames.length > 0 ? Math.round((blackWins / blackGames.length) * 100) : 0;

        const peakRating = Math.max(ratings.rapid, ratings.blitz, ratings.bullet, 200);

        return (
          <div className="flex flex-col gap-6">
            {/* Top Key Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 border-t-2 border-t-brass-500/50 rounded-2xl p-4 shadow-xl flex flex-col gap-1 hover:border-brass-500/40 transition-colors">
                <span className="text-[10px] font-serif uppercase tracking-wider text-parchment-400 font-bold">Total Matches</span>
                <span className="text-2xl font-mono font-bold text-parchment-100">{totalGames}</span>
                <span className="text-[10px] text-parchment-500 font-mono">Player vs Player</span>
              </div>

              <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 border-t-2 border-t-brass-500/50 rounded-2xl p-4 shadow-xl flex flex-col gap-1 hover:border-brass-500/40 transition-colors">
                <span className="text-[10px] font-serif uppercase tracking-wider text-parchment-400 font-bold">Win Rate</span>
                <span className="text-2xl font-mono font-bold text-emerald-400">{winRate}%</span>
                <span className="text-[10px] text-parchment-500 font-mono">{wins}W • {draws}D • {losses}L</span>
              </div>

              <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 border-t-2 border-t-brass-500/50 rounded-2xl p-4 shadow-xl flex flex-col gap-1 hover:border-brass-500/40 transition-colors">
                <span className="text-[10px] font-serif uppercase tracking-wider text-parchment-400 font-bold">Peak Rating</span>
                <span className="text-2xl font-mono font-bold text-brass-400">{peakRating}</span>
                <span className="text-[10px] text-parchment-500 font-mono">All Time High</span>
              </div>

              <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 border-t-2 border-t-brass-500/50 rounded-2xl p-4 shadow-xl flex flex-col gap-1 hover:border-brass-500/40 transition-colors">
                <span className="text-[10px] font-serif uppercase tracking-wider text-parchment-400 font-bold">Best Discipline</span>
                <span className="text-2xl font-serif font-bold text-parchment-100">
                  {ratings.rapid >= ratings.blitz && ratings.rapid >= ratings.bullet ? 'Rapid' : ratings.blitz >= ratings.bullet ? 'Blitz' : 'Bullet'}
                </span>
                <span className="text-[10px] text-brass-400 font-mono">{peakRating} Elo</span>
              </div>
            </div>

            <MoveQualityCard stats={reviewStats} />

            {/* Match Outcomes Breakdown & Proportions */}
            <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-300 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-brass-400" />
                  <span>Match Outcomes</span>
                </h3>
                <span className="text-xs font-mono text-parchment-400">
                  {totalGames} Completed Games
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-3 rounded-full bg-wood-950 overflow-hidden flex shadow-inner">
                {totalGames === 0 ? (
                  <div className="w-full h-full bg-wood-800" />
                ) : (
                  <>
                    <div style={{ width: `${winRate}%` }} className="bg-emerald-500 h-full transition-all" title={`Wins: ${winRate}%`} />
                    <div style={{ width: `${drawRate}%` }} className="bg-amber-500 h-full transition-all" title={`Draws: ${drawRate}%`} />
                    <div style={{ width: `${lossRate}%` }} className="bg-rose-500 h-full transition-all" title={`Losses: ${lossRate}%`} />
                  </>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="p-3 rounded-xl bg-wood-950 border border-wood-800">
                  <span className="text-emerald-400 font-mono font-bold text-lg block">{wins}</span>
                  <span className="text-[10px] uppercase font-serif tracking-wider text-parchment-400">Wins ({winRate}%)</span>
                </div>
                <div className="p-3 rounded-xl bg-wood-950 border border-wood-800">
                  <span className="text-amber-400 font-mono font-bold text-lg block">{draws}</span>
                  <span className="text-[10px] uppercase font-serif tracking-wider text-parchment-400">Draws ({drawRate}%)</span>
                </div>
                <div className="p-3 rounded-xl bg-wood-950 border border-wood-800">
                  <span className="text-rose-400 font-mono font-bold text-lg block">{losses}</span>
                  <span className="text-[10px] uppercase font-serif tracking-wider text-parchment-400">Losses ({lossRate}%)</span>
                </div>
              </div>
            </div>

            {/* Side-by-Side: Performance by Color & Rating Systems */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Performance by Color */}
              <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
                <h3 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-300 flex items-center gap-2">
                  <Swords className="w-4 h-4 text-brass-400" />
                  <span>Performance by Piece Color</span>
                </h3>

                <div className="flex flex-col gap-3">
                  <div className="p-3.5 rounded-xl bg-wood-950 border border-wood-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-4 h-4 rounded-full bg-parchment-100 shadow border border-wood-600" />
                      <div>
                        <span className="text-xs font-serif font-bold text-parchment-100 block">Playing White</span>
                        <span className="text-[10px] text-parchment-500 font-mono">{whiteGames.length} games played</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-mono font-bold text-emerald-400 block">{whiteWinPct}%</span>
                      <span className="text-[10px] text-parchment-500">{whiteWins} won</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-wood-950 border border-wood-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-4 h-4 rounded-full bg-wood-950 border border-brass-500/40" />
                      <div>
                        <span className="text-xs font-serif font-bold text-parchment-100 block">Playing Black</span>
                        <span className="text-[10px] text-parchment-500 font-mono">{blackGames.length} games played</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-mono font-bold text-emerald-400 block">{blackWinPct}%</span>
                      <span className="text-[10px] text-parchment-500">{blackWins} won</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rating Disciplines */}
              <div className="bg-gradient-to-br from-wood-900 to-wood-950 border border-wood-800 rounded-2xl p-5 shadow-xl flex flex-col gap-4">
                <h3 className="text-xs font-serif font-bold uppercase tracking-wider text-parchment-300 flex items-center gap-2">
                  <BlitzIcon className="w-4 h-4" />
                  <span>Rating Disciplines</span>
                </h3>

                <div className="flex flex-col divide-y divide-wood-800 text-xs">
                  <div className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <RapidIcon className="w-4 h-4" />
                      <span className="text-parchment-300 font-medium">Rapid (10+ min)</span>
                    </div>
                    <span className="font-mono font-bold text-parchment-100">{ratings.rapid}</span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BlitzIcon className="w-4 h-4" />
                      <span className="text-parchment-300 font-medium">Blitz (3-5 min)</span>
                    </div>
                    <span className="font-mono font-bold text-parchment-100">{ratings.blitz}</span>
                  </div>

                  <div className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BulletIcon className="w-4 h-4" />
                      <span className="text-parchment-300 font-medium">Bullet (1 min)</span>
                    </div>
                    <span className="font-mono font-bold text-parchment-100">{ratings.bullet}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Edit Profile Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 animate-fadeIn backdrop-blur-sm">
          <div className="w-full max-w-md bg-wood-900 border border-brass-500/40 rounded-2xl p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-parchment-100 text-sm">Edit Profile</h3>
              <button
                onClick={() => setEditModalOpen(false)}
                className="text-parchment-400 hover:text-parchment-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-parchment-300 uppercase tracking-wider">
                  Bio
                </label>
                <textarea
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  maxLength={160}
                  rows={3}
                  placeholder="Tell others about your chess journey..."
                  className="w-full px-3 py-2 rounded-xl custom-input text-xs text-parchment-100"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-parchment-300 uppercase tracking-wider">
                  Avatar Image URL
                </label>
                <input
                  type="url"
                  value={editAvatarUrl}
                  onChange={(e) => setEditAvatarUrl(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  className="w-full px-3 py-2 rounded-xl custom-input text-xs text-parchment-100"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-parchment-300">Banner image link</label>
                <input
                  type="url"
                  pattern="https://.*"
                  value={editBannerUrl}
                  onChange={(e) => setEditBannerUrl(e.target.value)}
                  placeholder="https://example.com/banner.jpg"
                  className="w-full px-3 py-2 rounded-lg custom-input text-xs text-parchment-100"
                />
                <span className="text-[11px] text-parchment-500">Wide images work best, around 1200 × 300.</span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-wood-800 text-xs font-semibold text-parchment-400 hover:text-parchment-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl bg-brass-600 hover:bg-brass-500 text-wood-950 text-xs font-bold transition-all shadow cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

