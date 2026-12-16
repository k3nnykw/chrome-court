import React, { useId } from 'react';
import { SilhouetteType } from '../types/game';

interface PlayerIllustrationProps {
  silhouette: SilhouetteType;
  primaryColor: string;
  secondaryColor: string;
  jerseyNumber: string;
  isSuperfractor?: boolean;
}

export const PlayerIllustration: React.FC<PlayerIllustrationProps> = ({
  silhouette,
  primaryColor,
  secondaryColor,
  jerseyNumber,
  isSuperfractor = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const jerseyFill = isSuperfractor ? '#f59e0b' : primaryColor;
  const trimFill = isSuperfractor ? '#fef08a' : secondaryColor;

  return (
    <svg
      viewBox="0 0 180 155"
      className="relative z-10 h-full w-full select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`ray-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.25" />
          <stop offset="50%" stopColor={trimFill} stopOpacity="0.12" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Subtle Transparent Studio Accent Ray */}
      <polygon points="105,0 180,0 180,120 75,155" fill={`url(#ray-${uid})`} />

      {/* Arena Rim & Backboard Hint */}
      <g opacity="0.24" stroke="#ffffff" strokeWidth="1.5" fill="none">
        <rect x="116" y="14" width="48" height="34" rx="2" />
        <rect x="131" y="28" width="18" height="14" />
        <line x1="128" y1="45" x2="152" y2="45" stroke="#f97316" strokeWidth="2.5" />
        <path d="M130 46 L134 62 M137 46 L139 62 M143 46 L142 62 M150 46 L146 62" strokeWidth="1" />
      </g>

      {silhouette === 'shooter' && (
        <g transform="translate(8, 2)">
          <path
            d="M112 22 Q132 6 154 20"
            stroke={trimFill}
            strokeWidth="2.5"
            strokeDasharray="4 3"
            fill="none"
            opacity="0.8"
          />
          <circle cx="107" cy="24" r="11" fill="#ea580c" stroke="#1e1b4b" strokeWidth="1.8" />
          <path d="M97 24 Q107 19 117 24 M107 13 Q104 24 107 35" stroke="#1e1b4b" strokeWidth="1.2" fill="none" />
          <circle cx="78" cy="40" r="12" fill="#1e293b" stroke={trimFill} strokeWidth="1.6" />
          <path d="M84 54 L99 35 L103 28" stroke="#1e293b" strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d="M68 56 L58 72 L76 62" stroke="#1e293b" strokeWidth="8" strokeLinecap="round" fill="none" />
          <path
            d="M62 54 L93 52 L98 104 L57 104 Z"
            fill={jerseyFill}
            stroke={trimFill}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M70 53 L78 63 L86 52" fill="none" stroke={trimFill} strokeWidth="2.5" />
          <text
            x="78"
            y="88"
            textAnchor="middle"
            fontSize="22"
            fontWeight="900"
            fontFamily="Russo One, sans-serif"
            fill={trimFill}
          >
            {jerseyNumber}
          </text>
          <path d="M57 104 L98 104 L103 134 L82 134 L77 118 L72 134 L52 134 Z" fill={jerseyFill} stroke={trimFill} strokeWidth="2" />
          <path d="M63 134 L58 154 M91 134 L97 154" stroke="#1e293b" strokeWidth="10" strokeLinecap="round" />
        </g>
      )}

      {silhouette === 'dunker' && (
        <g transform="translate(2, 0)">
          <path d="M22 130 L56 96 M18 110 L48 84 M118 44 L148 20" stroke={trimFill} strokeWidth="2" opacity="0.55" />
          <circle cx="118" cy="24" r="12" fill="#ea580c" stroke="#1e1b4b" strokeWidth="1.8" />
          <path d="M107 24 Q118 19 129 24 M118 12 Q114 24 118 36" stroke="#1e1b4b" strokeWidth="1.2" fill="none" />
          <circle cx="80" cy="46" r="12" fill="#1e293b" stroke={trimFill} strokeWidth="1.6" />
          <path d="M88 56 L108 32 L114 26" stroke="#1e293b" strokeWidth="9.5" strokeLinecap="round" fill="none" />
          <path d="M65 62 L40 76" stroke="#1e293b" strokeWidth="8.5" strokeLinecap="round" fill="none" />
          <path
            d="M65 56 L95 54 L90 105 L54 100 Z"
            fill={jerseyFill}
            stroke={trimFill}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <text
            x="76"
            y="87"
            textAnchor="middle"
            fontSize="21"
            fontWeight="900"
            fontFamily="Russo One, sans-serif"
            fill={trimFill}
            transform="rotate(6 76 87)"
          >
            {jerseyNumber}
          </text>
          <path d="M54 100 L90 105 L106 130 L85 135 L73 116 L54 134 L38 122 Z" fill={jerseyFill} stroke={trimFill} strokeWidth="2" />
          <path d="M46 128 L28 148 M96 132 L116 148" stroke="#1e293b" strokeWidth="9.5" strokeLinecap="round" />
        </g>
      )}

      {silhouette === 'blocker' && (
        <g transform="translate(6, 2)">
          <circle cx="105" cy="24" r="18" fill="none" stroke={trimFill} strokeWidth="1.8" strokeDasharray="3 3" opacity="0.7" />
          <circle cx="114" cy="22" r="11" fill="#ea580c" stroke="#1e1b4b" strokeWidth="1.8" />
          <circle cx="78" cy="46" r="12" fill="#1e293b" stroke={trimFill} strokeWidth="1.6" />
          <path d="M88 58 L104 28" stroke="#1e293b" strokeWidth="9.5" strokeLinecap="round" />
          <path d="M64 58 L46 34" stroke="#1e293b" strokeWidth="9" strokeLinecap="round" />
          <path
            d="M58 56 L98 56 L95 108 L61 108 Z"
            fill={jerseyFill}
            stroke={trimFill}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <text
            x="78"
            y="90"
            textAnchor="middle"
            fontSize="22"
            fontWeight="900"
            fontFamily="Russo One, sans-serif"
            fill={trimFill}
          >
            {jerseyNumber}
          </text>
          <path d="M61 108 L95 108 L100 138 L82 138 L78 122 L74 138 L56 138 Z" fill={jerseyFill} stroke={trimFill} strokeWidth="2" />
          <path d="M66 138 L62 154 M90 138 L94 154" stroke="#1e293b" strokeWidth="10" strokeLinecap="round" />
        </g>
      )}

      {silhouette === 'playmaker' && (
        <g transform="translate(4, 2)">
          <path d="M40 120 Q52 104 64 114" stroke={trimFill} strokeWidth="2" fill="none" opacity="0.7" />
          <circle cx="42" cy="112" r="11" fill="#ea580c" stroke="#1e1b4b" strokeWidth="1.8" />
          <path d="M32 112 Q42 107 52 112" stroke="#1e1b4b" strokeWidth="1.2" fill="none" />
          <circle cx="84" cy="44" r="12" fill="#1e293b" stroke={trimFill} strokeWidth="1.6" />
          <path d="M68 62 L52 88 L45 102" stroke="#1e293b" strokeWidth="8.5" strokeLinecap="round" fill="none" />
          <path d="M97 60 L122 50" stroke="#1e293b" strokeWidth="8.5" strokeLinecap="round" fill="none" />
          <path
            d="M66 56 L99 56 L102 106 L62 106 Z"
            fill={jerseyFill}
            stroke={trimFill}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <text
            x="82"
            y="89"
            textAnchor="middle"
            fontSize="22"
            fontWeight="900"
            fontFamily="Russo One, sans-serif"
            fill={trimFill}
          >
            {jerseyNumber}
          </text>
          <path d="M62 106 L102 106 L112 136 L90 136 L82 119 L72 136 L52 136 Z" fill={jerseyFill} stroke={trimFill} strokeWidth="2" />
          <path d="M62 136 L54 154 M100 136 L112 154" stroke="#1e293b" strokeWidth="9.5" strokeLinecap="round" />
        </g>
      )}

      {silhouette === 'unicorn' && (
        <g transform="translate(4, 0)">
          <ellipse cx="86" cy="76" rx="54" ry="22" fill="none" stroke={trimFill} strokeWidth="1.5" opacity="0.45" transform="rotate(-16 86 76)" />
          <circle cx="116" cy="24" r="11.5" fill="#ea580c" stroke="#1e1b4b" strokeWidth="1.8" />
          <circle cx="80" cy="40" r="11.5" fill="#1e293b" stroke={trimFill} strokeWidth="1.6" />
          <path d="M90 52 L112 29" stroke="#1e293b" strokeWidth="8.5" strokeLinecap="round" />
          <path d="M66 54 L36 68" stroke="#1e293b" strokeWidth="8" strokeLinecap="round" />
          <path
            d="M64 52 L94 52 L92 106 L66 106 Z"
            fill={jerseyFill}
            stroke={trimFill}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <text
            x="79"
            y="87"
            textAnchor="middle"
            fontSize="21"
            fontWeight="900"
            fontFamily="Russo One, sans-serif"
            fill={trimFill}
          >
            {jerseyNumber}
          </text>
          <path d="M66 106 L92 106 L98 136 L83 136 L79 120 L75 136 L60 136 Z" fill={jerseyFill} stroke={trimFill} strokeWidth="2" />
          <path d="M68 136 L62 155 M90 136 L98 155" stroke="#1e293b" strokeWidth="8.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
