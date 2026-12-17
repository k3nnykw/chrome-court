import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SlabTemplate } from '../types/game';
import { PsaSlab } from './PsaSlab';

interface SlabPedestalProps {
  slabs: SlabTemplate[];
  maxSlabs: number;
  activeSlabIds: Set<string>;
  pulsingSlabId: string | null;
}

export const SlabPedestal: React.FC<SlabPedestalProps> = React.memo(({
  slabs,
  maxSlabs,
  activeSlabIds,
  pulsingSlabId,
}) => {
  const [openSlabId, setOpenSlabId] = useState<string | null>(null);
  const pedestalRef = useRef<HTMLDivElement>(null);
  const slotCount = Math.max(3, slabs.length);
  const dense = slotCount > 3;

  const handleToggleInspect = useCallback((slabId: string) => {
    setOpenSlabId((prev) => (prev === slabId ? null : slabId));
  }, []);

  const handleCloseInspect = useCallback((slabId: string) => {
    setOpenSlabId((prev) => (prev === slabId ? null : prev));
  }, []);

  useEffect(() => {
    if (!openSlabId) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (pedestalRef.current && !pedestalRef.current.contains(e.target as Node)) {
        setOpenSlabId(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openSlabId]);

  return (
    <div ref={pedestalRef} className="relative flex flex-col items-center w-full select-none">
      {/* Full 3D Illuminated Brushed-Brass & Frosted Acrylic Slab Pedestal — 100% Parity across iPhone, iPad & Desktop */}
      <div
        className={`flex flex-col items-center w-full ${
          dense
            ? 'max-w-[200px] sm:max-w-[350px] md:max-w-full xl:max-w-[436px]'
            : 'max-w-[180px] sm:max-w-[310px] md:max-w-[368px] xl:max-w-[404px]'
        }`}
      >
        {/* Compact Centered Smoked-Glass Header Micro-Pill */}
        <div className="mb-1.5 sm:mb-2.5 lg:mb-3 vault-pill rounded-full px-2 sm:px-3 py-0.5 flex items-center gap-1.5 sm:gap-2 border-amber-300/30">
          <span className="text-[7.5px] sm:text-[9px] font-hud font-bold uppercase tracking-[0.14em] sm:tracking-[0.18em] text-amber-200 whitespace-nowrap">
            SLABS {slabs.length}/{maxSlabs}
          </span>
          <span className="h-2 sm:h-2.5 w-[1px] bg-amber-200/25" aria-hidden="true" />
          <span className="text-[7px] sm:text-[8.5px] font-hud font-semibold uppercase tracking-wider text-cyan-200/85 whitespace-nowrap">
            PSA 10
          </span>
        </div>

        {/* Fluid Grid Pedestal Deck seated directly in the machined brass grooves (zero overhang for 3–5 slabs!) */}
        <div className="relative w-full flex flex-col items-center">
          {/* Warm Gold & Ice-Cyan Floor Underglow */}
          <div
            className="pointer-events-none absolute -bottom-2 sm:-bottom-2.5 left-1/2 -translate-x-1/2 w-[94%] h-6 sm:h-9 rounded-full blur-lg opacity-90"
            style={{
              background:
                'radial-gradient(ellipse at 50% 45%, rgba(251, 191, 36, 0.42) 0%, rgba(56, 189, 248, 0.34) 55%, transparent 82%)',
            }}
            aria-hidden="true"
          />

          {/* Single Fluid CSS Grid — identical authentic PSA aspect-[5/7] footprint seated strictly inside the brass deck */}
          <div
            className={`relative z-20 -mb-[5.4%] grid items-end justify-items-center ${
              dense ? 'w-[88%] sm:w-[82%] gap-px sm:gap-0.5 xl:gap-1' : 'w-[84%] sm:w-[80%] gap-1 sm:gap-1.5 xl:gap-2.5'
            }`}
            style={{ gridTemplateColumns: `repeat(${slotCount}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: slotCount }).map((_, idx) => {
              const slab = slabs[idx];
              const tooltipAlign: 'left' | 'center' | 'right' =
                idx === 0 ? 'left' : idx === slotCount - 1 ? 'right' : 'center';
              if (slab) {
                return (
                  <div key={slab.id} className="relative w-full flex flex-col items-center">
                    <PsaSlab
                      slab={slab}
                      fluidPedestal
                      dense={dense}
                      tooltipAlign={tooltipAlign}
                      isInspectOpen={openSlabId === slab.id}
                      onToggleInspect={handleToggleInspect}
                      onCloseInspect={handleCloseInspect}
                      pulsing={pulsingSlabId === slab.id || activeSlabIds.has(slab.id)}
                    />
                    <div
                      className="pointer-events-none -mt-0.5 h-1 sm:h-1.5 w-[84%] rounded-full bg-black/85 blur-[1.5px]"
                      aria-hidden="true"
                    />
                  </div>
                );
              }
              return (
                <div key={`empty-${idx}`} className="relative w-full flex flex-col items-center">
                  {/* Double-walled Frosted Crystal Acrylic Open Holder (matching aspect-[5/7] PSA slab ratio) */}
                  <div className="w-full max-w-[96px] aspect-[5/7] rounded-[7px] sm:rounded-[10px] p-[1.5px] sm:p-[2.5px] bg-gradient-to-b from-white/30 via-amber-200/18 to-amber-300/35 shadow-[0_6px_14px_rgba(0,0,0,0.65)]">
                    <div className="h-full w-full rounded-[5.5px] sm:rounded-[7.5px] border border-white/20 bg-gradient-to-b from-slate-950/55 via-slate-950/38 to-amber-950/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),inset_0_-8px_14px_rgba(251,191,36,0.16)] flex flex-col items-center justify-between p-1 sm:p-1.5 text-center">
                      <div className="w-full flex items-center justify-between border-b border-amber-200/20 pb-0.5 px-0.5">
                        <span className="text-[5.5px] sm:text-[7px] font-display text-amber-200/65">PSA</span>
                        <span className="text-[5.5px] sm:text-[7px] font-display text-amber-300/75">10</span>
                      </div>
                      <div className="flex flex-col items-center justify-center my-auto">
                        <span className="w-3.5 h-3.5 sm:w-5 sm:h-5 rounded-full border border-amber-200/35 text-amber-200/70 text-[9px] sm:text-xs font-hud flex items-center justify-center leading-none">
                          +
                        </span>
                        <span className="mt-0.5 sm:mt-1 text-[4.5px] sm:text-[6.5px] font-hud font-bold uppercase tracking-wider sm:tracking-widest text-amber-100/60 leading-none">
                          OPEN
                        </span>
                      </div>
                    </div>
                  </div>
                  <div
                    className="pointer-events-none -mt-0.5 h-1 sm:h-1.5 w-[82%] rounded-full bg-black/75 blur-[1.5px]"
                    aria-hidden="true"
                  />
                </div>
              );
            })}
          </div>

          {/* Tight-Cropped 3D Illuminated Brushed-Brass & Frosted Acrylic Pedestal Plinth */}
          <img
            src="./assets/brass-pedestal.webp"
            alt=""
            aria-hidden="true"
            decoding="async"
            className="pointer-events-none relative z-10 w-full aspect-[800/173] object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.9)]"
          />
        </div>
      </div>
    </div>
  );
});
