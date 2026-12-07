import React from 'react';

export interface IconProps {
  className?: string;
  size?: number;
  title?: string;
}

const baseProps = (size: number, className: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
});

/** Hand-drawn chunky thumbs-up reaction icon */
export const ThumbUpIcon: React.FC<IconProps & { filled?: boolean }> = ({
  className = '',
  size = 20,
  title,
  filled = false,
}) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path
      d="M7.2 10.6L10.8 3.8C11.4 2.7 13.1 3.1 13.1 4.4V8.8H18.4C19.8 8.8 20.8 10.1 20.4 11.5L18.8 17.9C18.5 19.2 17.3 20.1 16 20.1H7.2V10.6Z"
      fill={filled ? 'currentColor' : 'none'}
    />
    <path d="M3.4 10.5H7.1V20.2H3.6C3.2 20.2 3 19.8 3 19.3V11.1C3 10.7 3.2 10.5 3.4 10.5Z" />
  </svg>
);

/** Speech-bubble comment icon with hand-painted corner */
export const CommentIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M4.2 5.4C4.2 4.6 4.9 4 5.8 4H18.5C19.4 4 20.1 4.7 20 5.6L19.7 14.9C19.7 15.7 19 16.4 18.1 16.4H10.1L5.4 20.2L5.7 16.4H4.9C4.4 16.4 4 15.9 4 15.3L4.2 5.4Z" />
    <path d="M8.3 9.2H15.6" />
    <path d="M8.4 12.6H13.1" />
  </svg>
);

/** Warning flag / report sign icon */
export const ReportIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M5.5 3.5V20.8" />
    <path d="M5.7 4.4H18.6L16.2 9.1L18.9 13.7H5.7" />
  </svg>
);

/** Hand-drawn microphone for voice notes */
export const MicIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M9.1 6.3C9.1 4.5 10.4 3.2 12 3.2C13.7 3.2 14.9 4.5 14.9 6.3V11.6C14.9 13.4 13.6 14.7 12 14.7C10.3 14.7 9.1 13.4 9.1 11.6V6.3Z" />
    <path d="M5.7 11.4C5.8 14.9 8.5 17.5 12 17.5C15.5 17.5 18.2 14.8 18.3 11.3" />
    <path d="M12 17.7V21" />
    <path d="M8.6 21H15.5" />
  </svg>
);

/** Camera / photo frame icon */
export const PhotoIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M3.6 6.2L20.4 5.9L20.1 18.4L3.8 18.6L3.6 6.2Z" />
    <path d="M4.2 16.2L9.1 11.4L13.2 15.2L15.9 12.6L19.8 16.4" />
    <circle cx="15.3" cy="9.4" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

/** Street sign location pin icon */
export const LocationPinIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M12 20.7C12 20.7 5.6 14.7 5.6 9.9C5.6 6.2 8.4 3.4 12.1 3.4C15.7 3.4 18.5 6.3 18.4 10C18.3 14.7 12 20.7 12 20.7Z" />
    <circle cx="12" cy="9.7" r="2.2" />
  </svg>
);

/** Nigerian Naira symbol (₦) */
export const NairaIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M6.4 19.6V4.4L17.6 19.6V4.4" />
    <path d="M3.6 10.1H20.4" />
    <path d="M3.6 14.1H20.4" />
  </svg>
);

/** Share / pass-the-word arrow icon */
export const ShareIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M14.3 4.3L19.8 9.6L14.3 14.8" />
    <path d="M19.4 9.6H10.8C6.7 9.6 4.4 12.2 4.3 16.4V19.2" />
  </svg>
);

/** Speaker playing audio icon */
export const VolumeOnIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M4.2 9.2H8.1L13.5 4.8V19.2L8.1 14.8H4.2V9.2Z" />
    <path d="M16.8 8.6C18.1 10.2 18.1 13.8 16.8 15.4" />
    <path d="M19.4 6.2C21.4 9.1 21.4 14.9 19.4 17.8" />
  </svg>
);

