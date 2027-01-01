import React, { useId } from 'react';

/**
 * Lightweight 4-Color Gemini Sparkle Brand Icon (React counterpart to GeminiIcon.astro).
 */
export default function GeminiIcon({
  className = 'w-6 h-6',
  size,
  ariaLabel = 'Google Gemini',
  ariaHidden = false,
}) {
  const rawId = useId();
  const gradId = `gm-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      className={`shrink-0 ${className}`}
      width={size}
      height={size}
      viewBox="0 0 65 65"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={ariaHidden ? undefined : 'img'}
      aria-label={ariaHidden ? undefined : ariaLabel}
      aria-hidden={ariaHidden ? 'true' : undefined}
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="6" x2="59" y2="59" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EA4335" />
          <stop offset="33%" stopColor="#FBBC04" />
          <stop offset="66%" stopColor="#34A853" />
          <stop offset="100%" stopColor="#4285F4" />
        </linearGradient>
      </defs>
      <path
        d="M32.45 0c.68 0 1.27.46 1.44 1.13 1.46 5.79 4.58 11.4 9.36 16.18 4.78 4.78 10.39 7.9 16.18 9.36.66.17 1.13.76 1.13 1.44s-.47 1.27-1.13 1.44c-5.79 1.46-11.4 4.58-16.18 9.36-4.78 4.78-7.9 10.39-9.36 16.18-.17.66-.76 1.13-1.44 1.13s-1.27-.47-1.44-1.13c-1.46-5.79-4.58-11.4-9.36-16.18-4.78-4.78-10.39-7.9-16.18-9.36-.66-.17-1.13-.76-1.13-1.44s.47-1.27 1.13-1.44c5.79-1.46 11.4-4.58 16.18-9.36 4.78-4.78 7.9-10.39 9.36-16.18C31.18.46 31.77 0 32.45 0Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}
