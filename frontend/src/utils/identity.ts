import { api, type ProfileUpdate, type UserProfile } from '../services/api';

const DISPLAY_NAME_PREFIX = 'pennyread.displayName.v1:';
const AVATAR_VARIANT_PREFIX = 'pennyread.avatarVariant.v1:';
const BIO_PREFIX = 'pennyread.bio.v1:';
const USERNAME_PREFIX = 'pennyread.username.v1:';

const AUTHOR_BIOS: Record<string, string> = {
  'maya collins':
    'Economics tutor and writer focusing on macroeconomics, monetary policy, and clear exam study guides.',
  'daniel ortiz':
    'Essayist writing on digital publishing, independent writing craft, and calmer reading on the web.',
};

type IdentityListener = () => void;
const listeners = new Set<IdentityListener>();

function emitChange() {
  listeners.forEach((fn) => fn());
}

/** Stable FNV-1a hash of a seed string. */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function getSavedDisplayName(email: string): string {
  if (!email) return '';
  try {
    return (window.localStorage.getItem(`${DISPLAY_NAME_PREFIX}${email.toLowerCase()}`) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveDisplayName(email: string, name: string): void {
  if (!email) return;
  try {
    window.localStorage.setItem(`${DISPLAY_NAME_PREFIX}${email.toLowerCase()}`, name.trim());
  void api.updateProfile({ displayName: name.trim() }).then((p) => cacheProfile(email, p)).catch(() => undefined);
  } catch {
    // Private mode fallback
  }
  emitChange();
}

function cacheProfile(email: string, profile: UserProfile): void {
  try {
    const key = email.toLowerCase();
    window.localStorage.setItem(`${DISPLAY_NAME_PREFIX}${key}`, profile.displayName);
    window.localStorage.setItem(`${BIO_PREFIX}${key}`, profile.bio ?? '');
    if (profile.username) window.localStorage.setItem(`${USERNAME_PREFIX}${key}`, profile.username);
    else window.localStorage.removeItem(`${USERNAME_PREFIX}${key}`);
  } catch { /* Private mode fallback */ }
  emitChange();
}

/** Fetch the server profile and cache it locally; keeps local values offline. */
export async function hydrateProfile(email: string): Promise<UserProfile | null> {
  if (!email) return null;
  try {
    const profile = await api.getProfile();
    if (profile.email.toLowerCase() !== email.toLowerCase()) return null;
    cacheProfile(email, profile);
    return profile;
  } catch { return null; }
}

/** Save profile fields to the API (username claims throw when taken/invalid). */
export async function saveProfile(email: string, update: ProfileUpdate): Promise<UserProfile> {
  const profile = await api.updateProfile(update);
  if (email) cacheProfile(email, profile);
  return profile;
}

export function getSavedUsername(email: string): string {
  if (!email) return '';
  try { return (window.localStorage.getItem(`${USERNAME_PREFIX}${email.toLowerCase()}`) ?? '').trim(); } catch { return ''; }
}

export async function saveUsername(email: string, username: string): Promise<UserProfile> {
  return saveProfile(email, { username: username.trim().toLowerCase() });
}

export function validateDisplayName(raw: string): string | null {
  const clean = raw.trim();
  if (clean.length < 2) return 'Use at least 2 characters.';
  if (clean.length > 40) return 'Use at most 40 characters.';
  return null;
}

export function getAvatarVariant(seed: string): number {
  if (!seed) return 0;
  try {
    return Math.max(
      0,
      Number(window.localStorage.getItem(`${AVATAR_VARIANT_PREFIX}${seed.toLowerCase()}`) ?? 0) || 0,
    );
  } catch {
    return 0;
  }
}

export function setAvatarVariant(seed: string, variant: number): void {
  if (!seed) return;
  try {
    window.localStorage.setItem(
      `${AVATAR_VARIANT_PREFIX}${seed.toLowerCase()}`,
      String(Math.max(0, Math.floor(variant))),
    );
  } catch {
    // Private mode fallback
  }
  emitChange();
}

export function bumpAvatarVariant(seed: string): number {
  const next = getAvatarVariant(seed) + 1;
  setAvatarVariant(seed, next);
  return next;
}

export function subscribeIdentity(listener: IdentityListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function authorPath(authorName: string): string {
  return `/author/${encodeURIComponent(authorName.trim())}`;
}

export function getSavedBio(email: string): string {
  if (!email) return '';
  try {
    return (window.localStorage.getItem(`${BIO_PREFIX}${email.toLowerCase()}`) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveBio(email: string, bio: string): void {
  if (!email) return;
  try {
    window.localStorage.setItem(`${BIO_PREFIX}${email.toLowerCase()}`, bio.trim().slice(0, 240));
  void api.updateProfile({ bio: bio.trim().slice(0, 240) }).then((p) => cacheProfile(email, p)).catch(() => undefined);
  } catch {
    // Private mode fallback
  }
  emitChange();
}

export function getPublicAuthorBio(authorName: string, currentUser?: { email: string; displayName: string } | null): string {
  const normalized = authorName.trim().toLowerCase();
  if (currentUser && currentUser.displayName.trim().toLowerCase() === normalized) {
    const mine = getSavedBio(currentUser.email);
    if (mine) return mine;
  }
  return AUTHOR_BIOS[normalized] ?? 'Writer and publisher on Pennyread.';
}
