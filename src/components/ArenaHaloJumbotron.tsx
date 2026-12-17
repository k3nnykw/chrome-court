import React, { useEffect, useRef, useState } from 'react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { formatCompactScore } from '../utils/formatScore';

interface ArenaHaloJumbotronProps {
  score: number;
  target: number;
  quarter: number;
  isScoring?: boolean;
  lastPlaySlam?: number | null;
}

const TOTAL_SEGMENTS = 24;

function buildSegmentPalette(goalMet: boolean): string[] {
  return Array.from({ length: TOTAL_SEGMENTS }, (_, idx) => {
    const t = idx / (TOTAL_SEGMENTS - 1);
    if (goalMet) {
      const r = Math.round(16 + t * 52);
      const g = Math.round(185 + t * 48);
      const b = Math.round(129 + t * 35);
      return `rgb(${r}, ${g}, ${b})`;
    }
    // Luminous Variation B ramp: ice-cyan -> sky -> warm luminous cream-gold -> championship gold
    if (t <= 0.5) {
      const k = t / 0.5;
      return `rgb(${Math.round(34 + k * 70)}, ${Math.round(211 + k * 14)}, ${Math.round(238 + k * 14)})`;
    }
    if (t <= 0.72) {
      const k = (t - 0.5) / 0.22;
      return `rgb(${Math.round(104 + k * 144)}, ${Math.round(225 + k * 13)}, ${Math.round(252 - k * 82)})`;
    }
    const k = (t - 0.72) / 0.28;
    return `rgb(${Math.round(248 + k * 3)}, ${Math.round(238 - k * 47)}, ${Math.round(170 - k * 134)})`;
  });
}

const NORMAL_SEGMENT_COLORS = buildSegmentPalette(false);
const GOAL_MET_SEGMENT_COLORS = buildSegmentPalette(true);

