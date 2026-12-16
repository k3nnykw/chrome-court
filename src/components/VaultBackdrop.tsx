import React from 'react';
import { Arena3DStage, ComboPulseEvent, SlamEvent } from './Arena3DStage';

interface VaultBackdropProps {
  dimmed?: boolean;
  intense?: boolean;
  paused?: boolean;
  accentHex?: string;
  slamEvent?: SlamEvent | null;
  comboPulseEvent?: ComboPulseEvent | null;
}

/**
 * Shared Live 3D WebGL2 Championship Vault Stage for Title Screen & Hobby Shop.
 * Replaces static image backdrops with real-time dynamic lighting, reflective hardwood,
 * volumetric spotlights, and 3D atmospheric bokeh dust.
 */
export const VaultBackdrop: React.FC<VaultBackdropProps> = React.memo(
  ({
    dimmed = false,
    intense = false,
    paused = false,
    accentHex = '#f5c969',
    slamEvent = null,
    comboPulseEvent = null,
  }) => (
    <>
      <Arena3DStage
        mode="vault"
        intense={intense}
        paused={paused}
        accentHex={accentHex}
        slamEvent={slamEvent}
        comboPulseEvent={comboPulseEvent}
      />
      {dimmed && (
        <div
          className="pointer-events-none fixed inset-0 z-[3] bg-black/38"
          aria-hidden="true"
        />
      )}
    </>
  )
);
