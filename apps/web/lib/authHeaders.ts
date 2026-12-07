/** Authorization header for the signed-in player (empty for guests). */
export function authHeaders(): Record<string, string> {
  const token = typeof window === 'undefined' ? null : localStorage.getItem('schoolchess_session_token_v1');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Credentials for the game socket, sent as subprotocols so they never appear in a URL or server log. */
export function socketProtocols(): string[] {
  let key = localStorage.getItem('xchess_guest_key_v1');
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('xchess_guest_key_v1', key);
  }
  const token = localStorage.getItem('schoolchess_session_token_v1');
  return ['xchess', `g.${key}`, ...(token ? [`t.${token}`] : [])];
}
