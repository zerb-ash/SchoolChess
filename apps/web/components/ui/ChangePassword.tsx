'use client';
import React, { useState } from 'react';
import { authHeaders } from '../../lib/authHeaders';
import { getApiBaseUrl } from '../../lib/config';

export function ChangePassword() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [note, setNote] = useState('');
  const field = 'custom-input h-10 px-3 text-sm w-full';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote('Saving…');
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/v1/auth/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setCurrent(''); setNext(''); }
      setNote(res.ok ? 'Password changed. Other devices have been signed out.' : data.message || 'Could not change the password.');
    } catch {
      setNote('Could not reach the server.');
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 max-w-sm">
      <input type="password" className={field} placeholder="Current password" aria-label="Current password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
      <input type="password" className={field} placeholder="New password" aria-label="New password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
      <button type="submit" className="self-start px-4 h-10 rounded-lg border border-wood-700 text-sm font-semibold cursor-pointer hover:bg-wood-850">Change password</button>
      {note && <p className="text-xs text-parchment-400" role="status">{note}</p>}
    </form>
  );
}
