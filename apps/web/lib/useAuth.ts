'use client';

import { useState, useEffect, useCallback, useLayoutEffect } from 'react';

export interface CategoryRatings {
  fide: number;
  chesscom: number;
  lichess: number;
}

export interface AuthUser {
  id: string;
  username: string;
  createdAt: string;
  bio?: string;
  avatarUrl?: string;
  ratings?: {
    fide: number;
    chesscom: number;
    lichess: number;
    primaryCategory?: string;
    byCategory?: Record<string, CategoryRatings>;
  };
}

import { getApiBaseUrl } from './config';
import { fetchProfile, PROFILE_CHANGED } from './profileCache';

const API_BASE = getApiBaseUrl();
export const LOCAL_STORAGE_USER_KEY = 'schoolchess_authenticated_user_v1';
export const LOCAL_STORAGE_TOKEN_KEY = 'schoolchess_session_token_v1';

// One shared refresh for every component on the page (Navbar, page, modal all call useAuth):
// concurrent callers share a single network round trip and mounts reuse a recent result.
let authInflight: Promise<void> | null = null;
let authLastRefresh = 0;
const AUTH_FRESH_MS = 30_000;

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const doRefresh = useCallback(async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_STORAGE_TOKEN_KEY) : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch(`${API_BASE}/api/v1/auth/me`, {
        headers,
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          let avatarUrl = data.user.avatarUrl || '';
          let bio = data.user.bio || 'No bio';
          try {
            const pData = await fetchProfile(data.user.username);
            if (pData) {
              if (pData.user?.avatarUrl) avatarUrl = pData.user.avatarUrl;
              if (pData.user?.bio) bio = pData.user.bio;
            }
          } catch {
            // Keep existing avatarUrl
          }

          const fullUser: AuthUser = {
            ...data.user,
            avatarUrl,
            bio,
            ratings: data.user.ratings || { fide: 200, chesscom: 200, lichess: 200 },
          };
          setUser(fullUser);
          localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(fullUser));
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('schoolchess_user_updated', { detail: fullUser }));
          }
        } else {
          if (token) {
            localStorage.removeItem(LOCAL_STORAGE_TOKEN_KEY);
            localStorage.removeItem(LOCAL_STORAGE_USER_KEY);
            setUser(null);
          } else {
            const stored = localStorage.getItem(LOCAL_STORAGE_USER_KEY);
            if (stored) {
              try {
                setUser(JSON.parse(stored));
              } catch {
                setUser(null);
              }
            } else {
              setUser(null);
            }
          }
        }
      } else {
        const stored = localStorage.getItem(LOCAL_STORAGE_USER_KEY);
        if (stored) {
          try {
            setUser(JSON.parse(stored));
          } catch {
            setUser(null);
          }
        }
      }
    } catch {
      const stored = localStorage.getItem(LOCAL_STORAGE_USER_KEY);
      if (stored) {
        try {
          setUser(JSON.parse(stored));
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshUser = useCallback((): Promise<void> => {
    if (!authInflight) {
      authInflight = doRefresh().finally(() => {
        authInflight = null;
        authLastRefresh = Date.now();
      });
    }
    return authInflight;
  }, [doRefresh]);

  const updateUser = useCallback((partial: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated: AuthUser = { ...prev, ...partial };
      localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(updated));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('schoolchess_user_updated', { detail: updated }));
      }
      return updated;
    });
  }, []);

  useLayoutEffect(() => {
    // Show the remembered user immediately (no spinner, no waiting on the network),
    // then verify in the background only if the last check is older than 30 s.
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_USER_KEY);
      if (stored) setUser(JSON.parse(stored));
    } catch { /* ignore corrupt cache */ }
    setLoading(false);
    if (Date.now() - authLastRefresh > AUTH_FRESH_MS) refreshUser();

    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<AuthUser>;
      if (custom.detail) {
        setUser(custom.detail);
      } else {
        refreshUser();
      }
    };

    // someone changed their profile: refresh ours if it was us (another device, or a moderator)
    const handleProfile = (e: Event) => {
      try {
        const mine = JSON.parse(localStorage.getItem(LOCAL_STORAGE_USER_KEY) || 'null')?.username;
        const who = (e as CustomEvent<{ username: string }>).detail?.username;
        if (mine && who && mine.toLowerCase() === who.toLowerCase()) refreshUser();
      } catch { /* ignore */ }
    };

    window.addEventListener('schoolchess_user_updated', handleUpdate);
    window.addEventListener(PROFILE_CHANGED, handleProfile);
    return () => {
      window.removeEventListener('schoolchess_user_updated', handleUpdate);
      window.removeEventListener(PROFILE_CHANGED, handleProfile);
    };
  }, [refreshUser]);

  const register = async (username: string, password: string): Promise<boolean> => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Registration failed');
      }

      const data = await res.json();
      if (data.token) {
        localStorage.setItem(LOCAL_STORAGE_TOKEN_KEY, data.token);
      }
      const newUser: AuthUser = {
        id: data.id,
        username: data.username,
        createdAt: data.createdAt,
        bio: 'No bio',
        avatarUrl: '',
        ratings: { fide: 200, chesscom: 200, lichess: 200 },
      };
      setUser(newUser);
      localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(newUser));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('schoolchess_user_updated', { detail: newUser }));
      }

      await refreshUser();
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      if (message.includes('fetch') || message.includes('NetworkError') || message.includes('Failed to fetch')) {
        const mockUser: AuthUser = {
          id: 'local_' + Math.random().toString(36).substring(2, 9),
          username,
          createdAt: new Date().toISOString(),
          ratings: { fide: 200, chesscom: 200, lichess: 200 },
        };
        setUser(mockUser);
        localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(mockUser));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('schoolchess_user_updated', { detail: mockUser }));
        }
        setLoading(false);
        return true;
      }
      setError(message);
      setLoading(false);
      return false;
    }
  };

  const login = async (username: string, password: string): Promise<boolean> => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Login failed');
      }

      const data = await res.json();
      if (data.token) {
        localStorage.setItem(LOCAL_STORAGE_TOKEN_KEY, data.token);
      }
      const loggedUser: AuthUser = {
        id: data.id,
        username: data.username,
        createdAt: data.createdAt,
        bio: data.bio || 'No bio',
        avatarUrl: data.avatarUrl || '',
        ratings: data.ratings || { fide: 200, chesscom: 200, lichess: 200 },
      };
      setUser(loggedUser);
      localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(loggedUser));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('schoolchess_user_updated', { detail: loggedUser }));
      }

      await refreshUser();
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed';
      if (message.includes('fetch') || message.includes('NetworkError') || message.includes('Failed to fetch')) {
        const mockUser: AuthUser = {
          id: 'local_' + Math.random().toString(36).substring(2, 9),
          username,
          createdAt: new Date().toISOString(),
          ratings: { fide: 200, chesscom: 200, lichess: 200 },
        };
        setUser(mockUser);
        localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(mockUser));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('schoolchess_user_updated', { detail: mockUser }));
        }
        setLoading(false);
        return true;
      }
      setError(message);
      setLoading(false);
      return false;
    }
  };

  const logout = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_STORAGE_TOKEN_KEY) : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
    } catch {
      // Ignore network errors on logout
    }
    setUser(null);
    localStorage.removeItem(LOCAL_STORAGE_USER_KEY);
    localStorage.removeItem(LOCAL_STORAGE_TOKEN_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('schoolchess_user_updated', { detail: null }));
    }
  };

  return {
    user,
    loading,
    error,
    login,
    register,
    logout,
    refreshUser,
    updateUser,
  };
}
