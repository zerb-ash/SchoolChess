'use client';

import { PageHeader } from '../../components/ui/PageHeader';
import React, { useState } from 'react';
import { useAppSettings, DEFAULT_SETTINGS, AppSettings } from '../../lib/useSettings';
import { SURFACES, ACCENTS, BOARDS, HIGHLIGHTS } from '../../lib/theme';
import { resetSeen } from '../../lib/seen';
import { soundSystem } from '../../lib/audio';
import { ChangePassword } from '../../components/ui/ChangePassword';
import { useAuth } from '../../lib/useAuth';
import { authHeaders } from '../../lib/authHeaders';
import { getApiBaseUrl } from '../../lib/config';
import { scopedKey } from '../../lib/account';
import { MiniBoard } from '../../components/board/MiniBoard';

const DATA_KEYS = ['xchess_progress_v1', 'xchess_served_v1', 'xchess_done_v1', 'xchess_redesign_settings_v3'];

export default function SettingsPage() {
  const { settings, updateSettings } = useAppSettings();
  const [note, setNote] = useState('');
  const { user } = useAuth();

  const section = (title: string, children: React.ReactNode) => (
    <section className="card p-4 sm:p-5 flex flex-col gap-1">
      <h2 className="h2 mb-2">{title}</h2>
      {children}
    </section>
  );
  const row = (label: string, hint: string, control: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-t border-wood-800 first-of-type:border-0">
      <div className="min-w-0">
        <div className="text-sm font-semibold">{label}</div>
        <div className="text-xs text-parchment-500">{hint}</div>
      </div>
      {control}
    </div>
  );
  const toggle = (key: keyof AppSettings, label: string, hint: string) => row(label, hint,
    <button role="switch" aria-checked={!!settings[key]} aria-label={label}
      onClick={() => { updateSettings({ [key]: !settings[key] }); if (key === 'soundEnabled' && !settings.soundEnabled) setTimeout(() => soundSystem.playMove(), 50); }}
      className={`w-11 h-6 shrink-0 rounded-full relative cursor-pointer transition-colors ${settings[key] ? 'bg-brass-500' : 'bg-wood-700'}`}>
      <span className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${settings[key] ? 'left-6' : 'left-1'}`} />
    </button>);
  const choice = <K extends keyof AppSettings>(key: K, options: [AppSettings[K], string][]) => (
    <div className="flex gap-1.5 flex-wrap">
      {options.map(([value, label]) => (
        <button key={String(value)} onClick={() => updateSettings({ [key]: value })} aria-pressed={settings[key] === value} className={settings[key] === value ? 'chip-on' : 'chip-off'}>{label}</button>
      ))}
    </div>
  );
  const swatches = (key: 'surface' | 'accent' | 'highlight', options: [string, string, string][]) => (
    <div className="flex gap-2 flex-wrap">
      {options.map(([id, label, color]) => (
        <button key={id} title={label} aria-label={label} aria-pressed={settings[key] === id} onClick={() => updateSettings({ [key]: id })}
          className={`w-9 h-9 rounded-full cursor-pointer border-2 transition-transform hover:scale-110 ${settings[key] === id ? 'border-white' : 'border-wood-700'}`} style={{ background: color }} />
      ))}
    </div>
  );
  const colorInput = (key: 'customLight' | 'customDark', label: string) => (
    <label className="flex items-center gap-2 text-xs text-parchment-500">
      <input type="color" value={settings[key]} onChange={e => updateSettings({ [key]: e.target.value, themeName: 'custom' })} className="w-9 h-9 rounded-lg bg-transparent cursor-pointer" />
      {label}
    </label>
  );

  const exportData = () => {
    const data = Object.fromEntries(DATA_KEYS.map(k => [k, localStorage.getItem(k === 'xchess_redesign_settings_v3' ? k : scopedKey(k))]));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = 'xchess-backup.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importData = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      DATA_KEYS.forEach(k => { if (typeof data[k] === 'string') localStorage.setItem(k === 'xchess_redesign_settings_v3' ? k : scopedKey(k), data[k]); });
      window.location.reload();
    } catch { setNote('That file is not an XChess backup.'); }
  };
  const resetProgress = async () => {
    if (!confirm('Erase all puzzles, openings, drills and accomplishments saved on this device? This cannot be undone.')) return;
    // the server copy too, or it would come straight back
    if (user) {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/progress`, { method: 'DELETE', headers: authHeaders() }).catch(() => null);
      if (!res?.ok) { setNote('Could not reach the server, so nothing was erased.'); return; }
    }
    localStorage.removeItem(scopedKey('xchess_progress_v1'));
    resetSeen();
    window.location.reload();
  };

  return (
    <div className="page">
      <PageHeader title="Settings" sub="Changes apply straight away and are saved on this device." />

      <div className="grid lg:grid-cols-[1fr_300px] gap-4 items-start">
        <aside className="lg:order-2 lg:sticky lg:top-6">
          <div className="card p-3">
            <MiniBoard fen="r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R" className="w-full max-w-[280px] mx-auto !h-auto aspect-square" />
            <p className="text-xs text-parchment-500 text-center mt-2">Preview</p>
          </div>
        </aside>

        <div className="flex flex-col gap-4 min-w-0 lg:order-1">
          {section('Appearance', <>
            {row('Background', 'The colour behind everything', swatches('surface', Object.entries(SURFACES).map(([id, s]) => [id, s.label, s.hex[2]])))}
            {row('Accent', 'Buttons, highlights and progress bars', swatches('accent', Object.entries(ACCENTS).map(([id, a]) => [id, a.label, a.hex[4]])))}
            {row('Text size', 'Scales the whole interface', choice('textSize', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']]))}
            {toggle('reduceMotion', 'Reduce motion', 'Turn off slides and transitions')}
          </>)}

          {section('Board', <>
            <div className="grid grid-cols-4 gap-2 py-1">
              {Object.entries(BOARDS).map(([id, b]) => (
                <button key={id} onClick={() => updateSettings({ themeName: id })} aria-pressed={settings.themeName === id}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer ${settings.themeName === id ? 'border-brass-400 bg-wood-850' : 'border-wood-800 hover:border-wood-600'}`}>
                  <span className="w-full max-w-[3rem] aspect-square rounded-md overflow-hidden grid grid-cols-2 grid-rows-2">
                    {[b.light, b.dark, b.dark, b.light].map((c, i) => <span key={i} style={{ background: c }} />)}
                  </span>
                  <span className="text-[11px] truncate max-w-full">{b.label}</span>
                </button>
              ))}
            </div>
            {row('Custom squares', 'Pick your own two colours', <div className="flex gap-4">{colorInput('customLight', 'Light')}{colorInput('customDark', 'Dark')}</div>)}
            {row('Last-move colour', 'Shows where the last piece moved', swatches('highlight', Object.entries(HIGHLIGHTS).map(([id, h]) => [id, h.label, h.hex])))}
            {row('Piece size', 'How much of each square a piece fills', choice('pieceSize', [['normal', 'Normal'], ['large', 'Large']]))}
            {toggle('boardFrame', 'Board frame', 'A border around the board')}
            {toggle('showCoordinates', 'Coordinates', 'Ranks and files on the board edge')}
            {toggle('highlightLastMove', 'Highlight last move', 'Shade the squares of the previous move')}
            {toggle('highlightLegalMoves', 'Show legal moves', 'Dots on the squares a piece can reach')}
          </>)}

          {section('Gameplay', <>
            {toggle('enablePremoves', 'Premoves', 'Queue a move during your opponent’s turn')}
            {toggle('autoQueenPromotion', 'Always promote to queen', 'Skip the promotion picker')}
            {toggle('autoFlipWhenBlack', 'Flip board as Black', 'Keep your pieces at the bottom')}
            {toggle('confirmMove', 'Confirm moves', 'Ask before sending a move in online games')}
            {toggle('clockTenths', 'Tenths on low time', 'Show tenths of a second under 20 seconds')}
          </>)}

          {section('Puzzles', <>
            {toggle('puzzleAutoNext', 'Auto-advance', 'Load the next puzzle after a flawless solve')}
            {toggle('puzzleShowRating', 'Show rating while solving', 'Turn off to solve without knowing the difficulty')}
          </>)}

          {section('Sound', <>
            {toggle('soundEnabled', 'Sounds', 'Moves, captures, checks and results')}
            {row('Volume', `${Math.round(settings.volume * 100)}%`, <input type="range" min="0" max="1" step="0.05" value={settings.volume} disabled={!settings.soundEnabled} aria-label="Volume" onChange={e => updateSettings({ volume: +e.target.value })} onPointerUp={() => soundSystem.playMove()} className="w-48 accent-brass-500 disabled:opacity-40" />)}
          </>)}

          {user && section('Password', <ChangePassword />)}

          {section('Your data', <>
            {row('Back up progress', 'Puzzles, accomplishments and settings live in this browser', <div className="flex gap-2">
              <button className="btn-secondary" onClick={exportData}>Export</button>
              <label className="btn-secondary">Import<input type="file" accept="application/json" className="hidden" onChange={e => importData(e.target.files?.[0])} /></label>
            </div>)}
            {row('Reset settings', 'Back to the default look and behaviour', <button className="btn-secondary" onClick={() => updateSettings(DEFAULT_SETTINGS)}>Reset</button>)}
            {row('Erase progress', 'On this device and your account', <button className="btn border-salon-crimson/60 text-red-300 hover:bg-salon-crimson/20" onClick={resetProgress}>Erase</button>)}
            {note && <p className="text-xs text-red-300" role="alert">{note}</p>}
          </>)}
        </div>
      </div>
    </div>
  );
}
