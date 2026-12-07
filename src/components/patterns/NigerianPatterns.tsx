import React from 'react';

interface DividerProps {
  variant?: 'ankara' | 'adire' | 'danfo';
  className?: string;
}

/**
 * Thin Nigerian textile & street-signage SVG strip dividers (<2KB each).
 * Used strictly as section dividers and thin borders—never as full backgrounds.
 */
export const NigerianDivider: React.FC<DividerProps> = ({
  variant = 'ankara',
  className = '',
}) => {
  if (variant === 'adire') {
    return (
      <div
        className={`w-full overflow-hidden select-none ${className}`}
        aria-hidden="true"
      >
        <svg
          className="w-full h-3.5 block"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="adire-strip-pattern"
              x="0"
              y="0"
              width="48"
              height="14"
              patternUnits="userSpaceOnUse"
            >
              <rect width="48" height="14" fill="#008751" />
              <path
                d="M0 7 L8 2 L16 7 L8 12 Z M24 7 L32 2 L40 7 L32 12 Z"
                fill="none"
                stroke="#F7F3EA"
                strokeWidth="1.5"
              />
              <circle cx="8" cy="7" r="1.7" fill="#FFC20E" />
              <circle cx="20" cy="7" r="1.3" fill="#F7F3EA" />
              <circle cx="32" cy="7" r="1.7" fill="#FFC20E" />
              <circle cx="44" cy="7" r="1.3" fill="#F7F3EA" />
            </pattern>
          </defs>
          <rect width="100%" height="14" fill="url(#adire-strip-pattern)" />
        </svg>
      </div>
    );
  }

  if (variant === 'danfo') {
    return (
      <div
        className={`w-full overflow-hidden select-none border-y-2 border-ink dark:border-paper/80 ${className}`}
        aria-hidden="true"
      >
        <svg
          className="w-full h-3 block"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="danfo-stripe-pattern"
              x="0"
              y="0"
              width="36"
              height="12"
              patternUnits="userSpaceOnUse"
            >
              <rect width="36" height="12" fill="#FFC20E" />
              <polygon points="0,12 10,0 20,0 10,12" fill="#121212" />
            </pattern>
          </defs>
          <rect width="100%" height="12" fill="url(#danfo-stripe-pattern)" />
        </svg>
      </div>
    );
  }

  // Default: Ankara geometric strip (green, danfo yellow, ink, warm paper)
  return (
    <div
      className={`w-full overflow-hidden select-none border-y border-ink/80 dark:border-paper/50 ${className}`}
      aria-hidden="true"
    >
      <svg
        className="w-full h-3.5 block"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="ankara-strip-pattern"
            x="0"
            y="0"
            width="44"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            <rect width="44" height="14" fill="#121212" />
            <polygon points="0,14 11,1 22,14" fill="#008751" />
            <polygon points="22,14 33,1 44,14" fill="#FFC20E" />
            <polygon points="11,1 22,14 33,1" fill="#F7F3EA" opacity="0.92" />
            <circle cx="22" cy="5.5" r="2" fill="#D62828" />
          </pattern>
        </defs>
        <rect width="100%" height="14" fill="url(#ankara-strip-pattern)" />
      </svg>
    </div>
  );
};

/** Small masking-tape strip pinned at the top of a notice-board card */
export const NoticePinAccent: React.FC<{ variant: 'tape' | 'pin' }> = ({ variant }) => {
  if (variant === 'pin') {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 left-6 flex items-center justify-center"
      >
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
          <circle cx="11" cy="11" r="8" fill="#D62828" stroke="#121212" strokeWidth="2.2" />
          <circle cx="8.5" cy="8.5" r="2" fill="#F7F3EA" />
        </svg>
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -top-3 left-5 h-5 w-16 -rotate-2 border border-ink/40 bg-tape/95 dark:border-paper/40 dark:bg-tape-dark/95"
    />
  );
};
