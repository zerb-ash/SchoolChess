// One shared copy of each profile for the whole page. The navbar, the profile page, accomplishments and the game
// screen all ask for the same player; without this each downloads the full record on its own.
//
// A copy is kept for ten minutes, and the server tells every open page the moment someone edits their avatar,
// banner or bio, so a changed profile is replaced straight away rather than when the copy runs out. If that live
// connection is down, copies only last 15 seconds so nothing stays out of date for long. Even then the browser
// only re-downloads a profile that really changed (the server answers "not modified").
import { getApiBaseUrl } from './config';

const LIVE_TTL_MS = 10 * 60_000;
const OFFLINE_TTL_MS = 15_000;

/** Fired on window with `detail: { username }` when that player's profile has just changed. */
export const PROFILE_CHANGED = 'xchess_profile_changed';

const entries = new Map<string, { at: number; promise: Promise<any | null> }>();
let source: EventSource | null = null;
let live = false;

function announce(username: string) {
  window.dispatchEvent(new CustomEvent(PROFILE_CHANGED, { detail: { username } }));
}

function listen() {
  if (source || typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  source = new EventSource(`${getApiBaseUrl()}/api/v1/events`);
  source.onopen = () => {
    // anything that changed while the connection was down was missed, so start from fresh copies
    entries.clear();
    live = true;
  };
  source.onerror = () => { live = false; };
  source.onmessage = (e) => {
    try {
      const m = JSON.parse(e.data);
      if (m.type === 'profile' && m.username) {
        entries.delete(String(m.username).toLowerCase());
        announce(m.username);
      }
    } catch { /* ignore a malformed notice */ }
  };
  // a hidden tab keeps no connection open; it starts again when the tab is shown
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { source?.close(); source = null; live = false; }
    else listen();
  });
}

/** The public profile record for a user, or null if it does not exist. Near-simultaneous callers share one request. */
export function fetchProfile(username: string, opts: { fresh?: boolean } = {}): Promise<any | null> {
  listen();
  const key = username.toLowerCase();
  const hit = entries.get(key);
  if (hit && !opts.fresh && Date.now() - hit.at < (live ? LIVE_TTL_MS : OFFLINE_TTL_MS)) return hit.promise;
  const promise = fetch(`${getApiBaseUrl()}/api/v1/users/${encodeURIComponent(username)}`, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  entries.set(key, { at: Date.now(), promise });
  // a failure must not be remembered
  promise.then((d) => { if (d === null && entries.get(key)?.promise === promise) entries.delete(key); });
  return promise;
}

/** Drop what is remembered (after the player edits their own profile) and tell the open page. */
export const forgetProfile = (username: string) => {
  entries.delete(username.toLowerCase());
  if (typeof window !== 'undefined') announce(username);
};
