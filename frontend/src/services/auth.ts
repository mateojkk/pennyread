import { KEYWAY_APP_ID } from '../config/keyway';
import type { AuthSession } from '../types/models';
import { getSavedDisplayName, saveDisplayName, validateDisplayName } from '../utils/identity';
import { AppError } from './errors';
import { getKeyWayRuntime } from './keywayBridge';

const SESSION_KEY = 'pennyread.session.v1';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KEYWAY_API_BASE = 'https://api.ckbkeyway.dev/api/v1/keyway';

type AuthListener = (session: AuthSession | null) => void;
const listeners = new Set<AuthListener>();

let pendingChallenge: { email: string; challengeId: string } | null = null;

function notify(session: AuthSession | null) {
  listeners.forEach((fn) => fn(session));
}

function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (typeof parsed.email === 'string' && typeof parsed.accountAddress === 'string') {
      const savedName = getSavedDisplayName(parsed.email);
      return {
        email: parsed.email,
        displayName: savedName || parsed.displayName || parsed.email.split('@')[0],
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

async function postKeyWayAuth<T>(path: string, body: Record<string, unknown>): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new AppError('OFFLINE');
  }

  let res: Response;
  try {
    res = await fetch(`${KEYWAY_API_BASE}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-KeyWay-App-Id': KEYWAY_APP_ID,
      },
      body: JSON.stringify(body),
    });
  } catch {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new AppError('OFFLINE');
    }
    throw new AppError(
      'NETWORK_ERROR',
      undefined,
      'We couldn’t reach the sign-in service. Check your connection and try again.',
    );
  }

  let payload: { error?: string } & Record<string, unknown> = {};
  try {
    payload = (await res.json()) as { error?: string } & Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!res.ok) {
    if (res.status === 429) {
      throw new AppError('RATE_LIMITED', 429, 'Too many code requests. Wait a moment and try again.');
    }
    if (res.status === 403) {
      throw new AppError(
        'UNAUTHENTICATED',
        403,
        'Sign-in is not enabled for this site address yet. Check the allowed origin settings.',
      );
    }
    const rawMsg = typeof payload.error === 'string' ? payload.error.trim() : '';
    const safeMsg =
      rawMsg && !/\b(ckb|fiber|wallet|channel|keyway|token|blockchain|crypto)\b/i.test(rawMsg)
        ? rawMsg
        : 'We couldn’t verify that code. Try again.';
    throw new AppError('INVALID_INPUT', res.status, safeMsg);
  }

  return payload as T;
}

/**
 * Thin authentication module wired to KeyWay's email-code sign-in API.
 */
export const auth = {
  getSession(): AuthSession | null {
    return readStoredSession();
  },

  /**
   * Syncs a live KeyWay authenticated session into the app's auth state.
   * Returns the synced AuthSession (or null if unavailable).
   */
  syncExternalSession(input: { email: string; accountAddress?: string }): AuthSession | null {
    const prev = readStoredSession();
    const raw = input.email.trim().toLowerCase();
    let email = EMAIL_PATTERN.test(raw) ? raw : prev?.email ?? '';

    if (!email && raw) {
      const safeLocal = raw.replace(/[^a-z0-9._-]/g, '').slice(0, 48) || 'reader';
      email = `${safeLocal}@users.pennyread.app`;
    }
    if (!email) return null;

    const nextAddress = input.accountAddress || prev?.accountAddress || deriveAccountAddress(email);
    const nextDisplayName = getSavedDisplayName(email) || displayNameFromEmail(email);

    if (
      prev &&
      prev.email === email &&
      prev.accountAddress === nextAddress &&
      prev.displayName === nextDisplayName
    ) {
      return prev;
    }

    const session: AuthSession = {
      email,
      displayName: nextDisplayName,
      accountAddress: nextAddress,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    notify(session);
    return session;
  },

  /**
   * Opens KeyWay's built-in sign-in modal when needed.
   */
  openProviderSignIn(): boolean {
    const rt = getKeyWayRuntime();
    if (rt && rt.ready) {
      rt.login();
      return true;
    }
    return false;
  },

  /**
   * Sends a real 6-digit one-time sign-in code to the user's email via KeyWay.
   */
  async requestLoginCode(emailRaw: string): Promise<{ normalizedEmail: string }> {
    const email = emailRaw.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email) || email.length > 200) {
      throw new AppError('INVALID_INPUT', 400, 'Enter a valid email address.');
    }

    const res = await postKeyWayAuth<{ challengeId: string }>('/auth/send-code', { email });
    if (!res.challengeId) {
      throw new AppError('INTERNAL', 500, 'We couldn’t send the code right now. Try again.');
    }
    pendingChallenge = { email, challengeId: res.challengeId };
    return { normalizedEmail: email };
  },

  /**
   * Verifies the 6-digit email code via KeyWay and signs the user in.
   */
  async verifyLoginCode(emailRaw: string, codeRaw: string): Promise<AuthSession> {
    const email = emailRaw.trim().toLowerCase();
    const code = codeRaw.replace(/\s+/g, '');
    if (!EMAIL_PATTERN.test(email)) {
      throw new AppError('INVALID_INPUT', 400, 'Enter a valid email address.');
    }
    if (!/^\d{6}$/.test(code)) {
      throw new AppError('INVALID_INPUT', 400, 'Enter the 6-digit code from your email.');
    }
    if (!pendingChallenge || pendingChallenge.email !== email) {
      throw new AppError('INVALID_INPUT', 400, 'Your code expired. Request a new code to continue.');
    }

    await postKeyWayAuth<{
      sessionToken: string;
      user: { id: string };
      expiresAt: string;
    }>('/auth/verify-code', {
      challengeId: pendingChallenge.challengeId,
      code,
    });

    pendingChallenge = null;
    const rt = getKeyWayRuntime();
    const session: AuthSession = {
      email,
      displayName: getSavedDisplayName(email) || displayNameFromEmail(email),
      accountAddress: rt?.address || deriveAccountAddress(email),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    notify(session);
    return session;
  },

  updateDisplayName(rawName: string): AuthSession {
    const current = readStoredSession();
    if (!current) {
      throw new AppError('UNAUTHENTICATED', 401);
    }
    const problem = validateDisplayName(rawName);
    if (problem) {
      throw new AppError('INVALID_INPUT', 400, problem);
    }
    const clean = rawName.trim();
    saveDisplayName(current.email, clean);
    const next: AuthSession = {
      ...current,
      displayName: clean,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    notify(next);
    return next;
  },

  async signOut(): Promise<void> {
    pendingChallenge = null;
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
