import React, { useId } from 'react';
import { cn } from '@/lib/utils';

const BUBBLE_PATH =
  'M20 11 H44 C49.5 11 54 15.5 54 21 V35 C54 40.5 49.5 45 44 45 H27 L14 54.5 C12.8 55.4 11.2 54.3 11.6 52.8 L14.5 43.2 C11.7 41.3 10 38.3 10 35 V21 C10 15.5 14.5 11 20 11 Z';

const BUBBLE_WITH_DOTS_CUTOUT_PATH =
  `${BUBBLE_PATH} ` +
  'M 18.6 28 a 3.4 3.4 0 1 0 6.8 0 a 3.4 3.4 0 1 0 -6.8 0 ' +
  'M 28.6 28 a 3.4 3.4 0 1 0 6.8 0 a 3.4 3.4 0 1 0 -6.8 0 ' +
  'M 38.6 28 a 3.4 3.4 0 1 0 6.8 0 a 3.4 3.4 0 1 0 -6.8 0';

export interface PeekMarkProps {
  className?: string;
}

/**
 * Bieu tuong don sac chinh thuc cua Peek (bong bong chat kem 3 cham typing),
 * tu dong theo currentColor de dung linh hoat o cac nut/badge nho.
 */
export const PeekMark: React.FC<PeekMarkProps> = ({ className }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={cn('h-4 w-4 shrink-0', className)}
  >
    <path
      d={BUBBLE_WITH_DOTS_CUTOUT_PATH}
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
    />
  </svg>
);

export interface PeekLogoBadgeProps {
  size?: number;
  className?: string;
}

/**
 * Logo thuong hieu Peek day du mau sac, dong bo 100% voi icon desktop Peek.exe:
 * nen squircle toi, vien prism da sac va bong bong chat 3 cham trang.
 */
export const PeekLogoBadge: React.FC<PeekLogoBadgeProps> = ({
  size = 48,
  className,
}) => {
  const uid = useId().replace(/:/g, '');
  const rimId = `peek-rim-${uid}`;
  const fillId = `peek-fill-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label="Logo Peek"
      className={cn('shrink-0 select-none', className)}
    >
      <defs>
        <linearGradient id={rimId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent-from, #6366f1)" />
          <stop offset="50%" stopColor="var(--accent-via, #06b6d4)" />
          <stop offset="100%" stopColor="var(--accent-to, #ec4899)" />
        </linearGradient>
        <linearGradient id={fillId} x1="10" y1="11" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--accent-from, #6366f1)" />
          <stop offset="52%" stopColor="var(--accent-via, #06b6d4)" />
          <stop offset="100%" stopColor="var(--accent-to, #ec4899)" />
        </linearGradient>
      </defs>

      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="16"
        fill="#0B1021"
        stroke={`url(#${rimId})`}
        strokeWidth="2.2"
      />

      <g transform="translate(8, 8) scale(0.75)">
        <path d={BUBBLE_PATH} fill={`url(#${fillId})`} />
        <circle cx="22" cy="28" r="3.4" fill="#FFFFFF" />
        <circle cx="32" cy="28" r="3.4" fill="#FFFFFF" />
        <circle cx="42" cy="28" r="3.4" fill="#FFFFFF" />
      </g>
    </svg>
  );
};
