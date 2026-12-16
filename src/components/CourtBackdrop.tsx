import React, { useId } from 'react';

export const CourtBackdrop: React.FC = () => {
  const gradId = `courtGold-${useId().replace(/:/g, '')}`;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
      <svg
        viewBox="0 0 1200 620"
        preserveAspectRatio="none"
        className="h-full w-full opacity-35"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.8" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.8" />
          </linearGradient>
        </defs>

        {/* Outer Court Perimeter */}
        <rect
          x="26"
          y="24"
          width="1148"
          height="572"
          rx="14"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="3"
        />

        {/* Half-Court Line & Center Circle */}
        <line x1="600" y1="24" x2="600" y2="596" stroke={`url(#${gradId})`} strokeWidth="2.5" />
        <circle cx="600" cy="310" r="92" fill="none" stroke={`url(#${gradId})`} strokeWidth="2.5" />
        <circle cx="600" cy="310" r="34" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5 4" />

        {/* Left Key & 3-Point Arc */}
        <rect x="26" y="210" width="195" height="200" fill="rgba(245,158,11,0.05)" stroke="#f59e0b" strokeWidth="2.5" />
        <circle cx="221" cy="310" r="68" fill="none" stroke="#f59e0b" strokeWidth="2" />
        <path d="M26 95 L135 95 A235 235 0 0 1 135 525 L26 525" fill="none" stroke="#f59e0b" strokeWidth="2.5" />

        {/* Right Key & 3-Point Arc */}
        <rect x="979" y="210" width="195" height="200" fill="rgba(245,158,11,0.05)" stroke="#f59e0b" strokeWidth="2.5" />
        <circle cx="979" cy="310" r="68" fill="none" stroke="#f59e0b" strokeWidth="2" />
        <path d="M1174 95 L1065 95 A235 235 0 0 0 1065 525 L1174 525" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
      </svg>
    </div>
  );
};
