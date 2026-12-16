import React from 'react';

interface ArenaHaloJumbotronProps {
  score: number;
  target: number;
  quarter: number;
  isScoring?: boolean;
  lastPlaySlam?: number | null;
}

const TOTAL_SEGMENTS = 24;

export const ArenaHaloJumbotron: React.FC<ArenaHaloJumbotronProps> = ({
  score,
  target,
  quarter,
  isScoring = false,
  lastPlaySlam = null,
}) => {
  const ratio = target > 0 ? Math.min(1, Math.max(0, score / target)) : 0;
  const litSegments = Math.min(
    TOTAL_SEGMENTS,
    score > 0 ? Math.max(1, Math.round(ratio * TOTAL_SEGMENTS)) : 0
  );
  const goalMet = score >= target;

  return (
    <div className="relative flex flex-col items-center justify-end w-full h-full">
      {/* Subtle Overhead Arena Rigging Trusses (visible on sm+ for authentic suspended halo look) */}
      <div
        className="hidden sm:flex items-end justify-between w-[68%] h-3.5 px-3 pointer-events-none select-none"
        aria-hidden="true"
      >
        <div
          className="w-5 h-full opacity-55 border-x border-slate-500/45"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, transparent 0 3px, rgba(148,163,184,0.35) 3px 4px), repeating-linear-gradient(-45deg, transparent 0 3px, rgba(148,163,184,0.35) 3px 4px)',
          }}
        />
        <div className="flex-1 mx-2 mb-0.5 h-1.5 rounded-t-full border-t border-x border-slate-400/25 bg-gradient-to-b from-slate-700/40 to-transparent" />
        <div
          className="w-5 h-full opacity-55 border-x border-slate-500/45"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, transparent 0 3px, rgba(148,163,184,0.35) 3px 4px), repeating-linear-gradient(-45deg, transparent 0 3px, rgba(148,163,184,0.35) 3px 4px)',
          }}
        />
      </div>

      {/* Variation B — Curved Sculpted Brushed-Gunmetal & Carbon-Fiber 360° Arena Halo Board */}
      <div className="halo-board-shell relative w-full rounded-[22px] sm:rounded-[26px] p-[3px] overflow-hidden">
        {/* Top Specular Amber-to-Cyan LED Accent Bar */}
        <div
          className="pointer-events-none absolute top-[2px] left-1/2 -translate-x-1/2 h-[3px] w-[66%] rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(245,158,11,0) 0%, #fbbf24 22%, #fef08a 50%, #38bdf8 78%, rgba(56,189,248,0) 100%)',
            boxShadow: '0 0 12px rgba(251,191,36,0.7), 0 0 14px rgba(56,189,248,0.65)',
          }}
          aria-hidden="true"
        />

        {/* Carbon-Fiber Side Wings + Curved Recessed Inner LED Housing */}
        <div className="halo-carbon relative rounded-[19px] sm:rounded-[23px] px-2.5 sm:px-3.5 py-2 sm:py-2.5 flex items-stretch gap-1.5 sm:gap-2">
          {/* Left Carbon-Fiber Ribbing Accent */}
          <div
            className="hidden sm:flex flex-col justify-between py-2 w-2.5 shrink-0 opacity-70"
            aria-hidden="true"
          >
            <span className="h-3 w-full rounded-full bg-gradient-to-b from-amber-300/70 to-amber-500/20" />
            <span className="h-6 w-[3px] mx-auto rounded-full bg-slate-500/40" />
            <span className="h-3 w-full rounded-full bg-gradient-to-t from-amber-300/60 to-amber-500/15" />
          </div>

          {/* Center Recessed Dark LED Dot-Matrix Screen */}
          <div className="led-matrix relative flex-1 min-w-0 rounded-2xl px-3 sm:px-4 py-2 sm:py-2.5 text-center overflow-hidden">
            {/* Subtle Glass Screen Reflection Curve */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-white/[0.06] to-transparent"
              aria-hidden="true"
            />

            {/* Top Micro Status Strip */}
            <div className="relative z-10 flex items-center justify-between gap-2 text-[9px] font-hud font-bold uppercase tracking-[0.2em] text-slate-400">
              <span className="text-amber-300/85">Q{quarter} SCOREBOARD</span>
              {goalMet ? (
                <span className="text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.85)]">
                  ★ TARGET CLEARED
                </span>
              ) : isScoring ? (
                <span className="text-cyan-300 animate-pulse">● LIVE SCORING</span>
              ) : lastPlaySlam ? (
                <span className="text-emerald-300/90">+{lastPlaySlam.toLocaleString()} LAST</span>
              ) : (
                <span className="text-cyan-300/80">CHROME HALO</span>
              )}
            </div>

            {/* Giant Glowing Scoreboard Numerals */}
            <div
              key={score}
              className={`relative z-10 mt-0.5 font-display text-3xl sm:text-4xl xl:text-[42px] leading-none tracking-tight tabular-nums ${
                score > 0 ? 'animate-score-pulse' : ''
              } ${
                goalMet
                  ? 'text-emerald-200 drop-shadow-[0_0_18px_rgba(52,211,153,0.65)]'
                  : 'text-[#fff7df] drop-shadow-[0_0_18px_rgba(251,191,36,0.5)]'
              }`}
            >
              {score.toLocaleString()}
            </div>

            {/* 24-Segment Glowing Cyan-to-Gold LED Target Progress Bar */}
            <div
              className="relative z-10 mt-2 mx-auto max-w-[300px] rounded-full p-[3px] bg-black/75 border border-amber-300/35 shadow-[inset_0_2px_6px_rgba(0,0,0,0.95)]"
              role="progressbar"
              aria-label="Quarter target score progress"
              aria-valuenow={Math.min(score, target)}
              aria-valuemin={0}
              aria-valuemax={target}
              aria-valuetext={`${score.toLocaleString()} of ${target.toLocaleString()} points`}
            >
              <div
                className="grid gap-[2px] h-2.5 sm:h-3 items-stretch"
                style={{ gridTemplateColumns: `repeat(${TOTAL_SEGMENTS}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: TOTAL_SEGMENTS }).map((_, idx) => {
                  const isLit = idx < litSegments;
                  const t = idx / (TOTAL_SEGMENTS - 1);
                  const segColor = goalMet
                    ? '#34d399'
                    : t < 0.45
                      ? '#22d3ee'
                      : t < 0.72
                        ? '#38bdf8'
                        : '#fbbf24';
                  return (
                    <span
                      key={idx}
                      className="h-full rounded-[2px] transition-all duration-300"
                      style={
                        isLit
                          ? {
                              backgroundColor: segColor,
                              boxShadow: `0 0 7px ${segColor}`,
                            }
                          : {
                              backgroundColor: 'rgba(255, 255, 255, 0.08)',
                            }
                      }
                    />
                  );
                })}
              </div>
            </div>

            {/* Target Readout */}
            <div className="relative z-10 mt-1.5 flex items-center justify-center gap-2 text-[10px] sm:text-[11px] font-hud font-bold tracking-[0.2em] uppercase text-slate-300">
              <span>TARGET</span>
              <span className="text-amber-200">{target.toLocaleString()} PTS</span>
            </div>
          </div>

          {/* Right Carbon-Fiber Ribbing Accent */}
          <div
            className="hidden sm:flex flex-col justify-between py-2 w-2.5 shrink-0 opacity-70"
            aria-hidden="true"
          >
            <span className="h-3 w-full rounded-full bg-gradient-to-b from-cyan-300/70 to-cyan-500/20" />
            <span className="h-6 w-[3px] mx-auto rounded-full bg-slate-500/40" />
            <span className="h-3 w-full rounded-full bg-gradient-to-t from-cyan-300/60 to-cyan-500/15" />
          </div>
        </div>

        {/* Bottom Specular Amber-to-Cyan LED Accent Bar */}
        <div
          className="pointer-events-none absolute bottom-[2px] left-1/2 -translate-x-1/2 h-[3px] w-[62%] rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(245,158,11,0) 0%, #f59e0b 24%, #fde68a 50%, #22d3ee 76%, rgba(34,211,238,0) 100%)',
            boxShadow: '0 0 12px rgba(245,158,11,0.65), 0 0 14px rgba(34,211,238,0.65)',
          }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
};
