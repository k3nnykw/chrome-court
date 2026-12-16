import React from 'react';
import { ArenaAtmosphereCanvas } from './ArenaAtmosphereCanvas';

interface VaultBackdropProps {
  /** Subtle extra dimming for dense shopping interfaces while keeping herringbone floor luminous */
  dimmed?: boolean;
}

export const VaultBackdrop: React.FC<VaultBackdropProps> = ({ dimmed = false }) => {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src="./assets/title-vault-bg.webp"
          alt=""
          fetchPriority="high"
          className={`h-full w-full object-cover object-center ${dimmed ? 'opacity-90' : ''}`}
        />
        <div
          className="absolute inset-0"
          style={{
            background: dimmed
              ? 'linear-gradient(180deg, rgba(6,5,5,0.48) 0%, rgba(6,5,5,0.28) 48%, rgba(5,4,4,0.62) 100%)'
              : 'linear-gradient(180deg, rgba(6,5,5,0.34) 0%, rgba(6,5,5,0.12) 48%, rgba(5,4,4,0.42) 100%)',
          }}
        />
      </div>
      <ArenaAtmosphereCanvas />
    </>
  );
};
