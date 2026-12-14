import { useEffect, useState } from 'react';

const CACHE_KEY = 'pennyread.usdRate.v1';
const CACHE_TTL_MS = 2 * 60 * 1000;

interface CachedRate {
  usdPerCredit: number;
  fetchedAt: number;
}

let memoryCache: CachedRate | null = null;
let inflight: Promise<number | null> | null = null;

function readCachedRate(): CachedRate | null {
  if (memoryCache) return memoryCache;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedRate>;
    if (
      typeof parsed.usdPerCredit === 'number' &&
      Number.isFinite(parsed.usdPerCredit) &&
      parsed.usdPerCredit > 0 &&
      typeof parsed.fetchedAt === 'number'
    ) {
      memoryCache = {
        usdPerCredit: parsed.usdPerCredit,
        fetchedAt: parsed.fetchedAt,
      };
      return memoryCache;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeCachedRate(usdPerCredit: number): void {
  const entry: CachedRate = { usdPerCredit, fetchedAt: Date.now() };
  memoryCache = entry;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage errors
  }
}

async function fetchFromCoinGecko(): Promise<number | null> {
  const res = await fetch(
    'https://api.coingecko.com/api/v3/simple/price?ids=nervos-network&vs_currencies=usd',
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { 'nervos-network'?: { usd?: unknown } };
  const rate = data?.['nervos-network']?.usd;
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
}

async function fetchFromCoinPaprika(): Promise<number | null> {
  const res = await fetch('https://api.coinpaprika.com/v1/tickers/ckb-nervos-network');
  if (!res.ok) return null;
  const data = (await res.json()) as { quotes?: { USD?: { price?: unknown } } };
  const rate = data?.quotes?.USD?.price;
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * Fetches live USD value per credit (1 credit = 1 base unit), cached for 2 minutes,
 * with automatic fallback between two CORS-enabled public feeds.
 */
export async function getUsdPerCredit(): Promise<number | null> {
  const cached = readCachedRate();
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.usdPerCredit;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return cached?.usdPerCredit ?? null;
  }

  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const cg = await fetchFromCoinGecko().catch(() => null);
      if (cg) {
        writeCachedRate(cg);
        return cg;
      }
      const cp = await fetchFromCoinPaprika().catch(() => null);
      if (cp) {
        writeCachedRate(cp);
        return cp;
      }
      return cached?.usdPerCredit ?? null;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/**
 * React hook returning the live USD value per credit (or null while unavailable).
 */
export function useCreditUsdRate(): number | null {
  const [rate, setRate] = useState<number | null>(() => readCachedRate()?.usdPerCredit ?? null);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void getUsdPerCredit().then((next) => {
        if (active && next !== null) {
          setRate(next);
        }
      });
    };
    refresh();
    const timer = window.setInterval(refresh, CACHE_TTL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return rate;
}

/**
 * Formats a whole-credit count as an approximate USD string (e.g. "$0.00", "≈ $0.0012", "≈ $1.24").
 */
export function formatCreditsAsUsd(credits: number, usdPerCredit: number | null): string | null {
  if (usdPerCredit === null || !Number.isFinite(usdPerCredit) || usdPerCredit <= 0) {
    return null;
  }
  const safeCredits = Math.max(0, Math.floor(Number.isFinite(credits) ? credits : 0));
  if (safeCredits === 0) return '$0.00';

  const usd = safeCredits * usdPerCredit;
  if (usd < 0.01) {
    return `≈ $${usd.toFixed(4)}`;
  }
  return `≈ $${usd.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
