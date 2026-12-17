import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { PLAYER_BY_ID, TOTAL_SET_CARDS } from '../data/players';
import {
  getDynastyScale,
  getDynastyStartingCash,
  getOvertimeRound,
  MAX_ENDLESS_TARGET,
} from '../data/rivals';
import { createCardInstance } from '../engine/scoring';
import { CollectionBinder, GameMode, HallOfFame, SavedRunState } from '../types/game';
import { formatCompactMultiplier, formatCompactScore } from '../utils/formatScore';
import { sfx } from '../utils/sound';
import { ChromeCard } from './ChromeCard';
import { VaultBackdrop } from './VaultBackdrop';

interface TitleScreenProps {
  hof: HallOfFame;
  binder: CollectionBinder;
  collectedCount: number;
  savedRun: SavedRunState | null;
  soundOn: boolean;
  paused?: boolean;
  onToggleSound: () => void;
  onStartGame: (mode: GameMode, dynastyRank?: number) => void;
  onResumeRun: () => void;
  onOpenRookieMaker: () => void;
  onOpenBinder: () => void;
  onOpenVaultBackup: () => void;
}

const SHOWCASE_CARDS = [
  createCardInstance(PLAYER_BY_ID['flagg'], 'prism'),
  createCardInstance(PLAYER_BY_ID['wemby'], 'superfractor'),
  createCardInstance(PLAYER_BY_ID['steph'], 'gold'),
  createCardInstance(PLAYER_BY_ID['luka'], 'red'),
];

const COURT_PREWARM_ASSETS = [
  './assets/arena-court-bg.webp',
  './assets/halo-shell.webp',
  './assets/brass-pedestal.webp',
] as const;

