'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Play, Swords, Trophy, Settings, LogOut, UserPlus, LogIn, Bot, User, Search, ShieldAlert, Menu, Puzzle, GraduationCap, Flame, PanelLeftClose, PanelLeftOpen, Eye } from 'lucide-react';
import { useAppSettings } from '../../lib/useSettings';
import { useAuth } from '../../lib/useAuth';
import { usePresence } from '../../lib/usePresence';
import { AuthModal } from '../auth/AuthModal';
import { ChessCrownIcon } from '../icons/ChessCrownIcon';
import { OwnerBadge, isOwner } from '../ui/OwnerBadge';
import { useProgress, recordVisit } from '../../lib/progress';
import { useAccountSync } from '../../lib/sync';
import { Avatar } from '../ui/Avatar';
import { CommandPalette, OPEN_PALETTE } from './CommandPalette';

export const Navbar: React.FC = () => {
  usePresence();
  useAppSettings(); // applies the player's theme on every page
  const pathname = usePathname();
  const { user, logout, loading } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');
  const [sheetOpen, setSheetOpen] = useState(false);
  // The page must not scroll behind the open menu: on phones its bounce at the end drags the menu with it.
  useEffect(() => {
    if (!sheetOpen) return;
    const els = [document.documentElement, document.body];
    els.forEach(e => { e.style.overflow = 'hidden'; e.style.overscrollBehavior = 'none'; });
    return () => els.forEach(e => { e.style.overflow = ''; e.style.overscrollBehavior = ''; });
  }, [sheetOpen]);
  const progress = useProgress();
  useAccountSync(user?.id);

  const [collapsed, setCollapsed] = useState(false);
  const [animate, setAnimate] = useState(false); // no slide on first paint
  useEffect(() => { setCollapsed(localStorage.getItem('xchess_side') === '1'); const t = setTimeout(() => setAnimate(true), 50); return () => clearTimeout(t); }, []);
  useEffect(() => { if (user) recordVisit(); }, [user?.id]);
  const toggleSide = () => {
    localStorage.setItem('xchess_side', collapsed ? '0' : '1');
    document.documentElement.toggleAttribute('data-side', false);
    if (!collapsed) document.documentElement.setAttribute('data-side', 'closed');
    setCollapsed(!collapsed);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); toggleSide(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const profileHref = user ? `/profile/@${user.username}` : '/profile';
  const links: { href: string; label: string; icon: typeof Home; only?: string }[] = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/play', label: 'Play', icon: Play },
    { href: '/watch', label: 'Watch', icon: Eye },
    { href: '/play/computer', label: 'Bots', icon: Bot },
    { href: '/puzzles', label: 'Puzzles', icon: Puzzle },
    { href: '/learn', label: 'Learn', icon: GraduationCap },
    { href: '/sandbox', label: 'Sandbox', icon: Swords },
    { href: '/leaderboards', label: 'Rankings', icon: Trophy },
    { href: '/find', label: 'Players', icon: Search },
    // until React knows who this is, member links are drawn but CSS decides (layout.tsx marks <html>)
    ...(user || loading ? [{ href: profileHref, label: 'Profile', icon: User, only: user ? '' : 'member-link' }] : []),
    { href: '/settings', label: 'Settings', icon: Settings },
    ...(user?.username?.toLowerCase() === 'admin' || loading ? [{ href: '/admin', label: 'Admin', icon: ShieldAlert, only: user ? '' : 'admin-link' }] : []),
  ];
  const tabs = ['/', '/play', '/puzzles', '/learn'].map(h => links.find(l => l.href === h)!);
  const isActive = (href: string) => decodeURIComponent(pathname) === href;

  const openAuth = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
    setSheetOpen(false);
  };

  const logo = (
    <Link href="/" className="inline-flex items-center gap-2 select-none">
      <span className="w-8 h-8 rounded-lg bg-brass-500 text-white p-1.5"><ChessCrownIcon className="w-full h-full block" /></span>
      <span className="font-serif text-2xl uppercase tracking-wide text-parchment-50">XChess</span>
    </Link>
  );

  const streak = (
    <Link href="/achievements" title="Sign-in streak" className="inline-flex items-center gap-1 px-2.5 h-9 rounded-full bg-wood-900 border border-wood-800 text-xs font-bold">
      <Flame className={`w-4 h-4 ${progress.streak ? 'text-brass-500 fill-brass-500/40' : 'text-parchment-600'}`} />{progress.streak}
    </Link>
  );

  const row = 'flex items-center gap-3 shrink-0 h-10 pl-[12px] rounded-lg text-sm font-semibold whitespace-nowrap overflow-hidden';
  const label_ = 'side-label whitespace-nowrap transition-opacity duration-200 delay-100';

  const account = loading ? (
    <div className="h-11 rounded-xl bg-wood-900 animate-pulse" />
  ) : user ? (
    <div className="flex items-center gap-2">
      <Link href={profileHref} onClick={() => setSheetOpen(false)} className="flex-1 min-w-0 flex items-center gap-2.5 p-2 rounded-xl hover:bg-wood-850">
        <span className="relative w-9 h-9 rounded-lg overflow-hidden bg-wood-800 flex items-center justify-center font-bold text-brass-400 shrink-0">
          {user.username.charAt(0).toUpperCase()}
          {user.avatarUrl && <img src={user.avatarUrl} alt="" className="absolute inset-0 w-full h-full object-cover" onError={e => { e.currentTarget.style.display = 'none'; }} />}
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-1 text-sm font-bold truncate">{user.username}{isOwner(user.username) && <OwnerBadge size="xs" />}</span>
          <span className="block text-xs text-parchment-500 font-mono">{user.ratings?.fide || 200}</span>
        </span>
      </Link>
      <button onClick={() => { logout(); setSheetOpen(false); }} aria-label="Sign out" title="Sign out" className="w-11 h-11 rounded-xl text-parchment-500 hover:text-red-400 hover:bg-wood-850 flex items-center justify-center cursor-pointer"><LogOut className="w-4 h-4" /></button>
    </div>
  ) : (
    <div className="flex flex-col gap-2.5">
      <button onClick={() => openAuth('register')} className="btn-primary w-full"><UserPlus className="w-4 h-4" />Sign up free</button>
      <button onClick={() => openAuth('login')} className="btn-secondary w-full"><LogIn className="w-4 h-4" />Log in</button>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar (collapsible, Ctrl+B). Icons never move: only the width and label opacity change. */}
      <aside className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col gap-1 py-4 px-3 overflow-hidden bg-black border-r-2 border-brass-600 ${animate ? 'transition-[width] duration-300 ease-in-out' : ''} w-[var(--side)]`}>
        <Link href="/" aria-label="Home" className="flex items-center gap-2 h-11 mb-2 pl-1.5 shrink-0">
          <span className="w-8 h-8 shrink-0 rounded-lg bg-brass-500 text-white p-1.5"><ChessCrownIcon className="w-full h-full block" /></span>
          <span className={`font-serif text-2xl uppercase tracking-wide text-parchment-50 ${label_}`}>XChess</span>
        </Link>
        <button onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))} title="Search (Ctrl+K)" aria-label="Search" className={`${row} mb-1 border border-wood-800 text-parchment-500 hover:border-wood-600 cursor-pointer`}>
          <Search className="w-[18px] h-[18px] shrink-0" /><span className={label_}>Search</span><kbd className={`ml-auto mr-2 font-mono text-[10px] border border-wood-700 rounded px-1 ${label_}`}>Ctrl K</kbd>
        </button>
        <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar flex flex-col gap-0.5">
          {links.map(({ href, label, icon: Icon, only = '' }) => (
            <Link key={href} href={href} title={collapsed ? label : undefined} aria-label={label}
              className={`relative ${only} ${row} ${isActive(href) ? 'bg-mint-500 text-white' : 'text-parchment-400 hover:bg-wood-850 hover:text-parchment-100'}`}>
              <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive(href) ? 'text-white' : ''}`} /><span className={label_}>{label}</span>
            </Link>
          ))}
        </nav>
        <button onClick={toggleSide} title={collapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'} aria-label="Toggle sidebar" aria-expanded={!collapsed} className={`${row} text-parchment-500 hover:text-parchment-100 hover:bg-wood-850 cursor-pointer`}>
          <PanelLeftOpen className="side-closed-only w-[18px] h-[18px] shrink-0" /><PanelLeftClose className="side-open-only w-[18px] h-[18px] shrink-0" /><span className={label_}>Collapse</span>
        </button>
        <div className="pt-3 mt-1 border-t border-wood-800 shrink-0">
          {user ? (
            <div className="flex items-center h-11">
              <Link href={profileHref} title={user.username} className="flex-1 min-w-0 flex items-center gap-2.5 pl-1">
                <Avatar name={user.username} url={user.avatarUrl} className="w-9 h-9 !rounded-lg" />
                <span className={`min-w-0 ${label_}`}>
                  <span className="flex items-center gap-1 text-sm font-bold truncate">{user.username}{isOwner(user.username) && <OwnerBadge size="xs" />}</span>
                  <span className="flex items-center gap-2 text-xs text-parchment-500 font-mono">{user.ratings?.fide || 200}<span className="inline-flex items-center gap-0.5" title="Sign-in streak"><Flame className="w-3 h-3 text-brass-500" />{progress.streak}</span></span>
                </span>
              </Link>
              <button onClick={logout} tabIndex={collapsed ? -1 : 0} aria-label="Sign out" title="Sign out" className={`w-9 h-9 shrink-0 rounded-lg text-parchment-500 hover:text-red-400 hover:bg-wood-850 flex items-center justify-center cursor-pointer ${label_}`}><LogOut className="w-4 h-4" /></button>
            </div>
          ) : (
            <>
            {loading && <div aria-hidden className="account-ghost"><i /><span className={label_}><b /><small /></span></div>}
            <div className={`flex flex-col gap-2 ${loading ? 'guest-only' : ''}`}>
              <button onClick={() => openAuth('register')} title="Sign up free" className={`${row} bg-mint-600 text-parchment-50 hover:bg-mint-500 cursor-pointer`}><UserPlus className="w-[18px] h-[18px] shrink-0" /><span className={label_}>Sign up free</span></button>
              <button onClick={() => openAuth('login')} title="Log in" className={`${row} border border-wood-700 hover:bg-wood-850 cursor-pointer`}><LogIn className="w-[18px] h-[18px] shrink-0" /><span className={label_}>Log in</span></button>
            </div>
            </>
          )}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-40 h-14 px-3 flex items-center justify-between bg-wood-950/95 backdrop-blur border-b border-wood-800">
        {logo}
        <div className="flex items-center gap-2">
          {streak}
          <button onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))} aria-label="Search" className="w-10 h-10 flex items-center justify-center rounded-full bg-wood-900 border border-wood-800"><Search className="w-4 h-4" /></button>
          {!loading && !user && <button onClick={() => openAuth('login')} className="h-9 px-3 rounded-full bg-brass-500 text-wood-950 text-xs font-bold">Log in</button>}
        </div>
      </header>

      {/* Mobile bottom tabs */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 bg-wood-900/98 backdrop-blur border-t border-wood-800 pb-[env(safe-area-inset-bottom)]">
        {tabs.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} onClick={() => setSheetOpen(false)} className={`h-16 flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${isActive(href) && !sheetOpen ? 'text-brass-400' : 'text-parchment-500'}`}>
            <Icon className="w-5 h-5" />{label}
          </Link>
        ))}
        <button onClick={() => setSheetOpen(o => !o)} className={`h-16 flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${sheetOpen ? 'text-brass-400' : 'text-parchment-500'}`}>
          <Menu className="w-5 h-5" />More
        </button>
      </nav>
      {sheetOpen && (
        <div className="lg:hidden fixed inset-0 pb-[calc(4rem+1px+env(safe-area-inset-bottom))] z-30 bg-black/70 flex items-end overscroll-none" onClick={() => setSheetOpen(false)}>
          <div className="w-full max-h-[92%] overflow-y-auto overscroll-contain rounded-t-3xl bg-wood-900 border-t border-wood-700 p-4 flex flex-col gap-4 animate-sheetUp" onClick={e => e.stopPropagation()}>
            <div className="grid grid-cols-3 gap-2">
              {links.filter(l => !tabs.includes(l)).map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} onClick={() => setSheetOpen(false)} className="card card-hover h-20 flex flex-col items-center justify-center gap-2 text-xs font-bold">
                  <Icon className="w-5 h-5 text-brass-400" />{label}
                </Link>
              ))}
            </div>
            {account}
          </div>
        </div>
      )}

      <CommandPalette />
      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} defaultMode={authModalMode} />
    </>
  );
};
