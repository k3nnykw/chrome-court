import React, { useEffect, useRef, useState } from 'react';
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

  useEffect(() => {
    if (disabled) {
      setTilt({ rx: 0, ry: 0, mx: 50, my: 50 });
    }
  }, [disabled]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!cardRef.current || disabled) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 18;
    const rx = (0.5 - py) * 16;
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

  // Authentic vertical trading card silhouette (scales crisply for iPhone, iPad & Desktop)
  const sizeClass = compact
    ? 'w-[138px] sm:w-[152px] h-[238px] sm:h-[256px]'
    : 'w-[144px] sm:w-[164px] xl:w-[162px] 2xl:w-[174px] h-[248px] sm:h-[274px] xl:h-[272px] 2xl:h-[288px]';

  const headerFinishLabel =
    card.serialNumber && refInfo.serialMax
      ? `${card.serialNumber}/${refInfo.serialMax}`
      : (compact || template.isRookie || template.isLegend) && refInfo.shortName === 'REFRACTOR'
        ? 'REFR'
        : refInfo.shortName;

  if (faceDown) {
    const canReveal = Boolean(onClick) && !disabled;
    const faceDownClass = `${canReveal ? 'group ' : ''}relative ${sizeClass} rounded-xl p-[4px] bg-gradient-to-br from-slate-300 via-cyan-300 to-amber-300 shadow-[0_12px_30px_rgba(0,0,0,0.65)] transition-all duration-300 ${
      disabled
        ? 'opacity-65 cursor-not-allowed'
        : onClick
          ? 'hover:-translate-y-2 hover:scale-105 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300'
          : 'cursor-default'
    }`;
    const faceDownInner = (
      <div className="relative h-full w-full rounded-[9px] bg-[#0b132b] overflow-hidden flex flex-col items-center justify-center border border-white/25">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(56,189,248,0.28),transparent_65%)]" />
        <div className="absolute inset-2 rounded-lg border border-amber-400/35 border-dashed" />
        <div className="relative z-10 text-center px-3">
          <div className="text-[10px] font-hud tracking-[0.25em] text-cyan-300 font-bold mb-1">
            TOPPS
          </div>
          <div className="font-display text-lg tracking-wider bg-gradient-to-r from-cyan-200 via-white to-amber-300 bg-clip-text text-transparent">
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
          selected ? '-14px' : highlighting ? '-8px' : '0px'
        }) scale(${highlighting ? 1.05 : selected ? 1.02 : 1})`,
    '--mx': `${activeTilt.mx}%`,
    '--my': `${activeTilt.my}%`,
  } as React.CSSProperties;

  const shellClass = `chrome-card-shell group relative ${sizeClass} rounded-xl p-[4px] text-left select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
    disabled ? 'opacity-65 cursor-not-allowed' : onClick ? 'cursor-pointer' : 'cursor-default'
  } bg-gradient-to-br ${refInfo.borderGradient} ${
    highlighting
      ? 'ring-4 ring-amber-300 shadow-[0_0_38px_rgba(251,191,36,0.95),0_20px_38px_rgba(0,0,0,0.88)] z-30'
      : selected
        ? abilityActive
          ? 'ring-2 ring-emerald-300 shadow-[0_20px_38px_rgba(0,0,0,0.86),0_0_26px_rgba(52,211,153,0.52)] z-20'
          : 'ring-2 ring-cyan-300 shadow-[0_20px_38px_rgba(0,0,0,0.86),0_0_24px_rgba(56,189,248,0.5)] z-20'
        : isSuper
          ? 'shadow-[0_16px_32px_rgba(0,0,0,0.82),0_0_24px_rgba(251,191,36,0.5)]'
          : 'shadow-[0_16px_30px_rgba(0,0,0,0.84),0_4px_10px_rgba(0,0,0,0.65)]'
  }`;

  const cardInner = (
    <>
      {/* Selected or Scoring Floating Tag */}
      {(selected || badgeText) && (
        <div
          className={`pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full text-[9.5px] font-hud font-bold uppercase tracking-wider whitespace-nowrap ${
            badgeText
              ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border border-yellow-100 shadow-[0_0_16px_rgba(251,191,36,0.85)] animate-bounce'
              : abilityActive
                ? 'bg-emerald-950/95 text-emerald-200 border border-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.85),inset_0_1px_0_rgba(167,243,208,0.45)]'
                : 'bg-cyan-950/95 text-cyan-200 border border-cyan-400 shadow-[0_0_14px_rgba(56,189,248,0.75),inset_0_1px_0_rgba(165,243,252,0.4)]'
          }`}
        >
          {badgeText ?? (abilityActive ? '★ SYNERGY ON' : 'IN LINEUP')}
        </div>
      )}

      {/* Inner Metallic Card Frame */}
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[9px] bg-[#090d1a] border border-white/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)]">
        {showRealCardArt ? (
          /* === AUTHENTIC REAL TOPPS / TOPPS CHROME CARD ART === */
          <div
            className="relative flex-1 min-h-[156px] overflow-hidden"
            style={{
              background: `radial-gradient(circle at 50% 35%, ${template.secondaryColor}45, ${template.primaryColor}bb 60%, #090d1a 100%)`,
            }}
          >
            <img
              src={template.cardArtUrl}
              alt={`${template.name} Topps Chrome Card`}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedArtUrl(template.cardArtUrl ?? null)}
              className="h-full w-full object-cover object-top"
            />

            {/* Minimal Top Overlay Pills (Position + Team left, RC/HOF + Refractor Tier right) */}
            <div className="absolute top-1 left-1 right-1 z-20 flex items-center justify-between gap-1 pointer-events-none">
              <div className="flex items-center gap-0.5 rounded bg-slate-950/85 backdrop-blur-xs border border-white/25 px-1 py-0.5 shadow">
                <span className="text-[9px] font-hud font-bold text-cyan-200 leading-none">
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
                  <span className="px-1 py-0.5 rounded-sm bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-display text-[8px] leading-none shadow border border-yellow-100">
                    RC
                  </span>
                )}
                {template.isLegend && (
                  <span className="px-1 py-0.5 rounded-sm bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-600 text-slate-950 font-display text-[7.5px] leading-none shadow border border-yellow-100">
                    HOF
                  </span>
                )}
                <span
                  className={`px-1 py-0.5 rounded-sm text-[8px] font-hud font-bold uppercase leading-none border shadow ${refInfo.badgeColor}`}
                >
                  {headerFinishLabel}
                </span>
              </div>
            </div>

            {/* Crisp Playstyle & Set Number Micro-Pills anchored bottom of real card art */}
            <div className="absolute bottom-1 left-1 right-1 z-20 flex items-center justify-between gap-1 pointer-events-none">
              <span className="px-1.5 py-0.5 rounded bg-slate-950/85 backdrop-blur-xs border border-white/20 text-[7.5px] font-hud font-bold uppercase tracking-wide text-slate-100 leading-none shadow">
                {template.playstyle}
              </span>
              {cardNumLabel && (
                <span className="px-1 py-0.5 rounded bg-slate-950/85 backdrop-blur-xs border border-white/20 text-[7.5px] font-hud font-bold text-slate-300 leading-none shadow">
                  {cardNumLabel}
                </span>
              )}
            </div>

            {/* Subtle bottom vignette into stats bar */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-slate-950/85 to-transparent" />
          </div>
        ) : (
          /* === AUTHENTIC 2025-26 TOPPS CHROME METALLIC CARD FRAME === */
          <div
            className="relative flex-1 min-h-[156px] overflow-hidden flex flex-col"
            style={{
              background: isSuper
                ? 'radial-gradient(circle at 50% 38%, rgba(254,240,138,0.75), rgba(217,119,6,0.92) 55%, #1c1002 100%)'
                : template.isLegend
                  ? `radial-gradient(circle at 50% 30%, rgba(251,191,36,0.48), ${template.primaryColor}dd 58%, #090d1a 100%)`
                  : `radial-gradient(circle at 50% 30%, ${template.secondaryColor}66, ${template.primaryColor}e0 58%, #070b16 100%)`,
            }}
          >
            {/* Metallic Chrome Geometric Speed-Stripes Backdrop */}
            <div
              className="pointer-events-none absolute inset-0 opacity-35"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(125deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 2px, transparent 2px, transparent 14px)',
              }}
            />
            <div className="pointer-events-none absolute inset-1 rounded-[7px] border border-white/35 shadow-[inset_0_0_14px_rgba(255,255,255,0.2)]" />

            {/* Top Metallic Header Bar: Position + Team Logo left, RC/HOF + Refractor right */}
            <div className="relative z-20 flex items-center justify-between gap-1 px-1.5 pt-1.5">
              <div className="flex items-center gap-1 rounded bg-slate-950/80 backdrop-blur-xs border border-white/25 px-1 py-0.5 shadow">
                <span className="text-[9px] font-hud font-bold text-cyan-200 leading-none">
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
                  <span className="text-[8.5px] font-hud font-bold text-slate-300 leading-none">
                    {template.teamShort}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-0.5">
                {template.isRookie && (
                  <span className="px-1 py-0.5 rounded-sm bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-display text-[8px] leading-none shadow border border-yellow-100">
                    RC
                  </span>
                )}
                {template.isLegend && (
                  <span className="px-1 py-0.5 rounded-sm bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-600 text-slate-950 font-display text-[7.5px] leading-none shadow border border-yellow-100">
                    HOF
                  </span>
                )}
                <span
                  className={`px-1 py-0.5 rounded-sm text-[8px] font-hud font-bold uppercase leading-none border shadow ${refInfo.badgeColor}`}
                >
                  {headerFinishLabel}
                </span>
              </div>
            </div>

            {/* Authentic Topps Chrome Brand Watermark & Jersey Stamp */}
            <div className="relative z-10 flex items-center justify-between px-2 pt-0.5 pointer-events-none">
              <span className="font-display italic text-[8.5px] tracking-wider bg-gradient-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-transparent drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                Topps CHROME
              </span>
              <span className="text-[8px] font-hud font-extrabold text-white/80 drop-shadow">
                #{template.jerseyNumber}
              </span>
            </div>

            {/* Subtle Watermark Team Logo Behind Player */}
            {showTeamLogo && (
              <img
                src={template.teamLogoUrl}
                alt=""
                aria-hidden="true"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setFailedLogoUrl(template.teamLogoUrl ?? null)}
                className="pointer-events-none absolute right-1 top-8 w-16 h-16 object-contain opacity-20"
              />
            )}

            {/* Player Portrait / Action Photo */}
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
                      : 'max-h-[138px] w-auto object-contain object-bottom drop-shadow-[0_6px_12px_rgba(0,0,0,0.8)] scale-110'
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

            {/* Bottom Chrome Vignette + Playstyle & Official Set # */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-slate-950/90 to-transparent z-10" />
            <div className="absolute bottom-1 left-1.5 right-1.5 z-20 flex items-center justify-between gap-1 pointer-events-none">
              <span className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/25 text-[7.5px] font-hud font-bold uppercase tracking-wide text-slate-100 leading-none shadow">
                {template.playstyle}
              </span>
              {cardNumLabel && (
                <span className="px-1 py-0.5 rounded bg-slate-950/85 border border-white/20 text-[7.5px] font-hud font-bold text-slate-300 leading-none shadow">
                  {cardNumLabel}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Dedicated Clean Stats Strip (PTS + MULT) */}
        <div className="relative z-10 flex items-center justify-between gap-1 px-1.5 py-1 bg-slate-950/95 border-t border-white/15 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <span className="font-display text-[10px] leading-none text-white truncate">
              {template.name}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="px-1 py-0.5 rounded bg-cyan-950 border border-cyan-400/55 text-[8.5px] font-hud font-bold text-cyan-200 leading-none">
              {totalBasePts + refInfo.bonusPts}
            </span>
            <span className="px-1 py-0.5 rounded bg-amber-950 border border-amber-400/55 text-[8.5px] font-hud font-bold text-amber-200 leading-none">
              +{(template.baseMult + refInfo.bonusMult).toFixed(2)}x
            </span>
          </div>
        </div>

        {/* Sleek Ability Box */}
        <div
          className={`relative z-10 bg-gradient-to-b from-slate-900/95 to-slate-950 shrink-0 ${
            compact ? 'px-1.5 py-1' : 'px-2 py-1'
          }`}
        >
          <div
            className={`text-[8px] font-hud font-bold leading-tight truncate ${
              abilityActive ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            ★ {template.abilityName}
          </div>
          <p className="text-[7.5px] leading-[1.16] text-slate-300 line-clamp-3 mt-0.5 min-h-[18px]">
            {template.abilityDesc}
          </p>
        </div>

        {/* Interactive Holographic Foil Overlay */}
        <div className={`foil-overlay ${refInfo.foilClass}`} />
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
