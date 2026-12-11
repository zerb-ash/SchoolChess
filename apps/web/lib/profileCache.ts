// One shared request per profile. The navbar, the page, accomplishments and the game screen all ask for the same
// player at once; without this each of them downloads the full ~50 kB record separately.
import { getApiBaseUrl } from './config';

const TTL_MS = 15_000;
const entries = new Map<string, { at: number; promise: Promise<any | null> }>();

/** The public profile record for a user, or null if it does not exist. Concurrent and near-simultaneous callers share one request. */
export function fetchProfile(username: string, opts: { fresh?: boolean } = {}): Promise<any | null> {
  const key = username.toLowerCase();
  const hit = entries.get(key);
  if (hit && !opts.fresh && Date.now() - hit.at < TTL_MS) return hit.promise;
  const promise = fetch(`${getApiBaseUrl()}/api/v1/users/${encodeURIComponent(username)}`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  entries.set(key, { at: Date.now(), promise });
  // a failure must not be remembered
  promise.then((d) => { if (d === null && entries.get(key)?.promise === promise) entries.delete(key); });
  return promise;
}

/** Drop what is remembered (after the player edits their own profile). */
export const forgetProfile = (username: string) => { entries.delete(username.toLowerCase()); };
