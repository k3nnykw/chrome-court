import React, { useEffect, useRef, useState } from 'react';
import { REFRACTORS } from '../data/refractors';
import { CardInstance } from '../types/game';
import { sfx } from '../utils/sound';
import { PlayerIllustration } from './PlayerIllustration';

interface ChromeCardProps {
  card: CardInstance;
  selected?: boolean;
  abilityActive?: boolean;
  disabled?: boolean;
  highlighting?: boolean;
  compact?: boolean;
  faceDown?: boolean;
  flipReveal?: boolean;
  fanAngleDeg?: number;
  fanOffsetY?: number;
  panPosition?: number;
  scorePopText?: string;
  scorePopKey?: string | number;
  lazyImage?: boolean;
  onClick?: () => void;
  onSelectCard?: (uid: string, panPosition: number) => void;
  badgeText?: string;
}

export const ChromeCard: React.FC<ChromeCardProps> = React.memo(
  ({
    card,
    selected = false,
    abilityActive = false,
    disabled = false,
    highlighting = false,
    compact = false,
    faceDown = false,
    flipReveal = false,
    fanAngleDeg = 0,
    fanOffsetY = 0,
    panPosition = 0,
    scorePopText,
    scorePopKey,
    lazyImage = false,
    onClick,
    onSelectCard,
    badgeText,
  }) => {
    const cardRef = useRef<HTMLElement>(null);
    const [failedArtUrl, setFailedArtUrl] = useState<string | null>(null);
    const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
    const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
    const [isFlipping, setIsFlipping] = useState(false);
    const [activePop, setActivePop] = useState<{ key: string | number; text: string } | null>(null);
    const prevFlipRevealRef = useRef(flipReveal);
    const popTimerRef = useRef<number | null>(null);
    const flipTimerRef = useRef<number | null>(null);

    // Always-fresh layout ref so the rAF spring closure never writes stale selected/disabled/fan transforms
    const layoutRef = useRef({
      selected,
      highlighting,
      disabled,
      fanAngleDeg,
      fanOffsetY,
      isFlipping: false,
    });
    layoutRef.current = {
      selected,
      highlighting,
      disabled,
      fanAngleDeg,
      fanOffsetY,
      isFlipping,
    };

    // Zero-React-re-render damped spring 3D tilt state (60/120Hz silky inertia via direct DOM transforms)
    const springRef = useRef({
      rx: 0,
      ry: 0,
      mx: 50,
      my: 50,
      targetRx: 0,
      targetRy: 0,
      targetMx: 50,
      targetMy: 50,
      hovering: false,
      rafId: 0,
      lastTs: 0,
    });

    const refInfo = REFRACTORS[card.refractor];
    const { template } = card;
    const totalBasePts = template.basePts + card.bonusPermanentPts;
    const isSuper = card.refractor === 'superfractor';
    const isHighTierFoil = refInfo.tierIndex >= 4;

    const showRealCardArt = Boolean(template.cardArtUrl) && failedArtUrl !== template.cardArtUrl;
    const showFallbackPhoto = Boolean(template.photoUrl) && failedPhotoUrl !== template.photoUrl;
    const showTeamLogo = Boolean(template.teamLogoUrl) && failedLogoUrl !== template.teamLogoUrl;
    const cardNumLabel = template.cardNumber
      ? `#${template.cardNumber}${template.isUpdateSP ? ' SP' : ''}`
      : null;

    const applyTransform = (rx: number, ry: number, mx: number, my: number, hovered: boolean) => {
      const el = cardRef.current;
      const layout = layoutRef.current;
      if (!el || layout.isFlipping) return;
      const effHover = !layout.disabled && hovered;
      const effectiveFanRot = layout.selected || layout.highlighting || effHover ? 0 : layout.fanAngleDeg;
      const effectiveFanY = layout.selected || layout.highlighting || effHover ? 0 : layout.fanOffsetY;
      const liftY = layout.selected ? -12 : layout.highlighting ? -8 : effHover ? -5 : effectiveFanY;
      const scale = layout.highlighting ? 1.05 : layout.selected ? 1.02 : effHover ? 1.015 : 1;

      const isFlatRest =
        !layout.selected &&
        !layout.highlighting &&
        !effHover &&
        Math.abs(rx) < 0.05 &&
        Math.abs(ry) < 0.05 &&
        Math.abs(effectiveFanRot) < 0.05 &&
        Math.abs(liftY) < 0.1;

      if (isFlatRest) {
        el.style.transform = '';
      } else {
        el.style.transform = `perspective(820px) translateY(${liftY.toFixed(1)}px) rotateZ(${effectiveFanRot.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      }
      el.style.setProperty('--mx', `${mx.toFixed(1)}%`);
      el.style.setProperty('--my', `${my.toFixed(1)}%`);
    };

    const startSpring = () => {
      const s = springRef.current;
      if (s.rafId || layoutRef.current.disabled || layoutRef.current.isFlipping) return;
      if (cardRef.current) cardRef.current.style.transition = 'box-shadow 200ms ease';
      s.lastTs = performance.now();
      const step = (now: number) => {
        if (layoutRef.current.disabled || layoutRef.current.isFlipping) {
          s.rafId = 0;
          if (cardRef.current) cardRef.current.style.transition = '';
          return;
        }
        const dt = Math.min(0.05, Math.max(0.004, (now - s.lastTs) / 1000));
        s.lastTs = now;
        const factor = 1 - Math.exp(-16 * dt);

        s.rx += (s.targetRx - s.rx) * factor;
        s.ry += (s.targetRy - s.ry) * factor;
        s.mx += (s.targetMx - s.mx) * factor;
        s.my += (s.targetMy - s.my) * factor;

        applyTransform(s.rx, s.ry, s.mx, s.my, s.hovering);

        // Settle whenever spring converges to target (even while stationary hovered — zero idle 120fps spin)
        const settled =
          Math.abs(s.rx - s.targetRx) < 0.05 &&
          Math.abs(s.ry - s.targetRy) < 0.05 &&
          Math.abs(s.mx - s.targetMx) < 0.2 &&
          Math.abs(s.my - s.targetMy) < 0.2;

        if (settled) {
          s.rx = s.targetRx;
          s.ry = s.targetRy;
          s.mx = s.targetMx;
          s.my = s.targetMy;
          applyTransform(s.rx, s.ry, s.mx, s.my, s.hovering);
          if (cardRef.current) cardRef.current.style.transition = '';
          s.rafId = 0;
          return;
        }
        s.rafId = window.requestAnimationFrame(step);
      };
      s.rafId = window.requestAnimationFrame(step);
    };

    const finishFlipReveal = () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
        flipTimerRef.current = null;
      }
      setIsFlipping(false);
      layoutRef.current.isFlipping = false;
      const s = springRef.current;
      applyTransform(s.rx, s.ry, s.mx, s.my, s.hovering);
    };

    const handleFlipAnimationEnd = (e: React.AnimationEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget || e.animationName !== 'card3DFlip') return;
      finishFlipReveal();
    };

    // Transient 3D flip arm/clear — ref-tracked timer is NOT cancelled when flipReveal returns false early,
    // so background tabs / dynamic reduced-motion can never latch animate-card-3d-flip over inline spring transforms
    useEffect(() => {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (flipReveal && !prevFlipRevealRef.current && !reducedMotion) {
        if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
        setIsFlipping(true);
        layoutRef.current.isFlipping = true;
        if (cardRef.current) cardRef.current.style.transform = '';
        flipTimerRef.current = window.setTimeout(() => {
          finishFlipReveal();
        }, 510);
      }
      prevFlipRevealRef.current = flipReveal;
    }, [flipReveal]);

    // Transient floating score popup chip — ref-tracked timer is NOT cancelled when highlighting flips false early,
    // so reduced-motion never freezes a stale popup visible over the card
    useEffect(() => {
      if (!highlighting || !scorePopText) return;
      if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
      const key = scorePopKey ?? `${scorePopText}_${Date.now()}`;
      setActivePop({ key, text: scorePopText });
      popTimerRef.current = window.setTimeout(() => {
        popTimerRef.current = null;
        setActivePop((curr) => (curr?.key === key ? null : curr));
      }, 480);
    }, [highlighting, scorePopText, scorePopKey]);

    useEffect(() => {
      return () => {
        if (popTimerRef.current !== null) {
          window.clearTimeout(popTimerRef.current);
          popTimerRef.current = null;
        }
        if (flipTimerRef.current !== null) {
          window.clearTimeout(flipTimerRef.current);
          flipTimerRef.current = null;
        }
      };
    }, []);

    // Keep resting/selected/highlighting/fan transform synchronized when props change
    useEffect(() => {
      const s = springRef.current;
      if (disabled) {
        if (s.rafId) {
          window.cancelAnimationFrame(s.rafId);
          s.rafId = 0;
        }
        s.hovering = false;
        s.rx = 0;
        s.ry = 0;
        s.targetRx = 0;
        s.targetRy = 0;
        s.mx = 50;
        s.my = 50;
        s.targetMx = 50;
        s.targetMy = 50;
        if (cardRef.current) {
          cardRef.current.style.transition = '';
          delete cardRef.current.dataset.tilting;
        }
      }
      applyTransform(disabled ? 0 : s.rx, disabled ? 0 : s.ry, s.mx, s.my, !disabled && s.hovering);
    }, [selected, highlighting, disabled, fanAngleDeg, fanOffsetY, faceDown, isFlipping]);

    useEffect(() => {
      const s = springRef.current;
      return () => {
        if (s.rafId) {
          window.cancelAnimationFrame(s.rafId);
          s.rafId = 0;
        }
      };
    }, []);

    const updateTiltFromPointer = (clientX: number, clientY: number) => {
      if (!cardRef.current || disabled || layoutRef.current.isFlipping) return;
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) return;

      const rect = cardRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const s = springRef.current;
      s.hovering = true;
      cardRef.current.dataset.tilting = 'true';
      s.targetRy = (px - 0.5) * 18;
      s.targetRx = (0.5 - py) * 15;
      s.targetMx = px * 100;
      s.targetMy = py * 100;
      startSpring();
    };

    const resetTilt = () => {
      const s = springRef.current;
      if (cardRef.current) delete cardRef.current.dataset.tilting;
      if (!s.hovering && !s.rafId) return;
      s.hovering = false;
      s.targetRx = 0;
      s.targetRy = 0;
      s.targetMx = 50;
      s.targetMy = 50;
      if (layoutRef.current.isFlipping) {
        s.rx = 0;
        s.ry = 0;
        s.mx = 50;
        s.my = 50;
        return;
      }
      startSpring();
    };

    const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
      if (disabled || e.pointerType !== 'mouse') return;
      if (onClick || onSelectCard) sfx.playCardHover(panPosition);
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) return;
      if (layoutRef.current.isFlipping) return;
      springRef.current.hovering = true;
      if (cardRef.current) cardRef.current.dataset.tilting = 'true';
      startSpring();
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
      if (disabled || e.pointerType === 'mouse') return;
      updateTiltFromPointer(e.clientX, e.clientY);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
      if (disabled) return;
      if (e.pointerType !== 'mouse' && !springRef.current.hovering) return;
      updateTiltFromPointer(e.clientX, e.clientY);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse') resetTilt();
    };

    const handlePointerLeave = () => {
      resetTilt();
    };

    // Monotonic responsive card silhouette: keeps compact scoring cards sleeker than hand cards so 1024x768 & 1280x800 live scoring never collide
    const sizeClass = compact
      ? 'w-[122px] sm:w-[132px] xl:w-[144px] h-[196px] sm:h-[214px] xl:h-[234px]'
      : 'w-[122px] sm:w-[132px] xl:w-[154px] 2xl:w-[172px] h-[196px] sm:h-[226px] xl:h-[246px] 2xl:h-[284px]';

    const headerFinishLabel =
      card.serialNumber && refInfo.serialMax
        ? `${card.serialNumber}/${refInfo.serialMax}`
        : (compact || template.isRookie || template.isLegend) && refInfo.shortName === 'REFRACTOR'
          ? 'REFR'
          : refInfo.shortName === 'PURPLE WAVE /75'
            ? 'WAVE /75'
            : refInfo.shortName;

    const hasAction = Boolean(onClick || onSelectCard);
    const handleClick = onClick
      ? onClick
      : onSelectCard
        ? () => onSelectCard(card.uid, panPosition)
        : undefined;

    if (faceDown) {
      const canReveal = hasAction && !disabled;
      const faceDownClass = `${canReveal ? 'group ' : ''}relative ${sizeClass} rounded-xl p-[4px] bg-gradient-to-br from-slate-400 via-amber-200 to-slate-500 shadow-[0_14px_30px_rgba(0,0,0,0.78)] transition-all motion-reduce:transition-none duration-300 ${
        disabled
          ? 'opacity-65 cursor-not-allowed'
          : hasAction
            ? 'hover:-translate-y-2 hover:scale-105 motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300'
            : 'cursor-default'
      }`;
      const faceDownInner = (
        <div className="relative h-full w-full rounded-[9px] bg-[#0e0c0b] overflow-hidden flex flex-col items-center justify-center border border-amber-200/30">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(251,191,36,0.24),transparent_65%)]" />
          <div className="slab-crystal-sheen pointer-events-none absolute inset-0 opacity-75" />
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
                TAP TO FLIP
              </div>
            )}
          </div>
        </div>
      );
      if (!handleClick) {
        return (
          <div data-disabled={disabled ? 'true' : undefined} className={faceDownClass}>
            {faceDownInner}
          </div>
        );
      }
      return (
        <button type="button" disabled={disabled} onClick={handleClick} className={faceDownClass}>
          {faceDownInner}
        </button>
      );
    }

    const shellClass = `chrome-card-shell group relative ${sizeClass} rounded-xl p-[3.5px] text-left select-none outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:z-30 ${
      isFlipping ? 'animate-card-3d-flip' : ''
    } ${
      disabled ? 'opacity-65 cursor-not-allowed' : hasAction ? 'cursor-pointer' : 'cursor-default'
    } bg-gradient-to-br ${refInfo.borderGradient} ${
      highlighting
        ? 'ring-3 ring-amber-300 shadow-[0_0_38px_rgba(251,191,36,0.95),0_20px_38px_rgba(0,0,0,0.88)] z-30'
        : selected
          ? abilityActive
            ? 'ring-2 ring-emerald-300 shadow-[0_18px_36px_rgba(0,0,0,0.88),0_0_28px_rgba(16,185,129,0.68)] z-20'
            : 'ring-2 ring-cyan-300 shadow-[0_18px_36px_rgba(0,0,0,0.88),0_0_24px_rgba(56,189,248,0.58)] z-20'
          : isSuper
            ? 'shadow-[0_16px_32px_rgba(0,0,0,0.84),0_0_26px_rgba(251,191,36,0.55)]'
            : 'shadow-[0_16px_28px_rgba(0,0,0,0.86),0_4px_10px_rgba(0,0,0,0.65)]'
    }`;

    const topOverlayBar = (
      <div className="absolute top-1 left-1 right-1 z-20 flex items-center justify-between gap-1 pointer-events-none">
        <div className="flex items-center gap-0.5 rounded bg-black/88 border border-white/25 px-1 py-0.5 shadow">
          <span className="text-[8.5px] font-hud font-bold text-cyan-200 leading-none">
            {template.position}
          </span>
          {showTeamLogo ? (
            <img
              src={template.teamLogoUrl}
              alt={template.teamShort}
              loading={lazyImage ? 'lazy' : undefined}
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

        {/* Dynamic Floating Score Delta Popoff cleanly ABOVE the -top-6 SCORING! badge without touching CenterComboBanner */}
        {activePop && (
          <div
            key={activePop.key}
            className="animate-score-float pointer-events-none absolute -top-[44px] left-1/2 -translate-x-1/2 z-40 rounded-full border border-yellow-100/80 bg-[#0b0e18]/94 px-2 py-[2px] font-display text-[10px] leading-none tracking-wide text-amber-200 whitespace-nowrap shadow-[0_0_16px_rgba(251,191,36,0.82)]"
          >
            {activePop.text}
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
                loading={lazyImage ? 'lazy' : undefined}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setFailedArtUrl(template.cardArtUrl ?? null)}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <>
                <div
                  className="pointer-events-none absolute inset-0 opacity-35"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(125deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 2px, transparent 2px, transparent 14px)',
                  }}
                />
                <div className="pointer-events-none absolute inset-1 rounded-[6px] border border-white/30 shadow-[inset_0_0_12px_rgba(255,255,255,0.18)]" />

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
                    loading={lazyImage ? 'lazy' : undefined}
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
                      loading={lazyImage ? 'lazy' : undefined}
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

            {/* Dynamic Holographic Spectral Foil Overlay + Living Ambient Sweep on High-Tier Refractors */}
            <div className={`foil-overlay z-10 ${refInfo.foilClass}`} />
            {(isHighTierFoil || selected || highlighting) && (
              <div
                className={`card-living-glint pointer-events-none absolute inset-0 z-10 ${
                  highlighting ? 'opacity-95' : isSuper ? 'opacity-85' : 'opacity-55'
                }`}
                aria-hidden="true"
              />
            )}

            {(card.prestigeLevel ?? 0) > 0 && (
              <div
                aria-label={`Prestige level ${card.prestigeLevel}`}
                className="pointer-events-none absolute bottom-1 right-1 z-20 rounded-sm bg-black/88 border border-amber-300/80 px-1 py-[1px] text-[7.5px] font-hud font-extrabold leading-none text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.55)] tabular-nums"
              >
                ★ P{card.prestigeLevel}
              </div>
            )}
          </div>

          {/* Dedicated Clean Nameplate + Structured Stat & Playstyle Strip */}
          <div className="relative z-10 bg-[#0b0d13] border-t border-white/20 px-1.5 pt-1 pb-0.5 shrink-0">
            <div className="flex items-center justify-between gap-1">
              <span className="font-display text-[8.75px] tracking-tight xl:text-[10.5px] xl:tracking-normal leading-tight text-white truncate">
                {template.name}
              </span>
              {cardNumLabel && (
                <span className="text-[6.5px] xl:text-[7px] font-hud font-bold text-slate-400 shrink-0 leading-none">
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

          {/* Crisp Legible Ability Footer */}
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

    if (!handleClick) {
      return (
        <div
          ref={cardRef as React.RefObject<HTMLDivElement>}
          data-disabled={disabled ? 'true' : undefined}
          onPointerEnter={handlePointerEnter}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerLeave}
          onPointerLeave={handlePointerLeave}
          onAnimationEnd={isFlipping ? handleFlipAnimationEnd : undefined}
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
        onClick={handleClick}
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerLeave}
        onPointerLeave={handlePointerLeave}
        onAnimationEnd={isFlipping ? handleFlipAnimationEnd : undefined}
        className={shellClass}
      >
        {cardInner}
      </button>
    );
  }
);