let didPrewarmCourtAssets = false;

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hof,
  binder,
  collectedCount,
  savedRun,
  soundOn,
  paused = false,
  onToggleSound,
  onStartGame,
  onResumeRun,
  onOpenRookieMaker,
  onOpenBinder,
  onOpenVaultBackup,
}) => {
  const [selectedDynasty, setSelectedDynasty] = useState<number>(() =>
    Math.max(1, hof.highestDynastyUnlocked)
  );
  const prevHighestRef = useRef(hof.highestDynastyUnlocked);

  // Sync upward if IDB hydration or Vault Backup restore raises highestDynastyUnlocked
  useEffect(() => {
    if (hof.highestDynastyUnlocked > prevHighestRef.current) {
      setSelectedDynasty(hof.highestDynastyUnlocked);
    } else if (selectedDynasty > hof.highestDynastyUnlocked) {
      setSelectedDynasty(Math.max(1, hof.highestDynastyUnlocked));
    }
    prevHighestRef.current = hof.highestDynastyUnlocked;
  }, [hof.highestDynastyUnlocked, selectedDynasty]);

  const activeFranchiseStar =
    hof.franchiseStarId && binder[hof.franchiseStarId]
      ? PLAYER_BY_ID[hof.franchiseStarId] ?? null
      : null;

  const resumeSummary = savedRun
    ? (() => {
        const modeTag =
          savedRun.mode === 'quick'
            ? 'QUICK'
            : savedRun.dynastyRank > 1
              ? `PLAYOFFS D${savedRun.dynastyRank}`
              : 'PLAYOFFS';
        const ot = getOvertimeRound(savedRun.mode, savedRun.roundIdx);
        const stageTag =
          savedRun.phase === 'victory'
            ? 'FINALS VICTORY'
            : savedRun.phase === 'shop'
              ? `${ot > 0 ? `OT ${ot}` : `R${savedRun.roundIdx + 1}`} Q${savedRun.quarter} • SHOP`
              : `${ot > 0 ? `OT ${ot}` : `R${savedRun.roundIdx + 1}`} Q${savedRun.quarter}`;
        return `${modeTag} • ${stageTag} • $${savedRun.cash}`;
      })()
    : null;
  // Idle pre-warm of Court stage WebP hero assets & tiny lazy modal chunks
  useEffect(() => {
    if (didPrewarmCourtAssets || typeof window === 'undefined') return;
    const prewarm = () => {
      didPrewarmCourtAssets = true;
      for (const src of COURT_PREWARM_ASSETS) {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
      }
      void import('./CollectionBinderModal').catch(() => {});
      void import('./DeckAndPlaybookModal').catch(() => {});
      void import('./HobbyShop').catch(() => {});
      void import('./PackRipperModal').catch(() => {});
      void import('./CustomRookieModal').catch(() => {});
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(prewarm, { timeout: 2000 });
      return () => win.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(prewarm, 1200);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div
      data-stage-paused={paused ? 'true' : undefined}
      className="relative min-h-[100dvh] screen-safe arena-bg overflow-x-hidden flex flex-col"
    >
      <VaultBackdrop paused={paused} />
      <div className="relative z-10 flex-1 flex flex-col justify-between px-4 py-5 sm:py-7">

      {/* Top Controls */}
      <div className="mx-auto w-full max-w-6xl flex items-center justify-between gap-2 relative z-10">
        <div className="vault-pill inline-flex items-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-3.5 py-1.5 text-[10px] sm:text-[11px] font-hud font-bold uppercase tracking-wider sm:tracking-widest text-amber-200 min-w-0 truncate">
          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate">2025-26 TOPPS CHROME • {TOTAL_SET_CARDS}-CARD SET</span>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          className="vault-pill inline-flex items-center gap-1.5 rounded-full hover:brightness-125 px-3 sm:px-3.5 py-1.5 text-xs font-hud font-semibold text-slate-100 cursor-pointer shrink-0 whitespace-nowrap transition-all"
        >
          {soundOn ? (
            <Volume2 className="w-4 h-4 text-cyan-300" />
          ) : (
            <VolumeX className="w-4 h-4 text-slate-500" />
          )}
          SFX {soundOn ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Main Hero */}
      <div className="mx-auto w-full max-w-6xl my-auto py-4 relative z-10 flex flex-col items-center text-center">
        <div className="vault-pill inline-block px-3.5 py-1 rounded-full border-amber-300/35 text-cyan-200 font-hud text-[11px] font-bold tracking-[0.26em] uppercase mb-2.5">
          BASKETBALL ROGUELIKE DECKBUILDER
        </div>

        <h1 className="font-display text-5xl sm:text-7xl tracking-tight leading-none bg-gradient-to-b from-[#fff9e6] via-[#f5cf7a] to-[#c98b2c] bg-clip-text text-transparent drop-shadow-[0_8px_32px_rgba(251,191,36,0.42)]">
          CHROME COURT
        </h1>

        <p className="mt-3 max-w-xl text-sm sm:text-base text-slate-200/90">
          Draft NBA stars, 50 Rookies &amp; 10 HOF Legends, stack{' '}
          <span className="text-amber-300 font-semibold">Refractor Multipliers</span> and{' '}
          <span className="text-cyan-300 font-semibold">PSA 10 / BGS 10 Slabs</span>, and rip hobby packs to win the NBA Finals!
        </p>

        {/* Interactive Showcase Cards */}
        <div className="mt-5 sm:mt-6 w-full flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-3 md:gap-5 overflow-x-auto sm:overflow-visible no-scrollbar px-3 sm:px-0 py-3 snap-x snap-mandatory">
          {SHOWCASE_CARDS.map((card, i) => (
            <div
              key={card.templateId}
              className="shrink-0 snap-center transition-transform duration-300 hover:z-30"
              style={{
                transform: `rotate(${(i - 1.5) * 2.5}deg) translateY(${Math.abs(i - 1.5) * 3}px)`,
              }}
            >
              <ChromeCard card={card} panPosition={(i / 3 - 0.5) * 1.1} />
            </div>
          ))}
        </div>

        {/* Intentional 2-Tier Symmetric CTA Hierarchy (Single-Line Machined Primary Bars!) */}
        <div className="mt-7 flex flex-col items-center gap-3 w-full max-w-3xl">
          {/* Active Run Resume Banner (when a valid mid-run autosave exists) */}
          {savedRun && resumeSummary && (
            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('primary');
                onResumeRun();
              }}
              className="btn-bevel-emerald btn-ready-sheen w-full flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 rounded-2xl px-5 py-3 font-display text-sm sm:text-base cursor-pointer transition-all"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>RESUME RUN</span>
              <span className="font-hud text-xs font-bold text-emerald-100/95">
                ({resumeSummary})
              </span>
            </button>
          )}

          {/* Centered Dynasty Rank Selector Pill (only shown once Dynasty 2+ is unlocked) */}
          {hof.highestDynastyUnlocked > 1 && (
            <div className="vault-pill inline-flex items-center gap-2 rounded-full border-amber-300/45 px-2.5 py-1 text-xs font-hud">
              <button
                type="button"
                disabled={selectedDynasty <= 1}
                aria-label="Decrease Dynasty Rank"
                onClick={() => {
                  sfx.playButtonClick('ui');
                  setSelectedDynasty((d) => Math.max(1, d - 1));
                }}
                className="p-1 rounded-full text-amber-200 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-bold uppercase tracking-wider text-amber-200 tabular-nums whitespace-nowrap">
                DYNASTY {selectedDynasty}
                <span className="text-slate-300 font-semibold ml-1.5">
                  • {formatCompactMultiplier(getDynastyScale(selectedDynasty), MAX_ENDLESS_TARGET)} • $
                  {getDynastyStartingCash(selectedDynasty)} start
                </span>
              </span>
              <button
                type="button"
                disabled={selectedDynasty >= hof.highestDynastyUnlocked}
                aria-label="Increase Dynasty Rank"
                onClick={() => {
                  sfx.playButtonClick('ui');
                  setSelectedDynasty((d) => Math.min(hof.highestDynastyUnlocked, d + 1));
                }}
                className="p-1 rounded-full text-amber-200 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Tier 1: Primary Machined Beveled Play Modes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
            <button
              type="button"
              onClick={() => onStartGame('playoffs', selectedDynasty)}
              className="btn-bevel-gold btn-ready-sheen flex items-center justify-center gap-2 rounded-2xl px-4 sm:px-5 py-3.5 font-display text-sm md:text-base whitespace-nowrap cursor-pointer transition-all"
            >
              <Trophy className="w-5 h-5 shrink-0" />
              {selectedDynasty > 1
                ? `PLAYOFF RUN • DYNASTY ${selectedDynasty}`
                : 'PLAYOFF RUN (3 NBA SERIES)'}
            </button>

            <button
              type="button"
              onClick={() => onStartGame('quick', 1)}
              className="btn-bevel-cyan flex items-center justify-center gap-2 rounded-2xl px-4 sm:px-5 py-3.5 font-display text-sm md:text-base whitespace-nowrap cursor-pointer transition-all"
            >
              <Zap className="w-5 h-5 text-cyan-100 shrink-0" />
              QUICK GAME (4 QTRS VS LAKERS)
            </button>
          </div>

          {/* Tier 2: Secondary Smoked-Glass Collection, Custom RC & Vault Backup Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('ui');
                onOpenBinder();
              }}
              className="vault-pill flex items-center gap-2 rounded-full border-amber-300/40 hover:brightness-125 px-4 sm:px-5 py-2.5 font-hud font-bold text-xs sm:text-sm uppercase tracking-wider text-amber-200 cursor-pointer transition-all"
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              Set Binder
              <span className="ml-0.5 px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[11px] font-extrabold tabular-nums">
                {collectedCount}/{TOTAL_SET_CARDS}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('ui');
                onOpenRookieMaker();
              }}
              className="vault-pill flex items-center gap-2 rounded-full border-amber-200/30 hover:brightness-125 px-4 sm:px-5 py-2.5 font-hud font-bold text-xs sm:text-sm uppercase tracking-wider text-slate-100 cursor-pointer transition-all"
            >
              <UserPlus className="w-4 h-4 text-cyan-300" />
              Make Your Own RC!
              {hof.savedRookies.length > 0 && (
                <span className="ml-0.5 px-2 py-0.5 rounded-full bg-cyan-300 text-slate-950 text-[11px] font-extrabold">
                  {hof.savedRookies.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('ui');
                onOpenVaultBackup();
              }}
              className="vault-pill flex items-center gap-2 rounded-full border-cyan-300/35 hover:brightness-125 px-4 sm:px-5 py-2.5 font-hud font-bold text-xs sm:text-sm uppercase tracking-wider text-cyan-200 cursor-pointer transition-all"
            >
              <ShieldCheck className="w-4 h-4 text-cyan-300" />
              Vault Backup
            </button>
          </div>
        </div>

        {/* Active Franchise Star & Custom Rookies Notices */}
        {(activeFranchiseStar || hof.savedRookies.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-hud">
            {activeFranchiseStar && (
              <button
                type="button"
                onClick={() => {
                  sfx.playButtonClick('ui');
                  onOpenBinder();
                }}
                className="vault-pill inline-flex items-center gap-1.5 rounded-full border-amber-300/45 px-3 py-1 text-[11px] font-bold text-amber-200 hover:brightness-125 cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300 shrink-0" />
                <span>Franchise Star: {activeFranchiseStar.name}</span>
              </button>
            )}
            {hof.savedRookies.length > 0 && (
              <span className="text-emerald-300">
                ★ Custom RC{hof.savedRookies.length > 1 ? 's' : ''}:{' '}
                {hof.savedRookies.map((r) => `${r.name} #${r.jerseyNumber || '1'}`).join(', ')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Hall of Fame Stats Footer (symmetric mobile 2+2+full grid) */}
      <div className="mx-auto w-full max-w-5xl relative z-10">
        <div className="vault-glass grid grid-cols-2 sm:grid-cols-5 gap-2.5 rounded-2xl p-3.5 text-center">
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Cards Collected
            </div>
            <div className="font-display text-xl text-emerald-300 tabular-nums">
              {collectedCount}/{TOTAL_SET_CARDS}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Championships
            </div>
            <div className="font-display text-xl text-amber-300 tabular-nums inline-flex items-center justify-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
              {hof.championshipsWon}
            </div>
            {(hof.bestDynastyWon > 0 || hof.bestOvertimeRound > 0) && (
              <div className="text-[9.5px] font-hud font-bold text-cyan-300/90 leading-tight mt-0.5 tabular-nums">
                {hof.bestDynastyWon > 0 ? `D${hof.bestDynastyWon}` : ''}
                {hof.bestDynastyWon > 0 && hof.bestOvertimeRound > 0 ? ' • ' : ''}
                {hof.bestOvertimeRound > 0 ? `OT ${hof.bestOvertimeRound}` : ''}
              </div>
            )}
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Best Single Play
            </div>
            <div
              className="font-display text-xl text-cyan-300 tabular-nums"
              title={hof.highScoreSinglePlay.toLocaleString()}
            >
              {formatCompactScore(hof.highScoreSinglePlay)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Packs Ripped
            </div>
            <div className="font-display text-xl text-amber-200 tabular-nums">
              {hof.packsRipped}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              1/1 Superfractors
            </div>
            <div className="font-display text-xl text-yellow-300 tabular-nums">
              {hof.superfractorsPulled.length}
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
