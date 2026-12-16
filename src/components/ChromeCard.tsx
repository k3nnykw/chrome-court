import React, { useRef, useState } from 'react';
import { REFRACTORS } from '../data/refractors';
import { CardInstance } from '../types/game';
import { PlayerIllustration } from './PlayerIllustration';

interface ChromeCardProps {
  card: CardInstance;
  selected?: boolean;
  abilityActive?: boolean;
  disabled?: boolean;
  highlighting?: boolean;
  compact?: boolean;
  faceDown?: boolean;
  onClick?: () => void;
  badgeText?: string;
}

export const ChromeCard: React.FC<ChromeCardProps> = ({
  card,
  selected = false,
  abilityActive = false,
  disabled = false,
  highlighting = false,
  compact = false,
  faceDown = false,
  onClick,
  badgeText,
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 50 });
  const [failedArtUrl, setFailedArtUrl] = useState<string | null>(null);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  const refInfo = REFRACTORS[card.refractor];
  const { template } = card;
  const totalBasePts = template.basePts + card.bonusPermanentPts;
  const isSuper = card.refractor === 'superfractor';

  const showRealCardArt = Boolean(template.cardArtUrl) && failedArtUrl !== template.cardArtUrl;
  const showFallbackPhoto = Boolean(template.photoUrl) && failedPhotoUrl !== template.photoUrl;
  const showTeamLogo = Boolean(template.teamLogoUrl) && failedLogoUrl !== template.teamLogoUrl;
  const cardNumLabel = template.cardNumber
    ? `#${template.cardNumber}${template.isUpdateSP ? ' SP' : ''}`
    : null;

  const activeTilt = disabled ? { rx: 0, ry: 0, mx: 50, my: 50 } : tilt;

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!cardRef.current || disabled) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 16;
    const rx = (0.5 - py) * 14;
    setTilt({
      rx,
      ry,
      mx: Math.round(px * 100),
      my: Math.round(py * 100),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, mx: 50, my: 50 });
  };

  // Monotonic 3-tier card silhouette: fits all 7 cards cleanly on ONE row across 1024px, 1280px, and 1440px+
  const sizeClass = compact
    ? 'w-[134px] sm:w-[148px] h-[232px] sm:h-[250px]'
    : 'w-[132px] xl:w-[154px] 2xl:w-[172px] h-[226px] xl:h-[262px] 2xl:h-[284px]';

  const headerFinishLabel =
    card.serialNumber && refInfo.serialMax
      ? `${card.serialNumber}/${refInfo.serialMax}`
      : (compact || template.isRookie || template.isLegend) && refInfo.shortName === 'REFRACTOR'
        ? 'REFR'
        : refInfo.shortName === 'PURPLE WAVE /75'
          ? 'WAVE /75'
          : refInfo.shortName;

  if (faceDown) {
    const canReveal = Boolean(onClick) && !disabled;
    const faceDownClass = `${canReveal ? 'group ' : ''}relative ${sizeClass} rounded-xl p-[4px] bg-gradient-to-br from-slate-400 via-amber-200 to-slate-500 shadow-[0_14px_30px_rgba(0,0,0,0.78)] transition-all duration-300 ${
      disabled
        ? 'opacity-65 cursor-not-allowed'
        : onClick
          ? 'hover:-translate-y-2 hover:scale-105 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300'
          : 'cursor-default'
    }`;
    const faceDownInner = (
      <div className="relative h-full w-full rounded-[9px] bg-[#0e0c0b] overflow-hidden flex flex-col items-center justify-center border border-amber-200/30">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(251,191,36,0.22),transparent_65%)]" />
        <div className="absolute inset-2 rounded-lg border border-amber-300/35 border-dashed" />
        <div className="relative z-10 text-center px-3">
          <div className="text-[10px] font-hud tracking-[0.25em] text-amber-200 font-bold mb-1">
            TOPPS
          </div>
          <div className="font-display text-lg tracking-wider bg-gradient-to-b from-white via-amber-200 to-amber-500 bg-clip-text text-transparent">
            CHROME
          </div>
          <div className="my-2 text-2xl">🏀</div>
          {canReveal && (
            <div className="text-[10px] font-hud tracking-widest text-amber-300/90 uppercase group-hover:text-white transition-colors">
              TAP TO REVEAL
            </div>
          )}
        </div>
      </div>
    );
    if (!onClick) {
      return (
        <div data-disabled={disabled ? 'true' : undefined} className={faceDownClass}>
          {faceDownInner}
        </div>
      );
    }
    return (
      <button type="button" disabled={disabled} onClick={onClick} className={faceDownClass}>
        {faceDownInner}
      </button>
    );
  }

  const isResting = !selected && !highlighting && activeTilt.rx === 0 && activeTilt.ry === 0;
  const shellStyle = {
    transform: isResting
      ? undefined
      : `perspective(750px) rotateX(${activeTilt.rx}deg) rotateY(${activeTilt.ry}deg) translateY(${
          selected ? '-12px' : highlighting ? '-8px' : '0px'
        }) scale(${highlighting ? 1.05 : selected ? 1.02 : 1})`,
    '--mx': `${activeTilt.mx}%`,
    '--my': `${activeTilt.my}%`,
  } as React.CSSProperties;

  const shellClass = `chrome-card-shell group relative ${sizeClass} rounded-xl p-[3.5px] text-left select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
    disabled ? 'opacity-65 cursor-not-allowed' : onClick ? 'cursor-pointer' : 'cursor-default'
  } bg-gradient-to-br ${refInfo.borderGradient} ${
    highlighting
      ? 'ring-3 ring-amber-300 shadow-[0_0_36px_rgba(251,191,36,0.95),0_20px_38px_rgba(0,0,0,0.88)] z-30'
      : selected
        ? abilityActive
          ? 'ring-2 ring-emerald-300 shadow-[0_18px_36px_rgba(0,0,0,0.88),0_0_26px_rgba(16,185,129,0.62)] z-20'
          : 'ring-2 ring-cyan-300 shadow-[0_18px_36px_rgba(0,0,0,0.88),0_0_24px_rgba(56,189,248,0.55)] z-20'
        : isSuper
          ? 'shadow-[0_16px_32px_rgba(0,0,0,0.84),0_0_24px_rgba(251,191,36,0.5)]'
          : 'shadow-[0_16px_28px_rgba(0,0,0,0.86),0_4px_10px_rgba(0,0,0,0.65)]'
  }`;

  // Shared Top Overlay Pills (rendered once for both real card scans and fallback Chrome frames)
  const topOverlayBar = (
    <div className="absolute top-1 left-1 right-1 z-20 flex items-center justify-between gap-1 pointer-events-none">
      <div className="flex items-center gap-0.5 rounded bg-black/80 backdrop-blur-xs border border-white/25 px-1 py-0.5 shadow">
        <span className="text-[8.5px] font-hud font-bold text-cyan-200 leading-none">
          {template.position}
        </span>
        {showTeamLogo ? (
          <img
            src={template.teamLogoUrl}
            alt={template.teamShort}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailedLogoUrl(template.teamLogoUrl ?? null)}
            className="w-3 h-3 object-contain"
          />
        ) : (
          <span className="text-[8px] font-hud font-bold text-slate-300 leading-none">
            {template.teamShort}
          </span>
        )}
      </div>

      <div className="flex items-center gap-0.5">
        {template.isRookie && (
          <span className="px-1 py-0.5 rounded-sm bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-display text-[7.5px] leading-none shadow border border-yellow-100">
            RC
          </span>
        )}
        {template.isLegend && (
          <span className="px-1 py-0.5 rounded-sm bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-600 text-slate-950 font-display text-[7px] leading-none shadow border border-yellow-100">
            HOF
          </span>
        )}
        <span
          className={`px-1 py-0.5 rounded-sm text-[7.5px] font-hud font-bold uppercase leading-none border shadow ${refInfo.badgeColor}`}
        >
          {headerFinishLabel}
        </span>
      </div>
    </div>
  );

  const cardInner = (
    <>
      {/* Variation B Dark-Core Neon Floating Tag cleanly ABOVE card bezel (WCAG AA >= 5.5:1) */}
      {(selected || badgeText) && (
        <div
          className={`pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 z-40 px-2.5 py-[3px] rounded-full text-[9px] font-hud font-extrabold uppercase tracking-wider whitespace-nowrap ${
            badgeText
              ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border border-yellow-100 shadow-[0_0_18px_rgba(251,191,36,0.9)]'
              : abilityActive
                ? 'bg-gradient-to-b from-emerald-700/95 to-emerald-950/95 text-white border border-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.92),inset_0_1px_0_rgba(167,243,208,0.45)]'
                : 'bg-gradient-to-b from-sky-700/95 to-sky-950/95 text-white border border-cyan-300 shadow-[0_0_16px_rgba(56,189,248,0.88),inset_0_1px_0_rgba(186,230,253,0.4)]'
          }`}
        >
          {badgeText ?? (abilityActive ? '★ SYNERGY ON' : 'IN LINEUP')}
        </div>
      )}

      {/* Inner Metallic Card Frame */}
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[8.5px] bg-[#090c14] border border-white/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]">
        {/* Card Artwork Stage (foil overlay scoped cleanly here so dark footer text stays razor-sharp!) */}
        <div
          className="relative flex-1 min-h-0 overflow-hidden flex flex-col"
          style={
            showRealCardArt
              ? {
                  background: `radial-gradient(circle at 50% 35%, ${template.secondaryColor}45, ${template.primaryColor}bb 60%, #090c14 100%)`,
                }
              : {
                  background: isSuper
                    ? 'radial-gradient(circle at 50% 38%, rgba(254,240,138,0.75), rgba(217,119,6,0.92) 55%, #1c1002 100%)'
                    : template.isLegend
                      ? `radial-gradient(circle at 50% 30%, rgba(251,191,36,0.48), ${template.primaryColor}dd 58%, #090c14 100%)`
                      : `radial-gradient(circle at 50% 30%, ${template.secondaryColor}66, ${template.primaryColor}e0 58%, #070b14 100%)`,
                }
          }
        >
          {topOverlayBar}

          {showRealCardArt ? (
            <img
              src={template.cardArtUrl}
              alt={`${template.name} Topps Chrome Card`}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedArtUrl(template.cardArtUrl ?? null)}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <>
              {/* Metallic Chrome Geometric Speed-Stripes Backdrop */}
              <div
                className="pointer-events-none absolute inset-0 opacity-35"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(125deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 2px, transparent 2px, transparent 14px)',
                }}
              />
              <div className="pointer-events-none absolute inset-1 rounded-[6px] border border-white/30 shadow-[inset_0_0_12px_rgba(255,255,255,0.18)]" />

              {/* Topps Chrome Brand Watermark & Jersey Stamp */}
              <div className="relative z-10 flex items-center justify-between px-1.5 pt-6 pointer-events-none">
                <span className="font-display italic text-[8px] tracking-wider bg-gradient-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-transparent drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  Topps CHROME
                </span>
                <span className="text-[7.5px] font-hud font-extrabold text-white/80 drop-shadow">
                  #{template.jerseyNumber}
                </span>
              </div>

              {showTeamLogo && (
                <img
                  src={template.teamLogoUrl}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedLogoUrl(template.teamLogoUrl ?? null)}
                  className="pointer-events-none absolute right-1 top-8 w-14 h-14 object-contain opacity-20"
                />
              )}

              <div className="relative z-10 flex-1 min-h-0 flex items-end justify-center overflow-hidden px-1">
                {showFallbackPhoto ? (
                  <img
                    src={template.photoUrl}
                    alt={`${template.name} Topps Chrome Card`}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedPhotoUrl(template.photoUrl ?? null)}
                    className={
                      template.isCustom
                        ? 'h-full w-full object-cover object-top rounded-t'
                        : 'max-h-[90%] w-auto object-contain object-bottom drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)] scale-110'
                    }
                  />
                ) : (
                  <PlayerIllustration
                    silhouette={template.silhouette}
                    primaryColor={template.primaryColor}
                    secondaryColor={template.secondaryColor}
                    jerseyNumber={template.jerseyNumber}
                    isSuperfractor={isSuper}
                  />
                )}
              </div>
            </>
          )}

          {/* Holographic Foil Overlay scoped cleanly to artwork layer */}
          <div className={`foil-overlay ${refInfo.foilClass}`} />
        </div>

        {/* Dedicated Clean Nameplate + Structured Stat & Playstyle Strip (0 truncated player names or playstyles!) */}
        <div className="relative z-10 bg-[#0b0d13] border-t border-white/20 px-1.5 pt-1 pb-0.5 shrink-0">
          <div className="flex items-center justify-between gap-1">
            <span className="font-display text-[8.75px] tracking-tight xl:text-[10.5px] xl:tracking-normal leading-tight text-white truncate">
              {template.name}
            </span>
            {cardNumLabel && (
              <span className="hidden xl:inline text-[7px] font-hud font-bold text-slate-400 shrink-0 leading-none">
                {cardNumLabel}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-1">
            <span className="text-[6.5px] tracking-tight xl:text-[7px] xl:tracking-wider font-hud font-bold uppercase text-slate-300 truncate leading-none">
              {template.playstyle}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              <span className="px-[3px] xl:px-1 py-[1px] rounded bg-cyan-950/90 border border-cyan-400/50 text-[7.5px] xl:text-[8px] font-hud font-bold text-cyan-200 leading-none tabular-nums">
                {totalBasePts + refInfo.bonusPts}
              </span>
              <span className="px-[3px] xl:px-1 py-[1px] rounded bg-amber-950/90 border border-amber-400/50 text-[7.5px] xl:text-[8px] font-hud font-bold text-amber-200 leading-none tabular-nums">
                +{(template.baseMult + refInfo.bonusMult).toFixed(2)}x
              </span>
            </div>
          </div>
        </div>

        {/* Crisp Legible Ability Footer (unwashed by color-dodge foil) */}
        <div className="relative z-10 bg-gradient-to-b from-[#10131c] to-[#080a0f] border-t border-white/10 px-1.5 py-1 shrink-0">
          <div
            className={`text-[8px] font-hud font-bold leading-tight truncate ${
              abilityActive ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            ★ {template.abilityName}
          </div>
          <p
            title={template.abilityDesc}
            className="text-[8px] leading-[1.18] text-slate-200/90 line-clamp-2 mt-0.5 min-h-[19px]"
          >
            {template.abilityDesc}
          </p>
        </div>
      </div>
    </>
  );

  if (!onClick) {
    return (
      <div
        ref={cardRef as React.RefObject<HTMLDivElement>}
        data-disabled={disabled ? 'true' : undefined}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={shellStyle}
        className={shellClass}
      >
        {cardInner}
      </div>
    );
  }

  return (
    <button
      ref={cardRef as React.RefObject<HTMLButtonElement>}
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={shellStyle}
      className={shellClass}
    >
      {cardInner}
    </button>
  );
};
