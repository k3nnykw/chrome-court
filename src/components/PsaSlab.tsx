import React, { useEffect, useId, useState } from 'react';
import { SlabTemplate } from '../types/game';

interface PsaSlabProps {
  slab: SlabTemplate;
  pulsing?: boolean;
  onSell?: () => void;
  buyPrice?: number;
  canAfford?: boolean;
  onBuy?: () => void;
  compact?: boolean;
  /** True when mounted inside the fluid 3–5 slot brass pedestal grid */
  fluidPedestal?: boolean;
  dense?: boolean;
  tooltipAlign?: 'left' | 'center' | 'right';
  isInspectOpen?: boolean;
  onToggleInspect?: () => void;
  onCloseInspect?: () => void;
}

function getCompactTag(subtitle: string): string {
  return subtitle
    .replace(/^GEM MT 10\s*[•·-]\s*/i, '')
    .replace(/^BLACK LABEL\s*[•·-]\s*/i, '')
    .trim();
}

export const PsaSlab: React.FC<PsaSlabProps> = React.memo(({
  slab,
  pulsing = false,
  onSell,
  buyPrice,
  canAfford = true,
  onBuy,
  compact = false,
  fluidPedestal = false,
  dense = false,
  tooltipAlign = 'center',
  isInspectOpen,
  onToggleInspect,
  onCloseInspect,
}) => {
  const [localInspectOpen, setLocalInspectOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const tooltipId = useId();
  const isBlackLabel = slab.grade === 'BGS 10';
  const isPedestalMode = fluidPedestal;
  const isInspectable = isPedestalMode && !onBuy && !onSell;
  const controlledOpen = isInspectOpen !== undefined ? isInspectOpen : localInspectOpen;
  const tooltipVisible =
    isInspectable && !dismissed && (controlledOpen || isHovered || isFocused);

  const toggleInspect = () => {
    setDismissed(false);
    if (onToggleInspect) {
      onToggleInspect();
    } else {
      setLocalInspectOpen((open) => !open);
    }
  };

  const closeInspect = () => {
    if (onCloseInspect) {
      onCloseInspect();
    } else {
      setLocalInspectOpen(false);
    }
  };

  useEffect(() => {
    if (!tooltipVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissed(true);
        setIsFocused(false);
        if (onCloseInspect) {
          onCloseInspect();
        } else {
          setLocalInspectOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [tooltipVisible, onCloseInspect]);

  const sizeClass = isPedestalMode
    ? 'w-full max-w-[96px] aspect-[5/7]'
    : compact
      ? 'w-[128px]'
      : 'w-[144px] xl:w-[148px]';

  const displaySubtitle = isPedestalMode ? getCompactTag(slab.subtitle) : slab.subtitle;
  const tooltipPosClass =
    tooltipAlign === 'left'
      ? 'left-0'
      : tooltipAlign === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <div
      title={isInspectable ? undefined : `${slab.name} (${slab.grade}) — ${slab.description}`}
      role={isInspectable ? 'button' : undefined}
      tabIndex={isInspectable ? 0 : undefined}
      aria-expanded={isInspectable ? tooltipVisible : undefined}
      aria-describedby={isInspectable ? tooltipId : undefined}
      aria-label={isInspectable ? `${slab.name} (${slab.grade})` : undefined}
      onPointerEnter={
        isInspectable
          ? (e) => {
              if (e.pointerType === 'mouse') {
                setDismissed(false);
                setIsHovered(true);
              }
            }
          : undefined
      }
      onPointerLeave={
        isInspectable
          ? (e) => {
              if (e.pointerType === 'mouse') {
                setIsHovered(false);
                setDismissed(false);
              }
            }
          : undefined
      }
      onFocus={
        isInspectable
          ? (e) => {
              if (e.currentTarget.matches(':focus-visible')) {
                setDismissed(false);
                setIsFocused(true);
              }
            }
          : undefined
      }
      onBlur={
        isInspectable
          ? () => {
              setIsFocused(false);
              setDismissed(false);
              closeInspect();
            }
          : undefined
      }
      onClick={
        isInspectable
          ? () => {
              if (tooltipVisible && !controlledOpen) {
                setDismissed(true);
                setIsFocused(false);
                closeInspect();
              } else {
                toggleInspect();
              }
            }
          : undefined
      }
      onKeyDown={
        isInspectable
          ? (e) => {
              if (e.key === 'Escape') {
                if (tooltipVisible) {
                  e.preventDefault();
                  setDismissed(true);
                  setIsFocused(false);
                  closeInspect();
                }
              } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (tooltipVisible) {
                  setDismissed(true);
                  setIsFocused(false);
                  closeInspect();
                } else {
                  setDismissed(false);
                  if (onToggleInspect) {
                    if (!controlledOpen) onToggleInspect();
                  } else {
                    setLocalInspectOpen(true);
                  }
                }
              }
            }
          : undefined
      }
      className={`group relative origin-bottom rounded-[10px] ${
        isPedestalMode && dense ? 'p-[2px]' : 'p-[3px]'
      } transition-all duration-200 motion-reduce:transition-none motion-reduce:scale-100 motion-reduce:hover:translate-y-0 ${sizeClass} ${
        isInspectable
          ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/90 hover:z-40 focus-visible:z-40'
          : ''
      } ${tooltipVisible ? 'z-40' : ''} ${
        pulsing
          ? 'scale-105 ring-1 ring-amber-200/85 shadow-[0_0_26px_rgba(251,191,36,0.9),0_0_10px_rgba(255,244,200,0.65),0_10px_22px_rgba(0,0,0,0.85)] z-30'
          : 'hover:-translate-y-1 shadow-[0_12px_22px_rgba(0,0,0,0.82),0_0_16px_rgba(251,191,36,0.18)]'
      }`}
      style={{
        /* Translucent crystal acrylic case for both PSA 10 & BGS 10 (BGS adds champagne refraction, never opaque yellow) */
        background: isBlackLabel
          ? 'linear-gradient(165deg, rgba(255,250,230,0.75) 0%, rgba(212,175,95,0.42) 48%, rgba(254,226,150,0.7) 100%)'
          : 'linear-gradient(165deg, rgba(255,255,255,0.78) 0%, rgba(203,213,225,0.45) 46%, rgba(253,224,148,0.72) 100%)',
      }}
    >
      {/* Inner Sonic-Welded Frosted Acrylic Chamber */}
      <div className="relative h-full w-full rounded-[7.5px] bg-gradient-to-b from-[#171b26]/92 via-[#0d111a]/95 to-[#16120c]/96 overflow-hidden border border-white/45 shadow-[inset_0_1px_1px_rgba(255,255,255,0.68),inset_0_-3px_10px_rgba(251,191,36,0.3)] flex flex-col">
        {/* Diagonal Crystal Acrylic Specular Reflection + Subtle Living Glass Sheen */}
        <div
          className="pointer-events-none absolute inset-0 z-20 opacity-60"
          style={{
            background:
              'linear-gradient(122deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.1) 22%, transparent 42%, transparent 74%, rgba(255,244,210,0.24) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          className={`slab-crystal-sheen pointer-events-none absolute inset-0 z-20 ${
            pulsing ? 'opacity-100' : 'opacity-65'
          }`}
          aria-hidden="true"
        />

        {/* Authentic PSA Red-Framed White Flip / BGS Gold-Etched Black Label */}
        <div
          className={`relative z-10 flex items-center justify-between shrink-0 ${
            isPedestalMode && dense ? 'px-0.5 py-[1.5px]' : 'px-1 py-[2px]'
          } ${
            isBlackLabel
              ? 'bg-gradient-to-b from-[#1a160c] to-black border-b-2 border-amber-400 text-amber-300'
              : 'bg-gradient-to-b from-white to-slate-100 border-b-2 border-red-600 text-slate-900 shadow-[inset_0_0_0_1px_rgba(220,38,38,0.55)]'
          }`}
        >
          <span
            className={`font-display rounded-[2px] leading-none ${
              isPedestalMode && dense ? 'text-[6px] px-0.5 py-[1px]' : 'text-[7px] px-1 py-[1px]'
            } ${
              isBlackLabel
                ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950'
                : 'bg-red-600 text-white'
            }`}
          >
            {isBlackLabel ? 'BGS' : 'PSA'}
          </span>
          {!dense && (
            <span className="font-mono text-[6.5px] font-bold opacity-75 truncate px-0.5">
              #{slab.certNumber.slice(-4)}
            </span>
          )}
          <span
            className={`font-display leading-none ${
              isPedestalMode && dense ? 'text-[7px]' : 'text-[8px]'
            } ${
              isBlackLabel ? 'text-amber-300' : 'text-red-600'
            }`}
          >
            10
          </span>
        </div>

        {/* Framed Miniature Chrome Relic Card Inside Frosted Acrylic Bezel */}
        <div
          className={`relative z-10 rounded-[4.5px] border border-amber-200/35 flex flex-col items-center justify-between text-center flex-1 min-h-0 overflow-hidden shadow-[inset_0_0_10px_rgba(255,255,255,0.16),inset_0_1px_6px_rgba(0,0,0,0.8)] ${
            isPedestalMode
              ? dense
                ? 'm-[1.5px] px-0.5 py-0.5'
                : 'm-[3px] px-1 py-1'
              : 'm-[3.5px] px-2 py-2'
          }`}
          style={{
            background: `radial-gradient(circle at 50% 34%, ${slab.accentColor}70 0%, rgba(20,24,38,0.92) 56%, rgba(34,22,10,0.97) 100%)`,
          }}
        >
          {/* Radiant Foil Sunburst + Metallic Chrome Speed-Stripes */}
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                'repeating-linear-gradient(128deg, rgba(255,255,255,0.26) 0px, rgba(255,255,255,0.26) 1.5px, transparent 1.5px, transparent 9px)',
            }}
            aria-hidden="true"
          />
          {!(isPedestalMode && dense) && (
            <div
              className="pointer-events-none absolute inset-[2px] rounded-[3px] border border-white/25"
              aria-hidden="true"
            />
          )}

          {/* Framed Chrome Crest Medallion */}
          <div
            className={`relative z-10 flex items-center justify-center rounded-lg border border-amber-200/55 bg-gradient-to-b from-white/20 via-black/45 to-black/75 shadow-[0_0_16px_rgba(251,191,36,0.42)] shrink-0 ${
              isPedestalMode
                ? dense
                  ? 'w-4 h-4 xl:w-5 xl:h-5 text-[9.5px] xl:text-[11px]'
                  : 'w-8 h-8 text-base mt-0.5'
                : 'w-10 h-10 text-xl mb-1'
            }`}
          >
            <span className="leading-none drop-shadow">{slab.icon}</span>
          </div>

          <div className="relative z-10 w-full min-w-0 my-auto">
            <div
              className={`text-white ${
                isPedestalMode
                  ? dense
                    ? 'font-hud font-bold text-[6px] xl:text-[7.5px] leading-[1.05] tracking-tight break-words line-clamp-2'
                    : 'font-display text-[8px] leading-[1.08] break-words line-clamp-2'
                  : 'font-display text-[10.5px] leading-[1.08]'
              }`}
            >
              {slab.name}
            </div>
            {!(isPedestalMode && dense) && (
              <div
                className={`font-hud font-bold uppercase text-amber-200/90 truncate ${
                  isPedestalMode
                    ? 'text-[6px] tracking-normal mt-0.5'
                    : 'text-[8px] tracking-wider mt-0.5'
                }`}
              >
                {displaySubtitle}
              </div>
            )}
          </div>

          {!isPedestalMode && (
            <p className="relative z-10 mt-1.5 text-[9.5px] leading-tight text-slate-200">
              {slab.description}
            </p>
          )}
        </div>

        {/* Warm Brass Bottom-Edge Uplight Rim inside Acrylic */}
        <div
          className="pointer-events-none relative z-20 h-[2px] w-full shrink-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(251,191,36,0.28), rgba(255,244,200,0.92), rgba(251,191,36,0.28))',
          }}
          aria-hidden="true"
        />

        {onBuy && buyPrice !== undefined && (
          <button
            type="button"
            disabled={!canAfford}
            onClick={onBuy}
            className={`relative z-30 w-full py-1.5 text-[11px] font-hud font-bold uppercase tracking-wider transition-all motion-reduce:transition-none ${
              canAfford
                ? 'btn-bevel-gold !border-0 !rounded-none cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            BUY ${buyPrice}
          </button>
        )}

        {onSell && (
          <button
            type="button"
            onClick={onSell}
            className="relative z-30 w-full py-1 text-[9px] font-hud font-bold uppercase tracking-wider bg-black/85 hover:bg-rose-600 text-slate-200 hover:text-white transition-colors motion-reduce:transition-none cursor-pointer border-t border-amber-200/20"
          >
            SELL (+${Math.max(3, Math.floor(slab.price / 2))})
          </button>
        )}
      </div>

      {/* Touch & Keyboard Accessible Slab Rule Tooltip (WCAG 1.4.13 Hoverable + Dismissible) */}
      {isInspectable && (
        <div
          id={tooltipId}
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full pt-2 ${tooltipPosClass} z-50 transition-opacity duration-150 motion-reduce:transition-none ${
            tooltipVisible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <div className="w-44 rounded-xl border border-amber-300/45 bg-[#0a0d16]/95 px-2.5 py-2 text-left shadow-[0_12px_28px_rgba(0,0,0,0.92),0_0_14px_rgba(251,191,36,0.2)] backdrop-blur-md">
            <div className="flex items-center justify-between gap-1.5" aria-hidden="true">
              <span className="font-display text-[10.5px] text-white leading-tight truncate">
                {slab.name}
              </span>
              <span
                className={`shrink-0 rounded px-1 py-[1px] font-display text-[8px] ${
                  isBlackLabel
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-300/45'
                    : 'bg-red-600/85 text-white'
                }`}
              >
                {slab.grade}
              </span>
            </div>
            <div className="mt-0.5 font-hud text-[8.5px] font-bold uppercase tracking-wider text-amber-200/85">
              {slab.subtitle}
            </div>
            <p className="mt-1 text-[10px] leading-snug text-slate-200">{slab.description}</p>
          </div>
        </div>
      )}
    </div>
  );
});
