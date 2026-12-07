import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from '../storage.js';

export interface SessionData {
  userId: string;
  username: string;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

// Only hashes are stored, so a copy of the sessions file cannot be used to sign in.
const digest = (token: string) => 'h:' + crypto.createHash('sha256').update(token).digest('hex');

export class SessionStore {
  private sessions = new Map<string, SessionData>();
  private filePath: string;

  constructor(filePath?: string) {
    this.filePath =
      filePath ||
      process.env.SESSIONS_FILE_PATH ||
      path.resolve(process.cwd(), 'data', 'schoolchess_sessions.json');
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (this.filePath === ':memory:') return;
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        const now = Date.now();
        for (const [token, session] of Object.entries(parsed)) {
          const s = session as SessionData;
          if (s && s.expiresAt > now) {
            this.sessions.set(token.startsWith('h:') ? token : digest(token), s);
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  private saveToDisk(): void {
    if (this.filePath === ':memory:') return;
    try {
      writeFileAtomic(this.filePath, JSON.stringify(Object.fromEntries(this.sessions.entries())));
    } catch {
      // Ignore
    }
  }

  public createSession(userId: string, username: string): string {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    this.sessions.set(digest(rawToken), {
      userId,
      username,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    });
    this.saveToDisk();
    return rawToken;
  }

  public getSession(token: string): SessionData | null {
    const session = this.sessions.get(digest(token));
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(digest(token));
      this.saveToDisk();
      return null;
    }
    return session;
  }

  /** Signs a user out everywhere except the session doing the asking. */
  public revokeOthers(userId: string, keepToken: string): void {
    const keep = digest(keepToken);
    for (const [key, s] of this.sessions) if (s.userId === userId && key !== keep) this.sessions.delete(key);
    this.saveToDisk();
  }

  public revokeSession(token: string): void {
    this.sessions.delete(digest(token));
    this.saveToDisk();
  }
}

export const sessionStore = new SessionStore();
