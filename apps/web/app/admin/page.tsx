'use client';

import { PageHeader } from '../../components/ui/PageHeader';
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  Swords,
  Trophy,
  Server,
  Activity,
  Trash2,
  RefreshCw,
  Search,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
} from 'lucide-react';
import { useAuth, LOCAL_STORAGE_TOKEN_KEY } from '../../lib/useAuth';
import { getApiBaseUrl } from '../../lib/config';
import { Avatar } from '../../components/ui/Avatar';

const API_BASE = getApiBaseUrl();

interface AdminOverview {
  totalUsers: number;
  totalGames: number;
  onlineCount: number;
  onlineUsers: string[];
  runningGamesCount: number;
  challengesCount: number;
  matchmakingCount: number;
  system: {
    uptimeSeconds: number;
    memoryMb: number;
    nodeVersion: string;
  };
}

interface RunningGameItem {
  type: 'live_game' | 'challenge' | 'matchmaking';
  id: string;
  gameId?: string;
  white?: { id: string; username: string; rating?: number };
  black?: { id: string; username: string; rating?: number };
  creator?: { id: string; username: string };
  player?: { id: string; username: string; rating?: number };
  timeControl: string;
  status: string;
  moveNumber?: number;
  startedAt: number;
}

interface AdminUserItem {
  id: string;
  username: string;
  avatarUrl?: string;
  bio?: string;
  views: number;
  createdAt: string;
  lastSeenAt: string;
  isOnline: boolean;
  gamesCount: number;
  ratings: {
    fideBlitz: number;
    fideRapid: number;
    fideBullet: number;
  };
}

interface CompletedGameItem {
  id: string;
  timeControl: string;
  category: string;
  whiteUsername: string;
  whiteRating: number;
  blackUsername: string;
  blackRating: number;
  result: string;
  termination: string;
  movesCount: number;
  playedAt: string;
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'games' | 'users' | 'history'>('overview');

