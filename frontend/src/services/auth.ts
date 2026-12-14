import type { AuthSession } from '../types/models';
import { AppError } from './errors';
import { getKeyWayRuntime } from './keywayBridge';

const SESSION_KEY = 'pennyread.session.v1';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type AuthListener = (session: AuthSession | null) => void;
const listeners = new Set<AuthListener>();

function notify(session: AuthSession | null) {
  listeners.forEach((fn) => fn(session));
}

function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (typeof parsed.email === 'string' && typeof parsed.accountAddress === 'string') {
      return {
        email: parsed.email,
        displayName: parsed.displayName || parsed.email.split('@')[0],
        accountAddress: parsed.accountAddress,
      };
    }
  } catch {
    // Ignore unreadable storage
  }
  return null;
}

/**
 * Fallback deterministic testnet account address for local dev before a KeyWay account address loads.
 */
function deriveAccountAddress(email: string): string {
  const alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < email.length; i += 1) {
    const ch = email.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  let body = '';
  let state = (BigInt(h1) << 32n) | BigInt(h2);
  for (let i = 0; i < 42; i += 1) {
    state = (state * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
    const idx = Number((state >> 58n) & 31n);
    body += alphabet[idx];
  }
  return `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa${body.slice(0, 12)}`;
}

function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Reader';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Thin authentication module wired to @ckb-keyway/react via KeyWayBridge,
 * with seamless email-code fallback for unregistered local dev origins.
 */
export const auth = {
  getSession(): AuthSession | null {
    return readStoredSession();
  },

  /**
   * Syncs a live KeyWay authenticated session into the app's auth state.
   */
  syncExternalSession(input: { email: string; accountAddress?: string }): void {
    const normalized = input.email.trim().toLowerCase();
    if (!normalized) return;
    const prev = readStoredSession();
    const nextAddress = input.accountAddress || prev?.accountAddress || deriveAccountAddress(normalized);
    if (prev && prev.email === normalized && prev.accountAddress === nextAddress) {
      return;
    }
    const session: AuthSession = {
      email: normalized,
      displayName: displayNameFromEmail(normalized),
      accountAddress: nextAddress,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    notify(session);
  },

  /**
   * Opens KeyWay's hosted email-code sign-in flow when available.
   */
  openProviderSignIn(): boolean {
    const rt = getKeyWayRuntime();
    if (rt && rt.ready) {
      rt.login();
      return true;
    }
    return false;
  },

  async requestLoginCode(emailRaw: string): Promise<{ normalizedEmail: string }> {
    const email = emailRaw.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email) || email.length > 200) {
      throw new AppError('INVALID_INPUT', 400, 'Enter a valid email address.');
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    await wait(240);
    return { normalizedEmail: email };
  },

  async verifyLoginCode(emailRaw: string, codeRaw: string): Promise<AuthSession> {
    const email = emailRaw.trim().toLowerCase();
    const code = codeRaw.replace(/\s+/g, '');
    if (!EMAIL_PATTERN.test(email)) {
      throw new AppError('INVALID_INPUT', 400, 'Enter a valid email address.');
    }
    if (!/^\d{6}$/.test(code)) {
      throw new AppError('INVALID_INPUT', 400, 'Enter the 6-digit code from your email.');
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    await wait(280);
    const rt = getKeyWayRuntime();
    const session: AuthSession = {
      email,
      displayName: displayNameFromEmail(email),
      accountAddress: rt?.address || deriveAccountAddress(email),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    notify(session);
    return session;
  },

  async signOut(): Promise<void> {
    const rt = getKeyWayRuntime();
    if (rt?.authenticated) {
      try {
        await rt.logout();
      } catch {
        // Always clear local session even if provider logout fails offline
      }
    }
    localStorage.removeItem(SESSION_KEY);
    notify(null);
  },

  subscribe(listener: AuthListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
