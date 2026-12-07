'use client';

import { useState, useEffect } from 'react';
import { BOARDS, surfaceVars, accentVars, highlightRgb } from './theme';
import { soundSystem } from './audio';

export interface BoardThemeColors { light: string; dark: string }

export interface AppSettings {
  surface: string;
  accent: string;
  textSize: 'small' | 'normal' | 'large';
  reduceMotion: boolean;
  themeName: string;
  customLight: string;
  customDark: string;
  highlight: string;
  boardFrame: boolean;
  pieceSize: 'normal' | 'large';
  showCoordinates: boolean;
  highlightLastMove: boolean;
  highlightLegalMoves: boolean;
  soundEnabled: boolean;
  volume: number;
  enablePremoves: boolean;
  autoQueenPromotion: boolean;
  autoFlipWhenBlack: boolean;
  confirmMove: boolean;
  clockTenths: boolean;
  puzzleAutoNext: boolean;
  puzzleShowRating: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  surface: 'ink', accent: 'red', textSize: 'normal', reduceMotion: false,
  themeName: 'fight', customLight: '#efe4d0', customDark: '#a4383c', highlight: 'yellow',
  boardFrame: false, pieceSize: 'normal', showCoordinates: true, highlightLastMove: true,
  highlightLegalMoves: true, soundEnabled: true, volume: 0.7, enablePremoves: true,
  autoQueenPromotion: false, autoFlipWhenBlack: true, confirmMove: false, clockTenths: true,
  puzzleAutoNext: false, puzzleShowRating: true,
};

const STORAGE_KEY = 'xchess_redesign_settings_v3';
/** The computed variables, replayed by the inline script in layout.tsx before first paint. */
const PAINT_KEY = 'xchess_redesign_paint2';
const EVT = 'schoolchess_settings_updated';

const read = (): AppSettings => {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }; } catch { return DEFAULT_SETTINGS; }
};
const boardOf = (s: AppSettings): BoardThemeColors =>
  s.themeName === 'custom' ? { light: s.customLight, dark: s.customDark } : BOARDS[s.themeName] || BOARDS.fight;

function apply(s: AppSettings) {
  const board = boardOf(s);
  const vars: Record<string, string> = {
    ...surfaceVars(s.surface), ...accentVars(s.accent),
    '--board-light': board.light, '--board-dark': board.dark, '--hl': highlightRgb(s.highlight),
    'font-size': { small: '15px', normal: '16px', large: '18px' }[s.textSize] ?? '16px',
  };
  const attrs = { 'data-motion': s.reduceMotion ? 'off' : 'on', 'data-frame': s.boardFrame ? 'on' : 'off', 'data-pieces': s.pieceSize };
  const root = document.documentElement;
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  Object.entries(attrs).forEach(([k, v]) => root.setAttribute(k, v));
  soundSystem.setEnabled(s.soundEnabled);
  soundSystem.setVolume(s.volume);
  try { localStorage.setItem(PAINT_KEY, JSON.stringify({ vars, attrs })); } catch {}
}

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const sync = () => { const s = read(); setSettings(s); apply(s); };
    sync();
    setIsLoaded(true);
    window.addEventListener('storage', sync);
    window.addEventListener(EVT, sync);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener(EVT, sync); };
  }, []);

  const updateSettings = (updates: Partial<AppSettings>) => {
    const next = { ...read(), ...updates };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
    setSettings(next);
    apply(next);
    window.dispatchEvent(new Event(EVT));
  };

  const currentThemeColors = boardOf(settings);
  return { settings, updateSettings, currentThemeColors, themeColors: currentThemeColors, isLoaded };
}