export const ArenaHaloJumbotron: React.FC<ArenaHaloJumbotronProps> = React.memo(
  ({ score, target, quarter, isScoring = false, lastPlaySlam = null }) => {
    const safeTarget = Math.max(1, target);
    const clampedScore = Math.max(0, Math.min(score, safeTarget));
    const displayScore = useAnimatedNumber(score, score === 0 ? 0 : 440, 0);
    const ratio = Math.min(1, Math.max(0, displayScore / safeTarget));
    const goalMet = score >= safeTarget;
    const litSegments = goalMet
      ? TOTAL_SEGMENTS
      : displayScore > 0
        ? Math.min(TOTAL_SEGMENTS - 1, Math.max(1, Math.round(ratio * TOTAL_SEGMENTS)))
        : 0;
    const palette = goalMet ? GOAL_MET_SEGMENT_COLORS : NORMAL_SEGMENT_COLORS;
    const formattedScore =
      displayScore >= 10_000_000
        ? formatCompactScore(displayScore)
        : displayScore.toLocaleString();
    const formattedTarget = formatCompactScore(safeTarget);
    const scoreSizeClass =
      formattedScore.length >= 8
        ? 'text-[max(14px,7.8cqi)]'
        : 'text-[max(16px,9.2cqi)]';

    const [pulsing, setPulsing] = useState(false);
    const prevScoreRef = useRef(score);
    useEffect(() => {
      if (score !== prevScoreRef.current && score > 0) {
        prevScoreRef.current = score;
        setPulsing(true);
        const id = window.setTimeout(() => setPulsing(false), 380);
        return () => window.clearTimeout(id);
      }
      prevScoreRef.current = score;
      setPulsing(false);
    }, [score]);

    return (
      <div className="relative flex flex-col items-center justify-start w-full select-none -mt-1 lg:-mt-2">
        {/* Dynamic Living Ambient Arena Halo Backglow (pure radial gradient — zero dynamic blur-2xl repaint cost on mobile) */}
        <div
          className={`pointer-events-none absolute top-[14%] left-1/2 -translate-x-1/2 w-[112%] h-[96%] rounded-full transition-all duration-500 motion-reduce:transition-none motion-reduce:scale-100 ${
            pulsing
              ? 'opacity-100 scale-110'
              : isScoring
                ? 'opacity-95 scale-105'
                : 'opacity-80 scale-100'
          }`}
          style={{
            background: goalMet
              ? 'radial-gradient(ellipse 52% 48% at 50% 50%, rgba(52, 211, 153, 0.32) 0%, rgba(251, 191, 36, 0.18) 38%, rgba(16, 185, 129, 0.05) 62%, transparent 76%)'
              : 'radial-gradient(ellipse 46% 44% at 34% 50%, rgba(251, 191, 36, 0.24) 0%, rgba(251, 191, 36, 0.08) 42%, transparent 70%), radial-gradient(ellipse 46% 44% at 66% 50%, rgba(56, 189, 248, 0.24) 0%, rgba(56, 189, 248, 0.08) 42%, transparent 70%)',
          }}
          aria-hidden="true"
        />

        {/* True Photorealistic 3D Sculpted Carbon-Fiber & Brushed-Gunmetal Arena Halo Board with Full Suspension Trusses */}
        <div
          className={`arena-halo-rig relative w-full max-w-[232px] sm:max-w-[380px] md:max-w-[430px] lg:max-w-[450px] xl:max-w-[500px] aspect-[960/544] [container-type:inline-size] transition-transform duration-300 motion-reduce:transition-none motion-reduce:scale-100 ${
            pulsing ? 'scale-[1.018]' : 'scale-100'
          }`}
        >
          <img
            src="./assets/halo-shell.webp"
            alt=""
            aria-hidden="true"
            decoding="async"
            className="pointer-events-none relative z-10 h-full w-full object-contain drop-shadow-[0_20px_34px_rgba(0,0,0,0.88)]"
          />

          {/* Live Curved LED Matrix Display strictly locked inside the recessed dark screen aperture */}
          <div
            className="absolute z-20 overflow-hidden flex flex-col items-center justify-center gap-[0.6cqi] text-center"
            style={{
              left: '13.5%',
              right: '13.5%',
              top: '39.5%',
              bottom: '15.5%',
            }}
          >
            {/* Subtle Fine LED Pixel Pitch Grid */}
            <div
              className="pointer-events-none absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(255,255,255,0.14) 0.7px, transparent 0.7px)',
                backgroundSize: '3.5px 3.5px',
              }}
              aria-hidden="true"
            />

            {/* Subtle Living Glass Scan Sheen across the curved LED glass */}
            <div className="halo-screen-sheen pointer-events-none absolute inset-0" aria-hidden="true" />

            {(goalMet || isScoring || (lastPlaySlam ?? 0) > 0) && (
              <div className="pointer-events-none relative z-10 text-[max(6.5px,1.95cqi)] font-hud font-bold uppercase tracking-[0.14em] sm:tracking-[0.2em] leading-none">
                {goalMet ? (
                  <span className="text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.95)]">
                    <span aria-hidden="true">★ </span>Q{quarter} TARGET CLEARED
                  </span>
                ) : isScoring ? (
                  <span className="text-cyan-300 animate-pulse drop-shadow-[0_0_8px_rgba(56,189,248,0.95)]">
                    <span aria-hidden="true">● </span>LIVE SCORING
                  </span>
                ) : (
                  <span className="text-emerald-300/90">
                    +{formatCompactScore(lastPlaySlam ?? 0)} LAST PLAY
                  </span>
                )}
              </div>
            )}

            {/* Giant Glowing Warm-Gold Rolling Odometer LED Scoreboard Numerals */}
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={`relative z-10 font-display leading-none tracking-tight tabular-nums ${scoreSizeClass} ${
                pulsing ? 'animate-score-pulse' : ''
              } ${goalMet ? 'text-emerald-200' : 'text-[#fff3d1]'}`}
              style={{
                textShadow: goalMet
                  ? '0 0 22px rgba(52,211,153,0.78), 0 2px 6px rgba(0,0,0,0.95)'
                  : pulsing
                    ? '0 0 32px rgba(251,191,36,0.92), 0 0 12px rgba(255,248,220,0.75), 0 2px 6px rgba(0,0,0,0.95)'
                    : '0 0 24px rgba(251,191,36,0.65), 0 0 8px rgba(255,244,210,0.48), 0 2px 6px rgba(0,0,0,0.95)',
              }}
            >
              <span className="sr-only">Quarter score {score.toLocaleString()} points</span>
              <span aria-hidden="true">{formattedScore}</span>
            </div>

            {/* 24-Segment Smooth Cyan-to-Gold LED Target Progress Bar (unclipped LED bloom + shimmer masked strictly to lit segments) */}
            <div
              className="relative z-10 mt-[0.8cqi] w-[74%] rounded-full p-[0.55cqi] bg-black/82 border border-amber-300/60 shadow-[inset_0_2px_6px_rgba(0,0,0,0.95),0_0_12px_rgba(251,191,36,0.24)]"
              role="progressbar"
              aria-label="Quarter target score progress"
              aria-valuenow={clampedScore}
              aria-valuemin={0}
              aria-valuemax={safeTarget}
              aria-valuetext={`${score.toLocaleString()} of ${safeTarget.toLocaleString()} points`}
            >
              <div
                className="grid gap-[0.4cqi] h-[2.15cqi] items-stretch"
                style={{ gridTemplateColumns: `repeat(${TOTAL_SEGMENTS}, minmax(0, 1fr))` }}
              >
                {palette.map((segColor, idx) => {
                  const isLit = idx < litSegments;
                  const isEdge = isLit && idx === litSegments - 1;
                  return (
                    <span
                      key={idx}
                      className="h-full rounded-[1.5px] transition-all duration-200 motion-reduce:transition-none"
                      style={
                        isLit
                          ? {
                              backgroundColor: isEdge ? '#ffffff' : segColor,
                              boxShadow: isEdge
                                ? `0 0 12px #ffffff, 0 0 16px ${segColor}`
                                : `0 0 8px ${segColor}`,
                            }
                          : {
                              backgroundColor: 'rgba(255, 255, 255, 0.085)',
                            }
                      }
                    />
                  );
                })}
              </div>
              {litSegments > 0 && (
                <div
                  className="pointer-events-none absolute inset-y-[0.55cqi] left-[0.55cqi] overflow-hidden rounded-full"
                  style={{ width: `calc((100% - 1.1cqi) * ${litSegments / TOTAL_SEGMENTS})` }}
                  aria-hidden="true"
                >
                  <div className="led-bar-shimmer h-full w-full" />
                </div>
              )}
            </div>

            <div
              className="relative z-10 mt-[1.5cqi] flex items-center justify-center gap-[1.1cqi] text-[max(7.5px,2.45cqi)] font-hud font-bold tracking-[0.14em] sm:tracking-[0.2em] uppercase text-[#f3e3bd] leading-none"
              style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
            >
              <span className="opacity-85">TARGET</span>
              <span className="text-amber-200 tabular-nums" title={`${safeTarget.toLocaleString()} PTS`}>
                {formattedTarget} PTS
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
