import React, { useEffect, useRef, useState } from 'react';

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
    // Luminous Variation B ramp: ice-cyan -> sky -> warm luminous cream-gold -> championship gold (no muddy sage midpoint)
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

export const ArenaHaloJumbotron: React.FC<ArenaHaloJumbotronProps> = ({
  score,
  target,
  quarter,
  isScoring = false,
  lastPlaySlam = null,
}) => {
  const safeTarget = Math.max(1, target);
  const clampedScore = Math.max(0, Math.min(score, safeTarget));
  const ratio = Math.min(1, Math.max(0, score / safeTarget));
  const goalMet = score >= safeTarget;
  const litSegments = goalMet
    ? TOTAL_SEGMENTS
    : score > 0
      ? Math.min(TOTAL_SEGMENTS - 1, Math.max(1, Math.round(ratio * TOTAL_SEGMENTS)))
      : 0;
  const palette = goalMet ? GOAL_MET_SEGMENT_COLORS : NORMAL_SEGMENT_COLORS;

  const [pulsing, setPulsing] = useState(false);
  const prevScoreRef = useRef(score);
  useEffect(() => {
    if (score !== prevScoreRef.current && score > 0) {
      prevScoreRef.current = score;
      setPulsing(true);
      const id = window.setTimeout(() => setPulsing(false), 320);
      return () => window.clearTimeout(id);
    }
    prevScoreRef.current = score;
  }, [score]);

  return (
    <div className="relative flex flex-col items-center justify-start w-full select-none -mt-1 lg:-mt-2">
      {/* Ambient Arena Halo Backglow radiating softly behind the 3D sculpted housing */}
      <div
        className="pointer-events-none absolute top-[28%] left-1/2 -translate-x-1/2 w-[90%] h-[68%] rounded-full blur-2xl opacity-80"
        style={{
          background:
            'radial-gradient(ellipse at 30% 50%, rgba(251, 191, 36, 0.28), transparent 60%), radial-gradient(ellipse at 70% 50%, rgba(56, 189, 248, 0.28), transparent 60%)',
        }}
        aria-hidden="true"
      />

      {/* True Photorealistic 3D Sculpted Carbon-Fiber & Brushed-Gunmetal Arena Halo Board */}
      <div className="relative w-full max-w-[344px] sm:max-w-[430px] lg:max-w-[450px] xl:max-w-[500px] aspect-[960/544] [container-type:inline-size]">
        <img
          src="./assets/halo-shell.webp"
          alt=""
          aria-hidden="true"
          decoding="async"
          className="pointer-events-none relative z-10 h-full w-full object-contain drop-shadow-[0_20px_34px_rgba(0,0,0,0.88)] max-lg:[mask-image:linear-gradient(to_bottom,transparent_0%,black_22%)] max-lg:[-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,black_22%)]"
        />

        {/* Live Curved LED Matrix Display strictly locked inside the recessed dark screen aperture */}
        <div
          className="absolute z-20 overflow-hidden flex flex-col items-center justify-center text-center"
          style={{
            left: '13.5%',
            right: '13.5%',
            top: '39.5%',
            bottom: '15.5%',
          }}
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.14) 0.7px, transparent 0.7px)',
              backgroundSize: '3.5px 3.5px',
            }}
            aria-hidden="true"
          />

          {(goalMet || isScoring || (lastPlaySlam ?? 0) > 0) && (
            <div className="pointer-events-none absolute top-[4%] inset-x-0 z-10 text-[max(8px,2cqi)] font-hud font-bold uppercase tracking-[0.2em] leading-none">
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
                  +{lastPlaySlam?.toLocaleString()} LAST PLAY
                </span>
              )}
            </div>
          )}

          {/* Giant Glowing Warm-Gold LED Scoreboard Numerals */}
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={`relative z-10 font-display leading-none tracking-tight tabular-nums text-[9.6cqi] mt-[2.4cqi] ${
              pulsing ? 'animate-score-pulse' : ''
            } ${goalMet ? 'text-emerald-200' : 'text-[#fff3d1]'}`}
            style={{
              textShadow: goalMet
                ? '0 0 22px rgba(52,211,153,0.78), 0 2px 6px rgba(0,0,0,0.95)'
                : '0 0 24px rgba(251,191,36,0.65), 0 0 8px rgba(255,244,210,0.48), 0 2px 6px rgba(0,0,0,0.95)',
            }}
          >
            <span className="sr-only">Quarter score </span>
            {score.toLocaleString()}
            <span className="sr-only"> points</span>
          </div>

          {/* 24-Segment Smooth Cyan-to-Gold LED Target Progress Bar */}
          <div
            className="relative z-10 mt-[1.8cqi] w-[74%] rounded-full p-[0.55cqi] bg-black/82 border border-amber-300/60 shadow-[inset_0_2px_6px_rgba(0,0,0,0.95),0_0_12px_rgba(251,191,36,0.24)]"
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
                return (
                  <span
                    key={idx}
                    className="h-full rounded-[1.5px] transition-all duration-300"
                    style={
                      isLit
                        ? {
                            backgroundColor: segColor,
                            boxShadow: `0 0 8px ${segColor}`,
                          }
                        : {
                            backgroundColor: 'rgba(255, 255, 255, 0.085)',
                          }
                    }
                  />
                );
              })}
            </div>
          </div>

          <div
            className="relative z-10 mt-[1.5cqi] flex items-center justify-center gap-[1.1cqi] text-[2.45cqi] font-hud font-bold tracking-[0.2em] uppercase text-[#f3e3bd] leading-none"
            style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
          >
            <span className="opacity-85">TARGET</span>
            <span className="text-amber-200 tabular-nums">{safeTarget.toLocaleString()} PTS</span>
          </div>
        </div>
      </div>
    </div>
  );
};