/** Speaker muted icon */
export const VolumeMuteIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M4.2 9.2H8.1L13.5 4.8V19.2L8.1 14.8H4.2V9.2Z" />
    <path d="M16.5 9.1L20.8 14.9" />
    <path d="M20.8 9.1L16.5 14.9" />
  </svg>
);

/** Play triangle icon */
export const PlayIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M6.4 4.8L18.9 12L6.4 19.2V4.8Z" fill="currentColor" />
  </svg>
);

/** Pause bars icon */
export const PauseIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M7.5 5.2V18.8" strokeWidth={3.4} />
    <path d="M16.5 5.2V18.8" strokeWidth={3.4} />
  </svg>
);

/** Replay circular arrow icon */
export const ReplayIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M5.1 9.5C6.1 6.1 9.3 3.9 12.9 4.3C16.9 4.7 19.9 8.2 19.5 12.3C19.1 16.3 15.6 19.3 11.5 18.9C8.6 18.6 6.2 16.7 5.2 14.1" />
    <path d="M4.4 5.2L5 9.8L9.6 9.2" />
  </svg>
);

/** Back arrow icon */
export const BackIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M19.2 12H5.1" />
    <path d="M10.8 6.2L4.9 12L10.9 17.9" />
  </svg>
);

/** Close X mark icon */
export const CloseIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M5.6 5.4L18.6 18.4" />
    <path d="M18.4 5.6L5.4 18.6" />
  </svg>
);

/** Filter funnel / street-board filter sliders icon */
export const FilterIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M3.8 6.8H20.2" />
    <path d="M6.8 12.1H17.2" />
    <path d="M10.1 17.4H13.9" />
  </svg>
);

/** Checkmark stamp icon */
export const CheckIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M4.6 12.7L9.4 17.5L19.4 6.6" />
  </svg>
);

/** Pen / Write notice icon */
export const PenNoticeIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M4.2 19.6L8.4 18.5L18.8 8.1L15.7 5L5.3 15.4L4.2 19.6Z" />
    <path d="M13.6 7.1L16.7 10.2" />
  </svg>
);

/** Sun / Moon theme toggle icons */
export const SunIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3.2V5.3M12 18.7V20.8M3.2 12H5.3M18.7 12H20.8M5.8 5.8L7.3 7.3M16.7 16.7L18.2 18.2M18.2 5.8L16.7 7.3M7.3 16.7L5.8 18.2" />
  </svg>
);

export const MoonIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M18.8 14.7C17.6 15.2 16.3 15.4 14.9 15.1C11.4 14.4 9.1 11 9.8 7.5C10 6.3 10.6 5.2 11.4 4.3C7.4 4.6 4.3 8 4.3 12.1C4.3 16.4 7.8 19.8 12.1 19.8C15.1 19.8 17.7 17.8 18.8 14.7Z" />
  </svg>
);

/** Trash / Delete own post icon */
export const TrashIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M4.6 6.8H19.4" />
    <path d="M9.1 6.6V4.4H14.9V6.6" />
    <path d="M6.4 7L7.3 19.5H16.7L17.6 7" />
    <path d="M10.1 10.6V16.2M13.9 10.6V16.2" />
  </svg>
);

/** Shield / Anonymity padlock icon */
export const ShieldAnonIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M12 3.4L19 6.2V11.6C19 15.9 15.9 19.4 12 20.8C8.1 19.4 5 15.9 5 11.6V6.2L12 3.4Z" />
    <path d="M9.2 11.9L11.2 13.9L15.1 9.7" />
  </svg>
);

/** Stop square icon for voice recorder */
export const StopIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
  </svg>
);

/**
 * Brand "X" Emblem: Left and right index fingers (next to the thumb on each hand)
 * crossing each other diagonally to form an unmistakable X ("No Go Area").
 */
export const CrossedFingersXIcon: React.FC<
  IconProps & {
    /** Use "ink" when placed on fixed bright surfaces (Danfo yellow / Nigeria green) */
    outlineTone?: 'adaptive' | 'ink';
  }
