const DISPLAY_NAME_PREFIX = 'pennyread.displayName.v1:';
const AVATAR_VARIANT_PREFIX = 'pennyread.avatarVariant.v1:';
const BIO_PREFIX = 'pennyread.bio.v1:';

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
  } catch {
    // Private mode fallback
  }
  emitChange();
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
