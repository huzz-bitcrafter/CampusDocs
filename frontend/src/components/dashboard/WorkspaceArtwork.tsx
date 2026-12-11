import type { FeaturedCoverVariant, WorkspaceIconKey } from '../../types/api';

/**
 * Minimalist multi-arc CampusDocs wave/book SVG mark matching the top-left
 * Material 3 brand silhouette from the reference dashboard.
 */
export function CampusDocsWaveMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3.5 19.5C3.5 13.1487 8.64873 8 15 8C20.2467 8 24.5 12.2533 24.5 17.5V19.5"
        stroke="#E3E3E3"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
      <path
        d="M7.5 19.5C7.5 15.3579 10.8579 12 15 12C18.3137 12 21 14.6863 21 18V19.5"
        stroke="#60A5FA"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
      <path
        d="M11.5 19.5C11.5 17.567 13.067 16 15 16C16.3807 16 17.5 17.1193 17.5 18.5V19.5"
        stroke="#93C5FD"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Tactile 32px academic card emblems for the 5-column Recent Workspaces grid.
 * Matches the playful Material editorial icon variety (parchment scroll, satellite dish,
 * rocket, purple matrix notebook, cinema clapper, circuit chip, waveform, sigma book).
 */
export function WorkspaceTactileIcon({
  icon = 'scroll',
  size = 32,
}: {
  icon?: WorkspaceIconKey;
  size?: number;
}) {
  switch (icon) {
    case 'satellite':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path
            d="M11 29H23L19.5 22H14.5L11 29Z"
            fill="#6B7280"
          />
          <path
            d="M10.5 12.5C6.5 16.5 7.5 22.5 12.5 25.5C17.5 28.5 23.5 26.5 26 22L10.5 12.5Z"
            fill="#CBD5E1"
          />
          <path
            d="M11.5 13.2L25.2 21.5C22.5 23.5 17.5 23.5 14 21.2C10.5 19 9.8 15.5 11.5 13.2Z"
            fill="#94A3B8"
          />
          <line x1="18.2" y1="17.5" x2="24" y2="11.5" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24.5" cy="11" r="2.3" fill="#60A5FA" />
          <path d="M23.5 6.8C26.5 7.2 28.8 9.5 29.2 12.5" stroke="#93C5FD" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'rocket':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M10 26C10 23.5 12 22 14 22L10 26Z" fill="#FB923C" />
          <path d="M9 27C11.5 27 14 25.2 14.5 23L11.5 20C9.5 21.5 8.5 24.5 9 27Z" fill="#F97316" />
          <path
            d="M14 22L10.5 19.5L12.5 15.5L17 15L14 22Z"
            fill="#EC4899"
          />
          <path
            d="M14 22L16.5 25.5L20.5 23.5L21 19L14 22Z"
            fill="#DB2777"
          />
          <path
            d="M27.5 8.5C23 8.8 18.2 11.2 14.8 15.2L13.5 19.8L16.2 22.5L20.8 21.2C24.8 17.8 27.2 13 27.5 8.5Z"
            fill="#F1F5F9"
          />
          <path d="M27.5 8.5C25.2 8.7 23.1 9.5 21.3 10.6L25.4 14.7C26.5 12.9 27.3 10.8 27.5 8.5Z" fill="#F43F5E" />
          <circle cx="20.5" cy="15.5" r="2.6" fill="#38BDF8" stroke="#0F172A" strokeWidth="1.2" />
        </svg>
      );

    case 'matrix':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="8" y="6" width="20" height="24" rx="3.5" fill="#4C1D95" />
          <rect x="11" y="6" width="17" height="24" rx="3" fill="#6D28D9" />
          <rect x="14" y="10" width="10" height="2.2" rx="1.1" fill="#DDD6FE" />
          <rect x="14" y="14.5" width="7" height="2" rx="1" fill="#C4B5FD" />
          <rect x="14" y="19" width="10" height="2" rx="1" fill="#A78BFA" />
          <rect x="14" y="23.5" width="6" height="2" rx="1" fill="#DDD6FE" />
          <circle cx="9.5" cy="11" r="1.2" fill="#E9D5FF" />
          <circle cx="9.5" cy="18" r="1.2" fill="#E9D5FF" />
          <circle cx="9.5" cy="25" r="1.2" fill="#E9D5FF" />
        </svg>
      );

    case 'clapper':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <circle cx="13" cy="12" r="4.2" fill="#64748B" />
          <circle cx="21.5" cy="12" r="4.2" fill="#94A3B8" />
          <circle cx="13" cy="12" r="1.5" fill="#1E1F20" />
          <circle cx="21.5" cy="12" r="1.5" fill="#1E1F20" />
          <rect x="8.5" y="16" width="17" height="11.5" rx="2.5" fill="#71717A" />
          <path d="M25.5 19.2L30 16.8V26.5L25.5 24.1V19.2Z" fill="#A1A1AA" />
          <rect x="11.5" y="19" width="6" height="4.5" rx="1" fill="#38BDF8" opacity="0.85" />
        </svg>
      );

    case 'circuit':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="10" y="10" width="16" height="16" rx="3" fill="#E11D48" />
          <rect x="14" y="14" width="8" height="8" rx="1.5" fill="#FDA4AF" />
          <path
            d="M14 6V10M22 6V10M14 26V30M22 26V30M6 14H10M6 22H10M26 14H30M26 22H30"
            stroke="#FB7185"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'waveform':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="6" y="8" width="24" height="20" rx="4" fill="#0F766E" />
          <path
            d="M9 18H12.5L15 12L18.5 24L21.5 15L24 18H27"
            stroke="#5EEAD4"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'sigma':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="7" y="7" width="22" height="22" rx="5" fill="#B45309" />
          <path
            d="M23 12H13.5L19.5 18L13.5 24H23"
            stroke="#FDE68A"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'scroll':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path
            d="M10 8.5C10 7.11929 11.1193 6 12.5 6H25.5C26.8807 6 28 7.11929 28 8.5V11H10V8.5Z"
            fill="#F59E0B"
          />
          <rect x="11" y="9" width="15" height="18" rx="2" fill="#FDE68A" />
          <path
            d="M8.5 25.5H23.5C24.8807 25.5 26 26.6193 26 28C26 29.3807 24.8807 30.5 23.5 30.5H11C9.61929 30.5 8.5 29.3807 8.5 28V25.5Z"
            fill="#D97706"
          />
          <line x1="14" y1="14" x2="23" y2="14" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="14" y1="18" x2="22" y2="18" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="14" y1="22" x2="19.5" y2="22" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
}

