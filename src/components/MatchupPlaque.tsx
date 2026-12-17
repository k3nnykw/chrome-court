import React, { useState } from 'react';
import { AlertTriangle, BookOpen, Home, Layers, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { RivalTeam } from '../types/game';
import { formatCompactScore } from '../utils/formatScore';

interface MatchupPlaqueProps {
  rival: RivalTeam;
  quarter: number;
  target: number;
  progressPct: number;
  cash: number;
  drawCount: number;
  deckCount: number;
  collectedCount: number;
  soundOn: boolean;
  isScoring: boolean;
  activeBossModifier: RivalTeam['bossModifier'] | null;
  onOpenDeck: () => void;
  onOpenPlaybook: () => void;
  onOpenBinder: () => void;
  onToggleSound: () => void;
  onReturnTitle: () => void;
}

const UTIL_PILL_CLASS =
  'vault-pill min-h-[26px] sm:min-h-[28px] lg:min-h-[24px] xl:min-h-[26px] 2xl:min-h-[28px] rounded-full px-1.5 sm:px-2 lg:px-1 xl:px-1.5 2xl:px-2.5 py-0.5 sm:py-1 lg:py-0.5 xl:py-0.5 2xl:py-1 flex items-center justify-center gap-0.5 sm:gap-1 lg:gap-0.5 xl:gap-1 hover:brightness-125 disabled:opacity-45 text-[8px] sm:text-[9px] lg:text-[7.5px] xl:text-[8.5px] 2xl:text-[9px] font-hud font-bold tracking-normal sm:tracking-wide lg:tracking-normal xl:tracking-wide 2xl:tracking-wider text-slate-100 cursor-pointer disabled:cursor-not-allowed transition-all motion-reduce:transition-none shrink-0';

export const MatchupPlaque: React.FC<MatchupPlaqueProps> = React.memo(({
  rival,
  quarter,
  target,
  progressPct,
  cash,
  drawCount,
  deckCount,
  collectedCount,
  soundOn,
  isScoring,
  activeBossModifier,
  onOpenDeck,
  onOpenPlaybook,
  onOpenBinder,
  onToggleSound,
  onReturnTitle,
}) => {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const [bossExpanded, setBossExpanded] = useState(false);
  const clampedPct = Math.max(0, Math.min(100, progressPct));

  return (
    <div className="flex flex-col gap-1 sm:gap-2 w-full">
      {/* Variation B Floating Translucent Smoked-Glass Matchup Plaque */}
      <div className="vault-plaque relative rounded-2xl px-2.5 sm:px-3.5 py-1.5 sm:py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {rival.logoUrl && failedLogo !== rival.logoUrl ? (
              <img
                src={rival.logoUrl}
                alt={rival.name}
                referrerPolicy="no-referrer"
                onError={() => setFailedLogo(rival.logoUrl)}
                className="w-6 h-6 sm:w-7 sm:h-7 object-contain shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
              />
            ) : (
              <span className="text-base sm:text-lg leading-none shrink-0">
                {rival.mascotEmoji}
              </span>
            )}
            <div className="min-w-0">
              <div className="text-[9px] font-hud font-bold uppercase tracking-[0.18em] text-amber-200/80 truncate">
                {rival.roundTitle}
              </div>
              <h2 className="font-display text-[13px] sm:text-[14.5px] lg:text-[13.5px] xl:text-[15px] text-white leading-tight truncate">
                vs. {rival.name}
              </h2>
            </div>
          </div>

          <span className="shrink-0 px-2 py-0.5 rounded-md border border-amber-300/60 bg-gradient-to-b from-amber-300/25 via-amber-500/15 to-black/60 text-amber-200 font-display text-[11px] tracking-wide shadow-[inset_0_1px_0_rgba(255,244,210,0.45),0_2px_10px_rgba(0,0,0,0.65)]">
            Q{quarter}/4
          </span>
        </div>

        <div className="mt-1.5 sm:mt-2 flex items-center gap-2 sm:gap-2.5">
          <div className="relative flex-1 h-2 rounded-full bg-black/75 border border-amber-200/25 shadow-[inset_0_1px_4px_rgba(0,0,0,0.92)]">
            {clampedPct > 0 && (
              <div
                className="relative h-full rounded-full transition-all duration-500 motion-reduce:transition-none overflow-hidden"
                style={{
                  width: `${clampedPct}%`,
                  background: 'linear-gradient(90deg, #b87e28 0%, #f3cf7a 62%, #fff5d6 100%)',
                  boxShadow: '0 0 14px rgba(251, 191, 36, 0.78)',
                }}
              >
                <span className="led-bar-shimmer pointer-events-none absolute inset-0" aria-hidden="true" />
              </div>
            )}
          </div>
          <span
            className="text-[9.5px] font-hud font-bold tracking-[0.14em] uppercase text-amber-200/90 shrink-0 tabular-nums"
            title={`Target ${target.toLocaleString()} PTS`}
          >
            TARGET {formatCompactScore(target)}
          </span>
        </div>

        {activeBossModifier && (
          <button
            type="button"
            onClick={() => setBossExpanded((v) => !v)}
            aria-expanded={bossExpanded}
            className="mt-1 sm:mt-2 w-full text-left rounded-lg bg-rose-950/85 border border-rose-400/55 px-2 sm:px-2.5 py-0.5 sm:py-1 text-[9px] sm:text-[10px] text-rose-100 leading-tight sm:leading-snug flex items-start gap-1.5 shadow-[0_0_16px_rgba(244,63,94,0.22)] cursor-pointer sm:cursor-default"
          >
            <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-300 shrink-0 mt-0.5" />
            <span className={bossExpanded ? '' : 'line-clamp-2 sm:line-clamp-none'}>
              <strong className="text-rose-300 font-hud uppercase">
                Q4 BOSS ({activeBossModifier.name}):
              </strong>{' '}
              {activeBossModifier.description.replace(/^Q4\s+Boss:\s*/i, '')}
            </span>
          </button>
        )}
      </div>

      {/* Single-Row Utility Strip across iPhone, iPad, and Desktop with Full Icon Parity */}
      <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-0.5 sm:gap-1 lg:gap-0.5 xl:gap-1">
        {/* Combined CASH | DRAW Dual-Metric Pill */}
        <div className="vault-pill min-h-[26px] sm:min-h-[28px] lg:min-h-[24px] xl:min-h-[26px] 2xl:min-h-[28px] rounded-full px-1.5 sm:px-2 lg:px-1.5 xl:px-2 2xl:px-2.5 py-0.5 sm:py-1 lg:py-0.5 xl:py-0.5 2xl:py-1 flex items-center gap-1 sm:gap-1.5 lg:gap-1 xl:gap-1.5 2xl:gap-2 shrink-0">
          <div className="flex items-center gap-0.5 2xl:gap-1">
            <span className="text-[7.5px] sm:text-[8px] lg:text-[7px] xl:text-[7.5px] 2xl:text-[8px] font-hud font-bold uppercase tracking-wider text-amber-200/75">
              $
            </span>
            <span className="font-display text-[11px] sm:text-[12px] lg:text-[10.5px] xl:text-[11.5px] 2xl:text-[12.5px] text-emerald-300 leading-none tabular-nums">
              {cash}
            </span>
          </div>
          <span className="h-3 w-[1px] bg-amber-200/20" aria-hidden="true" />
          <div className="flex items-center gap-0.5 sm:gap-1 lg:gap-0.5 xl:gap-0.5 2xl:gap-1">
            <span className="text-[7.5px] sm:text-[8px] lg:text-[7px] xl:text-[7.5px] 2xl:text-[8px] font-hud font-bold uppercase tracking-wider text-amber-200/75">
              DRAW
            </span>
            <span className="font-display text-[11px] sm:text-[12px] lg:text-[10.5px] xl:text-[11.5px] 2xl:text-[12.5px] text-white leading-none tabular-nums">
              {drawCount}
              <span className="text-[8.5px] sm:text-[9.5px] lg:text-[8px] xl:text-[9px] 2xl:text-[9.5px] text-slate-400">/{deckCount}</span>
            </span>
          </div>
        </div>

        {/* Cohesive Champagne/Ice Smoked-Glass Utility Controls */}
        <div className="flex items-center gap-0.5 sm:gap-1 lg:gap-0.5 xl:gap-1">
          <button
            type="button"
            disabled={isScoring}
            onClick={onOpenDeck}
            className={UTIL_PILL_CLASS}
            title="Inspect My Deck"
          >
            <Layers className="w-2.5 h-2.5 sm:w-3 sm:h-3 lg:w-2.5 lg:h-2.5 xl:w-3 xl:h-3 text-amber-200/90 shrink-0" />
            <span>DECK</span>
          </button>
          <button
            type="button"
            disabled={isScoring}
            onClick={onOpenPlaybook}
            className={UTIL_PILL_CLASS}
            title="View Combos & Refractors"
          >
            <BookOpen className="w-2.5 h-2.5 sm:w-3 sm:h-3 lg:w-2.5 lg:h-2.5 xl:w-3 xl:h-3 text-amber-200/90 shrink-0" />
            <span>COMBOS</span>
          </button>
          <button
            type="button"
            disabled={isScoring}
            onClick={onOpenBinder}
            className={UTIL_PILL_CLASS}
            title={`2025-26 Topps Chrome Set Binder (${collectedCount}/300)`}
          >
            <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3 lg:w-2.5 lg:h-2.5 xl:w-3 xl:h-3 text-amber-200/90 shrink-0" />
            <span>SET</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            className="vault-pill min-h-[26px] min-w-[26px] sm:min-h-[28px] sm:min-w-[28px] lg:min-h-[24px] lg:min-w-[24px] xl:min-h-[26px] xl:min-w-[26px] 2xl:min-h-[28px] 2xl:min-w-[28px] rounded-full p-1 sm:p-1.5 lg:p-0.5 xl:p-1 2xl:p-1.5 flex items-center justify-center hover:brightness-125 text-slate-200 cursor-pointer transition-all motion-reduce:transition-none shrink-0"
            title="Toggle Sound"
            aria-label={soundOn ? 'Mute Sound' : 'Enable Sound'}
          >
            {soundOn ? (
              <Volume2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-2.5 lg:h-2.5 xl:w-3 xl:h-3 2xl:w-3.5 2xl:h-3.5 text-cyan-200" />
            ) : (
              <VolumeX className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-2.5 lg:h-2.5 xl:w-3 xl:h-3 2xl:w-3.5 2xl:h-3.5 text-slate-500" />
            )}
          </button>
          <button
            type="button"
            disabled={isScoring}
            onClick={onReturnTitle}
            className="vault-pill min-h-[26px] min-w-[26px] sm:min-h-[28px] sm:min-w-[28px] lg:min-h-[24px] lg:min-w-[24px] xl:min-h-[26px] xl:min-w-[26px] 2xl:min-h-[28px] 2xl:min-w-[28px] rounded-full p-1 sm:p-1.5 lg:p-0.5 xl:p-1 2xl:p-1.5 flex items-center justify-center hover:border-rose-400/50 hover:text-rose-200 disabled:opacity-45 disabled:cursor-not-allowed text-slate-200 cursor-pointer transition-all motion-reduce:transition-none shrink-0"
            title="Return to Title Screen"
            aria-label="Return to Title Screen"
          >
            <Home className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-2.5 lg:h-2.5 xl:w-3 xl:h-3 2xl:w-3.5 2xl:h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
});