> = ({ className = '', size = 24, title, outlineTone = 'adaptive' }) => {
  const strokeClass =
    outlineTone === 'ink' ? 'stroke-ink' : 'stroke-ink dark:stroke-paper';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={`inline-block shrink-0 ${strokeClass} ${className}`}
      aria-hidden={!title}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}

      {/* Back Hand (Left Hand: index finger points up-right ↗) */}
      <g strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {/* Curled middle/ring/pinky fist */}
        <path
          d="M7.6 18.0 L4.9 20.7 C4.1 21.6 4.0 23.2 4.8 24.4 L6.9 26.9 C7.9 27.9 9.7 28.0 10.9 27.0 L13.4 24.4 L10.7 20.7 Z"
          fill="#A96032"
        />
        {/* Extended left index finger forming / leg of X */}
        <path
          d="M7.75 17.85 L21.85 3.75 A2.05 2.05 0 0 1 24.75 6.65 L10.65 20.75 Z"
          fill="#BA6D3C"
        />
        {/* Tucked thumb beside index finger */}
        <path
          d="M10.4 19.6 L13.4 19.1 C14.5 19.0 15.1 20.1 14.5 21.1 L12.9 23.2 C12.2 24.0 10.9 23.9 10.2 23.0 L9.4 21.6 Z"
          fill="#BA6D3C"
        />
        {/* Curled finger creases */}
        <path d="M6.4 22.8 L8.5 20.8" strokeWidth="1.4" />
        <path d="M8.1 24.9 L10.2 22.8" strokeWidth="1.4" />
      </g>

      {/* Front Hand (Right Hand mirrored: index finger points up-left ↖ crossing over left) */}
      <g
        transform="translate(32, 0) scale(-1, 1)"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Curled middle/ring/pinky fist */}
        <path
          d="M7.6 18.0 L4.9 20.7 C4.1 21.6 4.0 23.2 4.8 24.4 L6.9 26.9 C7.9 27.9 9.7 28.0 10.9 27.0 L13.4 24.4 L10.7 20.7 Z"
          fill="#BA6D3C"
        />
        {/* Extended right index finger forming \ leg of X */}
        <path
          d="M7.75 17.85 L21.85 3.75 A2.05 2.05 0 0 1 24.75 6.65 L10.65 20.75 Z"
          fill="#CE7E49"
        />
        {/* Tucked thumb beside index finger */}
        <path
          d="M10.4 19.6 L13.4 19.1 C14.5 19.0 15.1 20.1 14.5 21.1 L12.9 23.2 C12.2 24.0 10.9 23.9 10.2 23.0 L9.4 21.6 Z"
          fill="#CE7E49"
        />
        {/* Curled finger creases */}
        <path d="M6.4 22.8 L8.5 20.8" strokeWidth="1.4" />
        <path d="M8.1 24.9 L10.2 22.8" strokeWidth="1.4" />
      </g>
    </svg>
  );
};

/** Inline lockup rendering "NO GO AREA" + crossed-index-fingers X emblem */
export const NoGoAreaMark: React.FC<{
  iconSize?: number;
  className?: string;
  outlineTone?: 'adaptive' | 'ink';
}> = ({ iconSize = 22, className = '', outlineTone = 'adaptive' }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
    <span>NO GO AREA</span>
    <CrossedFingersXIcon size={iconSize} outlineTone={outlineTone} />
    <span className="sr-only">X</span>
  </span>
);

/** Chunky hand-drawn magnifying glass for workplace search */
export const SearchIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <circle cx="10.8" cy="10.8" r="6.4" />
    <path d="M15.6 15.6L20.4 20.4" />
  </svg>
);

/** Chunky hand-drawn 3-bar hamburger menu icon */
export const MenuIcon: React.FC<IconProps> = ({ className = '', size = 20, title }) => (
  <svg {...baseProps(size, className)} aria-hidden={!title} role={title ? 'img' : undefined}>
    {title && <title>{title}</title>}
    <path d="M4 6.5H20" />
    <path d="M4 12H20" />
    <path d="M4 17.5H20" />
  </svg>
);
