import { useId } from 'react';

export function BrandLogo({
  size = 28,
  variant = 'color',
}: {
  size?: number;
  variant?: 'color' | 'onBlue';
}) {
  const uid = useId().replace(/:/g, '');
  const leftId = `prLeft-${uid}`;
  const rightId = `prRight-${uid}`;
  const dotId = `prDot-${uid}`;

  if (variant === 'onBlue') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ flexShrink: 0, display: 'block' }}
      >
        <path
          d="M4 7.5C4 6.12 5.12 5 6.5 5H13.5C14.88 5 16 6.12 16 7.5V26.5C16 25.12 14.88 24 13.5 24H6.5C5.12 24 4 22.88 4 21.5V7.5Z"
          fill="#FFFFFF"
        />
        <path
          d="M7.5 10.5H12.5M7.5 14.5H11.5"
          stroke="#1B48E8"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M16 7.5C16 6.12 17.12 5 18.5 5H25.5C26.88 5 28 6.12 28 7.5V21.5C28 22.88 26.88 24 25.5 24H18.5C17.12 24 16 25.12 16 26.5V7.5Z"
          fill="rgba(255,255,255,0.18)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        <circle cx="22" cy="14" r="3" fill="#F9A8D4" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id={leftId} x1="3" y1="5" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2A5BF0" />
          <stop offset="100%" stopColor="#12319E" />
        </linearGradient>
        <linearGradient id={rightId} x1="16" y1="5" x2="29" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#1B48E8" />
        </linearGradient>
        <linearGradient id={dotId} x1="19" y1="11" x2="25" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F9A8D4" />
          <stop offset="100%" stopColor="#F472B6" />
        </linearGradient>
      </defs>

      <path
        d="M4 7.5C4 6.12 5.12 5 6.5 5H13.5C14.88 5 16 6.12 16 7.5V26.5C16 25.12 14.88 24 13.5 24H6.5C5.12 24 4 22.88 4 21.5V7.5Z"
        fill={`url(#${leftId})`}
      />
      <path
        d="M7.5 10.5H12.5M7.5 14.5H11.5"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M16 7.5C16 6.12 17.12 5 18.5 5H25.5C26.88 5 28 6.12 28 7.5V21.5C28 22.88 26.88 24 25.5 24H18.5C17.12 24 16 25.12 16 26.5V7.5Z"
        fill={`url(#${rightId})`}
        fillOpacity="0.22"
        stroke={`url(#${rightId})`}
        strokeWidth="2"
      />
      <circle cx="22" cy="14" r="3" fill={`url(#${dotId})`} />
    </svg>
  );
}
