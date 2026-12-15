export const SHANNONS_PER_CREDIT = 100_000_000n;

export const DEFAULT_SECTION_PRICE_CREDITS = 1;
export const DEFAULT_CHAT_LIMIT_CREDITS = 20;
export const LOW_BALANCE_CREDITS = 5;

/**
 * Convert a decimal shannons string (or bigint) into a whole number of credits.
 */
export function shannonsToCredits(shannons: string | bigint | number | null | undefined): number {
  if (shannons === null || shannons === undefined) return 0;
  try {
    const value = typeof shannons === 'bigint' ? shannons : BigInt(String(shannons).trim() || '0');
    return Number(value / SHANNONS_PER_CREDIT);
  } catch {
    return 0;
  }
}

/**
 * Convert whole credits into a decimal shannons string for backend payloads.
 */
export function creditsToShannons(credits: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(credits) ? credits : 0));
  return (BigInt(whole) * SHANNONS_PER_CREDIT).toString();
}

/**
 * Format whole credits with proper singular/plural wording.
 * Always whole numbers, never decimals, never another unit.
 */
export function formatCredits(credits: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(credits) ? credits : 0));
  return `${whole} ${whole === 1 ? 'credit' : 'credits'}`;
}

export function formatShannonsAsCredits(shannons: string | bigint | number | null | undefined): string {
  return formatCredits(shannonsToCredits(shannons));
}

export function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimeOfDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatDayHeading(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfItem = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfItem) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

export function formatFullDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function dayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
