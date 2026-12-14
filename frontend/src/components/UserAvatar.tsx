import { useEffect, useState } from 'react';
import { getAvatarVariant, hashSeed, subscribeIdentity } from '../utils/identity';

interface UserAvatarProps {
  seed: string;
  size?: number;
  label?: string;
}

/** Curated color pairs matching Pennyread's editorial palette (vivid ink + soft tint or deep base). */
const COLOR_PAIRS: Array<[bg: string, fg: string]> = [
  ['#E0E9FF', '#1B48E8'], // Royal blue on ice blue
  ['#FCE7F3', '#DB2777'], // Blossom pink on blush
  ['#DBEAFE', '#1D4ED8'], // Cobalt on sky
  ['#EDE9FE', '#6D28D9'], // Violet on lilac
  ['#D1FAE5', '#047857'], // Emerald on mint
  ['#FFEDD5', '#C2410C'], // Coral on peach
  ['#CCFBF1', '#0F766E'], // Teal on seafoam
  ['#FEF3C7', '#B45309'], // Amber on cream
  ['#12319E', '#93C5FD'], // Deep navy with sky blue
  ['#1E1B4B', '#F472B6'], // Deep indigo with blossom pink
  ['#064E3B', '#6EE7B7'], // Forest green with mint
  ['#3B0764', '#C4B5FD'], // Deep plum with lavender
];

/**
 * Deterministic 5x5 mirrored geometric identicon in curated colors,
 * with instant regenerate support via Settings -> Avatar.
 */
export function UserAvatar({ seed, size = 32, label }: UserAvatarProps) {
  const normalized = seed.trim().toLowerCase() || 'pennyread';
  const [variant, setVariant] = useState(() => getAvatarVariant(normalized));

  useEffect(() => {
    setVariant(getAvatarVariant(normalized));
    return subscribeIdentity(() => {
      setVariant(getAvatarVariant(normalized));
    });
  }, [normalized]);

  const hash = hashSeed(`${normalized}#${variant}`);
  const [bg, fg] = COLOR_PAIRS[hash % COLOR_PAIRS.length];

  const cells: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      const bit = (hash >> (x * 5 + y + 4)) & 1;
      if (bit) {
        cells.push({ x, y });
        if (x < 2) cells.push({ x: 4 - x, y });
      }
    }
  }

  return (
    <svg
      className="user-avatar"
      width={size}
      height={size}
      viewBox="0 0 5 5"
      role="img"
      aria-label={label ? `Avatar for ${label}` : 'Account avatar'}
    >
      <rect width="5" height="5" fill={bg} />
      {cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x}
          y={cell.y}
          width="1"
          height="1"
          fill={fg}
        />
      ))}
    </svg>
  );
}
