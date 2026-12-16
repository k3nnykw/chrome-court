import React, { useEffect } from 'react';
import { BookOpen, Trophy, Sparkles, UserPlus, Zap, Volume2, VolumeX } from 'lucide-react';
import { PLAYER_BY_ID, TOTAL_SET_CARDS } from '../data/players';
import { createCardInstance } from '../engine/scoring';
import { GameMode, HallOfFame } from '../types/game';
import { sfx } from '../utils/sound';
import { ChromeCard } from './ChromeCard';
import { VaultBackdrop } from './VaultBackdrop';

interface TitleScreenProps {
  hof: HallOfFame;
  collectedCount: number;
  soundOn: boolean;
  paused?: boolean;
  onToggleSound: () => void;
  onStartGame: (mode: GameMode) => void;
  onOpenRookieMaker: () => void;
  onOpenBinder: () => void;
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
  collectedCount,
  soundOn,
  paused = false,
  onToggleSound,
  onStartGame,
  onOpenRookieMaker,
  onOpenBinder,
}) => {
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
        <div className="mt-5 sm:mt-6 w-full flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-3 sm:gap-5 overflow-x-auto sm:overflow-visible no-scrollbar px-3 py-3 snap-x snap-mandatory">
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
          {/* Tier 1: Primary Machined Beveled Play Modes */}
          <div className="flex flex-wrap items-center justify-center gap-3 w-full">
            <button
              type="button"
              onClick={() => onStartGame('playoffs')}
              className="btn-bevel-gold btn-ready-sheen flex-1 min-w-[260px] flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-display text-sm sm:text-base whitespace-nowrap cursor-pointer transition-all"
            >
              <Trophy className="w-5 h-5 shrink-0" />
              PLAYOFF RUN (3 NBA SERIES)
            </button>

            <button
              type="button"
              onClick={() => onStartGame('quick')}
              className="btn-bevel-cyan flex-1 min-w-[260px] flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-display text-sm sm:text-base whitespace-nowrap cursor-pointer transition-all"
            >
              <Zap className="w-5 h-5 text-cyan-100 shrink-0" />
              QUICK GAME (4 QTRS VS LAKERS)
            </button>
          </div>

          {/* Tier 2: Secondary Smoked-Glass Collection & Custom RC Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('ui');
                onOpenBinder();
              }}
              className="vault-pill flex items-center gap-2 rounded-full border-amber-300/40 hover:brightness-125 px-5 py-2.5 font-hud font-bold text-xs sm:text-sm uppercase tracking-wider text-amber-200 cursor-pointer transition-all"
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              Set Binder
              <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[11px] font-extrabold tabular-nums">
                {collectedCount}/{TOTAL_SET_CARDS}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('ui');
                onOpenRookieMaker();
              }}
              className="vault-pill flex items-center gap-2 rounded-full border-amber-200/30 hover:brightness-125 px-5 py-2.5 font-hud font-bold text-xs sm:text-sm uppercase tracking-wider text-slate-100 cursor-pointer transition-all"
            >
              <UserPlus className="w-4 h-4 text-cyan-300" />
              Make Your Own RC!
              {hof.savedRookies.length > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-cyan-300 text-slate-950 text-[11px] font-extrabold">
                  {hof.savedRookies.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Custom Rookies Active Notice */}
        {hof.savedRookies.length > 0 && (
          <div className="mt-3 text-xs font-hud text-emerald-300">
            ★ Custom Rookie Card{hof.savedRookies.length > 1 ? 's' : ''} ready for tip-off:{' '}
            {hof.savedRookies.map((r) => `${r.name} #${r.jerseyNumber || '1'}`).join(', ')}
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
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Best Single Play
            </div>
            <div className="font-display text-xl text-cyan-300 tabular-nums">
              {hof.highScoreSinglePlay.toLocaleString()}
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