  // Overview data
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  // Running games data
  const [games, setGames] = useState<RunningGameItem[]>([]);
  const [gamesPage, setGamesPage] = useState(1);
  const [gamesTotalPages, setGamesTotalPages] = useState(1);
  const [gamesTotal, setGamesTotal] = useState(0);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Users data
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [usersPage, setUsersPage] = useState(1);
  const [usersTotalPages, setUsersTotalPages] = useState(1);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersSearch, setUsersSearch] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);

  // History data
  const [history, setHistory] = useState<CompletedGameItem[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);

  const getHeaders = useCallback(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_STORAGE_TOKEN_KEY) : null;
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  }, []);

  // Fetch Overview
  const fetchOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/overview`, {
        headers: getHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setOverview(data);
      }
    } catch {
      // Failed to load
    } finally {
      setOverviewLoading(false);
    }
  }, [getHeaders]);

  // Fetch Running Games
  const fetchGames = useCallback(async () => {
    setGamesLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/games?page=${gamesPage}&limit=10`, {
        headers: getHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setGames(data.games || []);
        setGamesTotal(data.total || 0);
        setGamesTotalPages(data.totalPages || 1);
      }
    } catch {
      // Failed to load
    } finally {
      setGamesLoading(false);
    }
  }, [gamesPage, getHeaders]);

  // Fetch Users
  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/admin/users?page=${usersPage}&limit=10&search=${encodeURIComponent(usersSearch)}`,
        {
          headers: getHeaders(),
          credentials: 'include',
        }
      );
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        setUsersTotal(data.total || 0);
        setUsersTotalPages(data.totalPages || 1);
      }
    } catch {
      // Failed
    } finally {
      setUsersLoading(false);
    }
  }, [usersPage, usersSearch, getHeaders]);

  // Fetch History
  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/history?page=${historyPage}&limit=10`, {
        headers: getHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setHistory(data.games || []);
        setHistoryTotal(data.total || 0);
        setHistoryTotalPages(data.totalPages || 1);
      }
    } catch {
      // Failed
    } finally {
      setHistoryLoading(false);
    }
  }, [historyPage, getHeaders]);

  useEffect(() => {
    if (user && user.username.toLowerCase() === 'admin') {
      fetchOverview();
      if (activeTab === 'games') fetchGames();
      if (activeTab === 'users') fetchUsers();
      if (activeTab === 'history') fetchHistory();
    }
  }, [activeTab, user, fetchOverview, fetchGames, fetchUsers, fetchHistory]);

  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto || user?.username.toLowerCase() !== 'admin') return;
    const t = setInterval(() => {
      if (activeTab === 'overview') fetchOverview();
      if (activeTab === 'games') fetchGames();
      if (activeTab === 'users') fetchUsers();
      if (activeTab === 'history') fetchHistory();
    }, 10_000);
    return () => clearInterval(t);
  }, [auto, activeTab, user, fetchOverview, fetchGames, fetchUsers, fetchHistory]);

  // Force terminate a game
  const handleForceEnd = async (gameId: string) => {
    if (!confirm(`Are you sure you want to forcefully end game: ${gameId}? This will free up memory and notify participants.`)) {
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/v1/admin/games/${encodeURIComponent(gameId)}/terminate`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({}),
        credentials: 'include',
      });
      if (res.ok) {
        setActionMessage(`Game ${gameId} successfully terminated.`);
        setTimeout(() => setActionMessage(null), 4000);
        fetchGames();
        fetchOverview();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(`Error terminating: ${data.message || res.statusText}`);
      }
    } catch {
      alert('Failed to terminate game.');
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center text-xs text-parchment-500">
        Authenticating administrator session...
      </div>
    );
  }

  // Restrict access strictly to admin
  if (!user || user.username.toLowerCase() !== 'admin') {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center flex flex-col items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-salon-crimson/20 border border-salon-crimson/40 flex items-center justify-center shadow-lg">
          <Lock className="w-7 h-7 text-red-400" />
        </div>
        <h1 className="font-serif font-bold text-xl text-parchment-100">Access Restricted</h1>
        <p className="text-xs text-parchment-400 max-w-sm">
          The XChess Admin Panel requires Owner or Administrator credentials. Please sign in with the <span className="text-brass-300 font-mono">admin</span> account to continue.
        </p>
        <Link
          href="/"
          className="mt-2 px-4 py-2 rounded-xl bg-wood-900 border border-wood-700 text-xs font-semibold text-parchment-200 hover:text-parchment-100 hover:bg-wood-850 transition-colors"
        >
          Return to Homepage
        </Link>
      </div>
    );
  }

  const refresh = () => {
    if (activeTab === 'overview') fetchOverview();
    if (activeTab === 'games') fetchGames();
    if (activeTab === 'users') fetchUsers();
    if (activeTab === 'history') fetchHistory();
  };
  const uptime = (s?: number) => (s === undefined ? '–' : s >= 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m`);
  const date = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const num = (n?: number) => (n === undefined ? '–' : n.toLocaleString());

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Activity, count: undefined },
    { id: 'games', label: 'Live games', icon: Swords, count: overview?.runningGamesCount },
    { id: 'users', label: 'Players', icon: Users, count: overview?.totalUsers },
    { id: 'history', label: 'Match history', icon: Trophy, count: overview?.totalGames },
  ] as const;

  const pager = (page: number, total: number, set: (n: number) => void) => total > 1 && (
    <div className="flex items-center justify-center gap-3">
      <button className="btn-secondary" disabled={page <= 1} onClick={() => set(page - 1)}><ChevronLeft className="w-4 h-4" />Previous</button>
      <span className="text-xs font-mono tabular-nums text-parchment-500">{page} / {total}</span>
      <button className="btn-secondary" disabled={page >= total} onClick={() => set(page + 1)}>Next<ChevronRight className="w-4 h-4" /></button>
    </div>
  );
  const empty = (text: string) => <div className="card p-12 text-center text-sm text-parchment-500">{text}</div>;
  const head = 'hidden md:grid gap-3 px-4 py-2.5 text-[11px] font-semibold text-parchment-500 border-b border-wood-800';
  const line = 'grid grid-cols-2 gap-x-3 gap-y-1 px-4 py-3 items-center border-b border-wood-800 last:border-0 hover:bg-wood-850 text-sm';

  return (
    <div className="page">
      <PageHeader title="Admin" sub="Live games, players and server health">
        <button className={auto ? 'chip-on' : 'chip-off'} onClick={() => setAuto(!auto)} aria-pressed={auto}>Auto-refresh</button>
        <button className="btn-secondary" onClick={refresh}><RefreshCw className="w-4 h-4" />Refresh</button>
      </PageHeader>

      {actionMessage && <div className="card !border-brass-500 p-3 text-sm flex items-center gap-2" role="status"><CheckCircle className="w-4 h-4 text-brass-400 shrink-0" />{actionMessage}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1 p-1 card">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)} className={`h-11 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${activeTab === t.id ? 'bg-wood-800 text-parchment-50' : 'text-parchment-500 hover:text-parchment-100'}`}>
            <t.icon className={`w-4 h-4 ${activeTab === t.id ? 'text-brass-400' : ''}`} />{t.label}
            {t.count !== undefined && <span className="text-[11px] font-mono px-1.5 rounded bg-wood-950">{t.count}</span>}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['Online now', num(overview?.onlineCount), Eye],
              ['Running games', num(overview?.runningGamesCount), Swords],
              ['Registered players', num(overview?.totalUsers), Users],
              ['Matches played', num(overview?.totalGames), Trophy],
            ].map(([label, value, Icon]: any) => (
              <div key={label} className="card p-4 flex flex-col gap-2">
                <span className="flex items-center justify-between text-xs text-parchment-500">{label}<Icon className="w-4 h-4 text-brass-400" /></span>
                <span className="text-3xl font-bold tabular-nums">{value}</span>
              </div>
            ))}
          </div>
          <div className="grid lg:grid-cols-3 gap-3">
            <div className="card p-4 flex flex-col gap-1">
              <h2 className="h2 flex items-center gap-2 mb-1"><Server className="w-4 h-4 text-brass-400" />Server</h2>
              {[
                ['Uptime', uptime(overview?.system.uptimeSeconds)],
                ['Memory', overview ? `${overview.system.memoryMb} MB` : '–'],
                ['Node', overview?.system.nodeVersion ?? '–'],
                ['Waiting in queue', num(overview?.matchmakingCount)],
                ['Open challenges', num(overview?.challengesCount)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2 border-b border-wood-800 last:border-0 text-sm"><span className="text-parchment-500">{k}</span><span className="font-mono tabular-nums">{v}</span></div>
              ))}
            </div>
            <div className="card p-4 lg:col-span-2 flex flex-col gap-3">
              <h2 className="h2">Online players</h2>
              {overview?.onlineUsers?.length ? (
                <div className="flex flex-wrap gap-2">
                  {overview.onlineUsers.map(name => (
                    <Link key={name} href={`/profile/@${name}`} className="chip-off inline-flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-brass-400" />{name}</Link>
                  ))}
                </div>
              ) : <p className="text-sm text-parchment-500">Nobody is online right now.</p>}
            </div>
          </div>
        </>
      )}

      {activeTab === 'games' && (
        <>
          {games.length === 0 ? empty(gamesLoading ? 'Loading…' : 'No live games, open challenges or queued players.') : (
            <div className="grid md:grid-cols-2 gap-3">
              {games.map(g => (
                <div key={g.id} className="card p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="px-2 py-1 rounded-md bg-wood-800 font-semibold">{g.type === 'live_game' ? 'Live game' : g.type === 'challenge' ? 'Open challenge' : 'In queue'}</span>
                    <span className="font-mono text-brass-300">{g.timeControl}{g.moveNumber !== undefined ? ` · move ${g.moveNumber}` : ''}</span>
                  </div>
                  <div className="text-sm font-semibold">
                    {g.type === 'live_game' ? <>{g.white?.username || 'Guest'} <span className="text-parchment-500 font-normal">({g.white?.rating || 200}) vs</span> {g.black?.username || 'Guest'} <span className="text-parchment-500 font-normal">({g.black?.rating || 200})</span></>
                      : g.type === 'challenge' ? `Created by ${g.creator?.username || 'anonymous'}`
                      : <>{g.player?.username} <span className="text-parchment-500 font-normal">({g.player?.rating})</span></>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-parchment-600 truncate">{g.id}</span>
                    <button onClick={() => handleForceEnd(g.id)} className="btn !min-h-[34px] !text-xs border-salon-crimson/60 text-red-300 hover:bg-salon-crimson/20 shrink-0"><Trash2 className="w-3.5 h-3.5" />End</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {pager(gamesPage, gamesTotalPages, setGamesPage)}
        </>
      )}

      {activeTab === 'users' && (
        <>
          <label className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-3 text-parchment-500" />
            <input value={usersSearch} onChange={e => { setUsersSearch(e.target.value); setUsersPage(1); }} placeholder="Search players" aria-label="Search players" className="custom-input w-full h-10 pl-9 pr-3 text-sm" />
          </label>
          {users.length === 0 ? empty(usersLoading ? 'Loading…' : 'No players match that search.') : (
            <div className="card overflow-hidden">
              <div className={`${head} grid-cols-[2fr_1fr_1fr_1fr_1.2fr]`}><span>Player</span><span>Blitz</span><span>Rapid</span><span>Games</span><span>Joined</span></div>
              {users.map(u => (
                <div key={u.id} className={`${line} md:grid-cols-[2fr_1fr_1fr_1fr_1.2fr]`}>
                  <Link href={`/profile/@${u.username}`} className="col-span-2 md:col-span-1 flex items-center gap-2.5 min-w-0 font-semibold">
                    <span className="relative shrink-0">
                      <Avatar url={u.avatarUrl} name={u.username} />
                      {u.isOnline && <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-brass-400 border-2 border-wood-900" title="Online" />}
                    </span>
                    <span className="truncate">{u.username}</span>
                  </Link>
                  <span className="font-mono tabular-nums"><span className="md:hidden text-parchment-500 font-sans text-xs">Blitz </span>{u.ratings.fideBlitz}</span>
                  <span className="font-mono tabular-nums"><span className="md:hidden text-parchment-500 font-sans text-xs">Rapid </span>{u.ratings.fideRapid}</span>
                  <span className="font-mono tabular-nums"><span className="md:hidden text-parchment-500 font-sans text-xs">Games </span>{u.gamesCount}</span>
                  <span className="text-parchment-500 text-xs">{date(u.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
          {pager(usersPage, usersTotalPages, setUsersPage)}
        </>
      )}

      {activeTab === 'history' && (
        <>
          {history.length === 0 ? empty(historyLoading ? 'Loading…' : 'No completed online games yet.') : (
            <div className="card overflow-hidden">
              <div className={`${head} grid-cols-[2fr_2fr_1.5fr_.8fr_.6fr_1fr]`}><span>White</span><span>Black</span><span>Result</span><span>Time</span><span>Moves</span><span>Date</span></div>
              {history.map(h => (
                <div key={h.id} className={`${line} md:grid-cols-[2fr_2fr_1.5fr_.8fr_.6fr_1fr]`}>
                  <span className="truncate"><span className="inline-block w-2.5 h-2.5 rounded-sm bg-parchment-100 mr-2" />{h.whiteUsername} <span className="text-parchment-500">{h.whiteRating}</span></span>
                  <span className="truncate"><span className="inline-block w-2.5 h-2.5 rounded-sm bg-black border border-wood-600 mr-2" />{h.blackUsername} <span className="text-parchment-500">{h.blackRating}</span></span>
                  <span><b className="font-mono">{h.result}</b> <span className="text-xs text-parchment-500">{h.termination.replace(/_/g, ' ')}</span></span>
                  <span className="font-mono">{h.timeControl}</span>
                  <span className="font-mono text-parchment-500">{h.movesCount || 0}</span>
                  <span className="text-xs text-parchment-500">{date(h.playedAt)}</span>
                </div>
              ))}
            </div>
          )}
          {pager(historyPage, historyTotalPages, setHistoryPage)}
        </>
      )}
    </div>
  );
}
