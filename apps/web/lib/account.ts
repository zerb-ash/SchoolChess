// Everything saved in the browser is kept per account, so two people sharing a computer do not mix.
const USER_KEY = 'schoolchess_authenticated_user_v1';

export function accountId(): string {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null')?.id ?? ''; } catch { return ''; }
}

/** The storage key for the signed-in player. Progress made while signed out moves to the first account. */
export function scopedKey(base: string): string {
  const id = accountId();
  if (!id) return base;
  const key = `${base}:${id}`;
  const guest = localStorage.getItem(base);
  if (guest !== null && localStorage.getItem(key) === null) {
    localStorage.setItem(key, guest);
    localStorage.removeItem(base);
  }
  return key;
}