/**
 * Rich editorial full-bleed SVG cover artwork for the 4 Featured Workspaces cards.
 * Zero external image dependencies, high visual contrast, authentic academic editorial texture.
 */
export function FeaturedEditorialCover({ variant = 'networks' }: { variant?: FeaturedCoverVariant }) {
  if (variant === 'dbms') {
    // Dark monochrome typographic print / B+ tree ledger texture (matching card 2 in reference)
    return (
      <svg
        viewBox="0 0 420 220"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dbmsBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2A2B2E" />
            <stop offset="55%" stopColor="#18191C" />
            <stop offset="100%" stopColor="#0E0E10" />
          </linearGradient>
        </defs>
        <rect width="420" height="220" fill="url(#dbmsBg)" />
        {/* Crisp architectural print columns & B+ tree graph */}
        <g opacity="0.22" stroke="#E5E7EB" strokeWidth="1">
          <line x1="40" y1="0" x2="40" y2="220" />
          <line x1="140" y1="0" x2="140" y2="220" />
          <line x1="240" y1="0" x2="240" y2="220" />
          <line x1="340" y1="0" x2="340" y2="220" />
          <line x1="0" y1="54" x2="420" y2="54" />
          <line x1="0" y1="112" x2="420" y2="112" />
          <line x1="0" y1="168" x2="420" y2="168" />
        </g>
        <g opacity="0.32" stroke="#FFFFFF" fill="none" strokeWidth="1.5">
          <rect x="238" y="34" width="112" height="26" rx="4" />
          <line x1="275" y1="34" x2="275" y2="60" />
          <line x1="312" y1="34" x2="312" y2="60" />
          <path d="M256 60L215 96M294 60L294 96M332 60L370 96" />
          <rect x="175" y="96" width="76" height="22" rx="4" />
          <rect x="260" y="96" width="72" height="22" rx="4" />
          <rect x="342" y="96" width="64" height="22" rx="4" />
        </g>
        {/* Subtle halftone editorial dot strip */}
        <g opacity="0.16" fill="#E3E3E3">
          <circle cx="72" cy="48" r="24" />
          <circle cx="96" cy="76" r="14" />
          <rect x="24" y="132" width="120" height="5" rx="2.5" />
          <rect x="24" y="144" width="90" height="4" rx="2" />
        </g>
      </svg>
    );
  }

  if (variant === 'dsp') {
    // Warm sunlit desk / textbook & signal spectrum cover (matching card 3 in reference)
    return (
      <svg
        viewBox="0 0 420 220"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dspBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8A6B49" />
            <stop offset="48%" stopColor="#5C4834" />
            <stop offset="100%" stopColor="#26201A" />
          </linearGradient>
          <radialGradient id="dspSun" cx="28%" cy="22%" r="55%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="420" height="220" fill="url(#dspBg)" />
        <rect width="420" height="220" fill="url(#dspSun)" />
        {/* Standing textbook silhouette on right */}
        <g transform="translate(248, 18) rotate(3)">
          <rect x="0" y="0" width="136" height="176" rx="6" fill="#EDEAE2" opacity="0.88" />
          <rect x="14" y="20" width="94" height="10" rx="2" fill="#374151" opacity="0.7" />
          <rect x="14" y="38" width="76" height="7" rx="2" fill="#4B5563" opacity="0.55" />
          <path
            d="M16 96C32 62 46 130 62 96C78 62 92 130 116 86"
            stroke="#B45309"
            strokeWidth="3.2"
            fill="none"
            strokeLinecap="round"
          />
          <rect x="14" y="138" width="108" height="22" rx="3" fill="#B91C1C" opacity="0.82" />
        </g>
        {/* Subtle FFT harmonic rings */}
        <circle cx="110" cy="116" r="56" stroke="#FDE68A" strokeOpacity="0.22" strokeWidth="1.5" fill="none" />
        <circle cx="110" cy="116" r="34" stroke="#FDE68A" strokeOpacity="0.28" strokeWidth="1.5" fill="none" />
      </svg>
    );
  }

  if (variant === 'os') {
    // Rich cobalt, indigo, amber & magenta kernel topology illustration (matching card 4 in reference)
    return (
      <svg
        viewBox="0 0 420 220"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="osBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="52%" stopColor="#4338CA" />
            <stop offset="100%" stopColor="#1E1B4B" />
          </linearGradient>
        </defs>
        <rect width="420" height="220" fill="url(#osBg)" />
        {/* Vivid editorial shapes reminiscent of illustrated scientific magazine cover */}
        <circle cx="315" cy="68" r="68" fill="#F43F5E" opacity="0.45" />
        <circle cx="242" cy="115" r="54" fill="#38BDF8" opacity="0.38" />
        <circle cx="122" cy="54" r="46" fill="#F59E0B" opacity="0.34" />
        {/* Page table memory blocks */}
        <g stroke="#E0E7FF" strokeOpacity="0.45" strokeWidth="1.4" fill="rgba(255,255,255,0.08)">
          <rect x="210" y="34" width="54" height="32" rx="8" />
          <rect x="278" y="34" width="54" height="32" rx="8" />
          <rect x="244" y="80" width="54" height="32" rx="8" />
          <rect x="312" y="80" width="54" height="32" rx="8" />
        </g>
        <path
          d="M237 66L271 80M305 66L271 80M305 66L339 80"
          stroke="#FDE68A"
          strokeOpacity="0.65"
          strokeWidth="1.6"
        />
      </svg>
    );
  }

  // Default: 'networks' — Warm architectural olive-slate monograph & TCP packet curve (matching card 1 in reference)
  return (
    <svg
      viewBox="0 0 420 220"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="netBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6D7670" />
          <stop offset="55%" stopColor="#484E4A" />
          <stop offset="100%" stopColor="#232624" />
        </linearGradient>
      </defs>
      <rect width="420" height="220" fill="url(#netBg)" />
      {/* Editorial monograph cover on right */}
      <g transform="translate(232, 16)">
        <rect x="0" y="0" width="150" height="184" rx="8" fill="#E7E5DF" opacity="0.72" />
        <text
          x="18"
          y="58"
          fill="#262626"
          fontSize="24"
          fontWeight="600"
          fontFamily="Plus Jakarta Sans, sans-serif"
          opacity="0.7"
        >
          TCP/IP
        </text>
        <text
          x="18"
          y="84"
          fill="#7F1D1D"
          fontSize="16"
          fontWeight="600"
          fontFamily="Plus Jakarta Sans, sans-serif"
          opacity="0.75"
        >
          Reno · AIMD
        </text>
        <path
          d="M18 134L44 108L62 124L92 94L112 114L134 90"
          stroke="#1D4ED8"
          strokeWidth="2.8"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      {/* Soft warm studio glow on left */}
      <circle cx="96" cy="84" r="64" fill="#D6D3D1" opacity="0.16" />
    </svg>
  );
}
