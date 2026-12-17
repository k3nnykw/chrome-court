import React, { useEffect, useRef, useState } from 'react';
import { COMBO_BY_ID } from '../engine/scoring';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { PlayCombo, ScoreStep } from '../types/game';
import { formatCompactScore } from '../utils/formatScore';

interface CenterComboBannerProps {
  scoringCombo: PlayCombo | null;
  currentStep: ScoreStep | null;
  previewCombo: PlayCombo | null;
  willBeOnFire: boolean;
  bossCountered: boolean;
  bossWarning: string | null;
  activeAbilityCount: number;
  activeSlabCount: number;
  lastPlaySlam: number | null;
  lastComboId: string | null;
}

function formatHeroComboName(name: string): string {
  return `${name.replace(/!+$/, '').toUpperCase()}!`;
}

export const CenterComboBanner: React.FC<CenterComboBannerProps> = React.memo(
  ({
    scoringCombo,
    currentStep,
    previewCombo,
    willBeOnFire,
    bossCountered,
    bossWarning,
    activeAbilityCount,
    activeSlabCount,
    lastPlaySlam,
    lastComboId,
  }) => {
    const [tickPulse, setTickPulse] = useState(false);
    const [comboPop, setComboPop] = useState(false);
    const lastStepIdRef = useRef<string | null>(null);
    const lastComboKeyRef = useRef<string | null>(null);

    const isIdle = !currentStep && !previewCombo;
    const odometerDuration = isIdle ? 0 : currentStep ? 140 : 180;
    const rawRunningPts = currentStep?.runningPts ?? previewCombo?.basePts ?? 0;
    const rawRunningMult = currentStep?.runningMult ?? previewCombo?.baseMult ?? 1;
    const rawPlayScore = currentStep
      ? Math.round(currentStep.runningPts * currentStep.runningMult)
      : 0;

    const animPts = useAnimatedNumber(rawRunningPts, odometerDuration, 0);
    const animMult = useAnimatedNumber(rawRunningMult, odometerDuration, 2);
    // Keep PTS x MULT = PLAY SCORE arithmetically synchronized on every animation frame
    const displayPlayScore =
      animPts === rawRunningPts && Math.abs(animMult - rawRunningMult) < 0.005
        ? rawPlayScore
        : Math.round(animPts * animMult);
    const formattedAnimPts = formatCompactScore(animPts);
    const formattedAnimMult =
      animMult >= 1_000
        ? `${formatCompactScore(Math.round(animMult))}x`
        : `${animMult.toFixed(2)}x`;
    const formattedPlayScore =
      displayPlayScore >= 10_000_000
        ? formatCompactScore(displayPlayScore)
        : displayPlayScore.toLocaleString();

    const comboKey = previewCombo
      ? `${previewCombo.id}:${previewCombo.basePts}:${previewCombo.baseMult}`
      : null;

    useEffect(() => {
      const id = currentStep?.id ?? null;
      if (id && id !== lastStepIdRef.current) {
        lastStepIdRef.current = id;
        setTickPulse(true);
        const t = window.setTimeout(() => setTickPulse(false), 200);
        return () => window.clearTimeout(t);
      }
      lastStepIdRef.current = id;
      if (!id) setTickPulse(false);
    }, [currentStep?.id]);

    useEffect(() => {
      if (comboKey && comboKey !== lastComboKeyRef.current) {
        lastComboKeyRef.current = comboKey;
        setComboPop(true);
        const t = window.setTimeout(() => setComboPop(false), 240);
        return () => window.clearTimeout(t);
      }
      lastComboKeyRef.current = comboKey;
      if (!comboKey) setComboPop(false);
    }, [comboKey]);

    const activeParts: string[] = [];
    if (activeAbilityCount > 0) {
      activeParts.push(
        `${activeAbilityCount} Abilit${activeAbilityCount === 1 ? 'y' : 'ies'}`
      );
    }
    if (activeSlabCount > 0) {
      activeParts.push(`${activeSlabCount} Slab${activeSlabCount === 1 ? '' : 's'}`);
    }
    const activeSummary = activeParts.length > 0 ? `★ ${activeParts.join(' + ')} Active` : null;

    const cleanLastComboName =
      lastComboId && COMBO_BY_ID[lastComboId]
        ? COMBO_BY_ID[lastComboId].name.replace(/!+$/, '')
        : null;

    return (
      <div
        className={`vault-combo-banner relative z-10 w-full sm:w-fit sm:min-w-[490px] max-w-[660px] rounded-2xl px-3 sm:px-8 xl:px-9 py-1.5 sm:py-2 2xl:py-3 text-center transition-transform duration-200 motion-reduce:transition-none motion-reduce:scale-100 ${
          comboPop ? 'scale-[1.018]' : 'scale-100'
        }`}
      >
        {scoringCombo && currentStep ? (
          <div>
            <div className="text-[10px] sm:text-[10.5px] xl:text-[11px] font-hud font-bold uppercase tracking-[0.22em] text-amber-200">
              {formatHeroComboName(scoringCombo.name)}
              {(scoringCombo.level ?? 1) > 1 ? ` (LV.${scoringCombo.level})` : ''}
            </div>

            <div className="mt-1 sm:mt-1.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-3 xl:gap-3.5">
              {/* PTS = Champagne/White */}
              <div
                className={`rounded-xl bg-black/55 border px-2 sm:px-3.5 xl:px-4 py-0.5 xl:py-1 shadow-inner transition-all duration-150 motion-reduce:transition-none motion-reduce:scale-100 ${
                  tickPulse && currentStep.deltaPts
                    ? 'border-amber-300/80 scale-[1.04]'
                    : 'border-amber-200/35 scale-100'
                }`}
              >
                <div className="text-[8px] xl:text-[9px] font-hud uppercase tracking-wider text-amber-100/80">
                  PTS
                </div>
                <div className="font-display text-lg sm:text-2xl xl:text-3xl text-white tabular-nums leading-tight">
                  {formattedAnimPts}
                </div>
              </div>

              <div className="font-display text-base sm:text-xl xl:text-2xl text-amber-200/75">×</div>

              {/* MULT = Electric Ice-Cyan */}
              <div
                className={`rounded-xl bg-black/55 border px-2 sm:px-3.5 xl:px-4 py-0.5 xl:py-1 shadow-inner transition-all duration-150 motion-reduce:transition-none motion-reduce:scale-100 ${
                  tickPulse && (currentStep.deltaMult || currentStep.multFactor)
                    ? 'border-cyan-300/95 scale-[1.05] shadow-[0_0_16px_rgba(56,189,248,0.4)]'
                    : 'border-cyan-300/45 scale-100'
                }`}
              >
                <div className="text-[8px] xl:text-[9px] font-hud uppercase tracking-wider text-cyan-300">
                  MULT
                </div>
                <div className="font-display text-lg sm:text-2xl xl:text-3xl text-cyan-300 tabular-nums leading-tight drop-shadow-[0_0_12px_rgba(56,189,248,0.65)]">
                  {formattedAnimMult}
                </div>
              </div>

              <div className="font-display text-base sm:text-xl xl:text-2xl text-amber-200/75">=</div>

              {/* PLAY SCORE pulses cleanly on each tick without remounting the equation */}
              <div
                className={`rounded-xl bg-emerald-950/75 border px-2 sm:px-3.5 xl:px-4 py-0.5 xl:py-1 transition-all duration-150 motion-reduce:transition-none motion-reduce:scale-100 ${
                  tickPulse
                    ? 'border-emerald-300 shadow-[0_0_28px_rgba(52,211,153,0.55)] scale-[1.04]'
                    : 'border-emerald-400/55 shadow-[0_0_20px_rgba(52,211,153,0.28)] scale-100'
                }`}
              >
                <div className="text-[8px] xl:text-[9px] font-hud uppercase tracking-wider text-emerald-300">
                  PLAY SCORE
                </div>
                <div
                  className="font-display text-lg sm:text-2xl xl:text-3xl text-emerald-300 tabular-nums leading-tight"
                  title={displayPlayScore.toLocaleString()}
                >
                  {formattedPlayScore}
                </div>
              </div>
            </div>

            <div
              key={currentStep.id}
              className="animate-step-pop mt-1 sm:mt-1.5 xl:mt-2 inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 rounded-full border border-amber-200/25 bg-black/70 px-3 sm:px-3.5 py-0.5 text-[10.5px] sm:text-[11px] xl:text-xs"
            >
              <span className="font-display text-amber-200">{currentStep.label}</span>
              <span className="text-slate-200">{currentStep.detail}</span>
              {currentStep.deltaPts !== undefined && (
                <span
                  className={`font-hud font-bold tabular-nums ${
                    currentStep.deltaPts < 0 ? 'text-rose-400' : 'text-amber-100'
                  }`}
                >
                  {currentStep.deltaPts >= 0 ? `+${currentStep.deltaPts}` : currentStep.deltaPts} PTS
                </span>
              )}
              {currentStep.deltaMult !== undefined && (
                <span
                  className={`font-hud font-bold tabular-nums ${
                    currentStep.deltaMult < 0 ? 'text-rose-400' : 'text-cyan-300'
                  }`}
                >
                  {currentStep.deltaMult >= 0
                    ? `+${currentStep.deltaMult}x`
                    : `${currentStep.deltaMult}x`}
                </span>
              )}
              {currentStep.multFactor !== undefined && (
                <span
                  className={`font-hud font-bold tabular-nums ${
                    currentStep.multFactor < 1 ? 'text-rose-400' : 'text-fuchsia-300'
                  }`}
                >
                  ×{currentStep.multFactor} MULT!
                </span>
              )}
              {currentStep.deltaCash !== undefined && (
                <span className="font-hud font-bold text-emerald-300 tabular-nums">
                  +${currentStep.deltaCash}
                </span>
              )}
            </div>
          </div>
        ) : previewCombo ? (
          <div>
            {/* Iconic Variation B Hero Row: STARTING FIVE!   115 × 4.00x */}
            <div className="flex flex-wrap items-baseline justify-center gap-x-2 sm:gap-x-4 gap-y-0.5 sm:gap-y-1">
              <span className="font-display text-[17.5px] sm:text-[34px] lg:text-[38px] leading-none tracking-wide bg-gradient-to-b from-[#fff8df] via-[#f5cf7a] to-[#c98e30] bg-clip-text text-transparent drop-shadow-[0_3px_14px_rgba(251,191,36,0.48)]">
                {formatHeroComboName(previewCombo.name)}
              </span>
              <span className="inline-flex items-baseline gap-1 sm:gap-2 font-display text-[17.5px] sm:text-[34px] lg:text-[38px] leading-none tabular-nums">
                <span className="text-white drop-shadow-[0_2px_10px_rgba(255,255,255,0.32)]">
                  {formattedAnimPts}
                </span>
                <span className="text-slate-300/80 text-sm sm:text-2xl">×</span>
                <span className="text-cyan-300 drop-shadow-[0_0_18px_rgba(56,189,248,0.82)]">
                  {formattedAnimMult}
                </span>
              </span>
            </div>

            <div className="mt-1 sm:mt-1.5 flex flex-wrap items-center justify-center gap-1 sm:gap-2 text-[9.5px] sm:text-[11px] font-hud font-bold">
              {(previewCombo.level ?? 1) > 1 && (
                <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/25 border border-fuchsia-400/60 text-[10px] text-fuchsia-200">
                  LV.{previewCombo.level}
                </span>
              )}
              {willBeOnFire && (
                <span className="px-2 py-0.5 rounded-full bg-orange-500/25 border border-orange-400/75 text-[10px] text-orange-200 shadow-[0_0_12px_rgba(251,146,60,0.45)] animate-pulse">
                  🔥 ON FIRE ×1.25!
                </span>
              )}
              {bossCountered && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/75 text-[10px] text-emerald-200">
                  🛡️ BOSS COUNTERED!
                </span>
              )}
              {activeSummary && (
                <span className="text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]">
                  {activeSummary}
                </span>
              )}
              <span className="hidden sm:inline text-slate-300/75 font-normal">
                {activeSummary ? `• ${previewCombo.tagline}` : previewCombo.tagline}
              </span>
            </div>

            {bossWarning && (
              <div className="mt-1 sm:mt-1.5 inline-block px-2 sm:px-2.5 py-0.5 rounded-md bg-rose-950/90 border border-rose-400/70 text-[9.5px] sm:text-[10.5px] leading-tight font-hud font-bold text-rose-200">
                ⚠️ {bossWarning}
              </div>
            )}
          </div>
        ) : (
          <div className="py-0 sm:py-0.5">
            <div className="font-display text-lg sm:text-3xl tracking-wider bg-gradient-to-b from-[#fff7dc] via-[#f5cf7c] to-[#ca8e32] bg-clip-text text-transparent drop-shadow-[0_3px_14px_rgba(251,191,36,0.4)] leading-tight">
              SELECT YOUR LINEUP
            </div>
            <p className="text-[11px] sm:text-sm text-slate-200/90 mt-0.5 leading-snug">
              Tap <strong className="text-white">1 to 5 Topps Chrome Cards</strong> below — vary combos to ignite{' '}
              <span className="text-amber-300 font-semibold">🔥 ON FIRE (×1.25 MULT)</span>!
            </p>
            {lastPlaySlam !== null && (
              <div
                className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs font-hud font-bold text-emerald-300"
                title={`+${lastPlaySlam.toLocaleString()} PTS`}
              >
                Last Play{cleanLastComboName ? ` (${cleanLastComboName})` : ''}: +{formatCompactScore(lastPlaySlam)} PTS!
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);
