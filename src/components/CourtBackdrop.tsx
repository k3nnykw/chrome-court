import React, { useId } from 'react';

export const CourtBackdrop: React.FC = () => {
  const uid = useId().replace(/:/g, '');
  const brassId = `courtBrass-${uid}`;
  const brassSoftId = `courtBrassSoft-${uid}`;
  const sheenId = `courtSheen-${uid}`;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
      {/* Subtle overhead stadium spotlight cones hitting the lacquered floor */}
      <div
        className="absolute inset-0 opacity-75"
        style={{
          background:
            'radial-gradient(ellipse 40% 55% at 15% 0%, rgba(255, 224, 160, 0.14), transparent 72%), radial-gradient(ellipse 40% 55% at 85% 0%, rgba(255, 224, 160, 0.14), transparent 72%)',
        }}
      />

      <svg
        viewBox="0 0 1200 620"
        preserveAspectRatio="none"
        className="h-full w-full opacity-70"
        aria-hidden="true"
      >
        <defs>
          {/* Multi-stop inlaid brushed-brass metallic gradient */}
          <linearGradient id={brassId} x1="0%" y1="0%" x2="100%" y2="25%">
            <stop offset="0%" stopColor="#9f7236" stopOpacity="0.88" />
            <stop offset="22%" stopColor="#f3d89c" stopOpacity="0.96" />
            <stop offset="48%" stopColor="#c59247" stopOpacity="0.86" />
            <stop offset="76%" stopColor="#f7e2b2" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#9c6e32" stopOpacity="0.88" />
          </linearGradient>

          <linearGradient id={brassSoftId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f6dfaa" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#b9833a" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#f6dfaa" stopOpacity="0.16" />
          </linearGradient>

          <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.09" />
            <stop offset="40%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {/* Subtle recessed dark inlay shadow under brass court markings */}
        <g
          transform="translate(0, 1.5)"
          stroke="#050302"
          strokeOpacity="0.72"
          fill="none"
          strokeWidth="3.2"
        >
          <rect x="26" y="24" width="1148" height="572" rx="10" />
          <line x1="600" y1="24" x2="600" y2="596" />
          <circle cx="600" cy="310" r="94" />
          <rect x="26" y="206" width="198" height="208" />
          <circle cx="224" cy="310" r="68" />
          <path d="M26 88 L138 88 A242 242 0 0 1 138 532 L26 532" />
          <rect x="976" y="206" width="198" height="208" />
          <circle cx="976" cy="310" r="68" />
          <path d="M1174 88 L1062 88 A242 242 0 0 0 1062 532 L1174 532" />
        </g>

        {/* Main Inlaid Brushed-Brass NBA Court Markings */}
        <g stroke={`url(#${brassId})`} fill="none">
          {/* Outer Court Apron & Perimeter */}
          <rect x="18" y="16" width="1164" height="588" rx="14" strokeWidth="1" strokeOpacity="0.35" />
          <rect x="26" y="24" width="1148" height="572" rx="10" strokeWidth="2.8" />

          {/* Half-Court Line & Center Jump Circles */}
          <line x1="600" y1="24" x2="600" y2="596" strokeWidth="2.4" />
          <circle cx="600" cy="310" r="94" fill={`url(#${brassSoftId})`} strokeWidth="2.4" />
          <circle cx="600" cy="310" r="32" strokeWidth="1.6" strokeOpacity="0.82" />

          {/* Left Paint, Key, Free-Throw Circle, Restricted Arc & 3-Point Line */}
          <rect
            x="26"
            y="206"
            width="198"
            height="208"
            fill="rgba(180, 128, 56, 0.08)"
            strokeWidth="2.4"
          />
          <line x1="26" y1="238" x2="224" y2="238" strokeWidth="1.2" strokeOpacity="0.55" />
          <line x1="26" y1="382" x2="224" y2="382" strokeWidth="1.2" strokeOpacity="0.55" />
          <path d="M224 242 A68 68 0 0 1 224 378" strokeWidth="2.2" />
          <path d="M224 242 A68 68 0 0 0 224 378" strokeWidth="1.6" strokeDasharray="7 7" strokeOpacity="0.7" />
          <path d="M62 274 A36 36 0 0 1 62 346" strokeWidth="1.8" strokeOpacity="0.82" />
          <line x1="48" y1="286" x2="48" y2="334" strokeWidth="2.2" strokeOpacity="0.75" />
          <path d="M26 88 L138 88 A242 242 0 0 1 138 532 L26 532" strokeWidth="2.5" />

          {/* Right Paint, Key, Free-Throw Circle, Restricted Arc & 3-Point Line */}
          <rect
            x="976"
            y="206"
            width="198"
            height="208"
            fill="rgba(180, 128, 56, 0.08)"
            strokeWidth="2.4"
          />
          <line x1="976" y1="238" x2="1174" y2="238" strokeWidth="1.2" strokeOpacity="0.55" />
          <line x1="976" y1="382" x2="1174" y2="382" strokeWidth="1.2" strokeOpacity="0.55" />
          <path d="M976 242 A68 68 0 0 0 976 378" strokeWidth="2.2" />
          <path d="M976 242 A68 68 0 0 1 976 378" strokeWidth="1.6" strokeDasharray="7 7" strokeOpacity="0.7" />
          <path d="M1138 274 A36 36 0 0 0 1138 346" strokeWidth="1.8" strokeOpacity="0.82" />
          <line x1="1152" y1="286" x2="1152" y2="334" strokeWidth="2.2" strokeOpacity="0.75" />
          <path d="M1174 88 L1062 88 A242 242 0 0 0 1062 532 L1174 532" strokeWidth="2.5" />
        </g>

        {/* Subtle glossy floor sheen highlight */}
        <rect x="0" y="0" width="1200" height="620" fill={`url(#${sheenId})`} />
      </svg>
    </div>
  );
};
