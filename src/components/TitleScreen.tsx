import React from 'react';
import { BookOpen, Trophy, Sparkles, UserPlus, Zap, Volume2, VolumeX } from 'lucide-react';
import { PLAYER_BY_ID, TOTAL_SET_CARDS } from '../data/players';
import { createCardInstance } from '../engine/scoring';
import { GameMode, HallOfFame } from '../types/game';
import { ChromeCard } from './ChromeCard';

interface TitleScreenProps {
  hof: HallOfFame;
  collectedCount: number;
  soundOn: boolean;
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

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hof,
  collectedCount,
  soundOn,
  onToggleSound,
  onStartGame,
  onOpenRookieMaker,
  onOpenBinder,
}) => {
  return (
    <div className="relative min-h-[100dvh] arena-bg overflow-hidden flex flex-col justify-between px-4 py-5 sm:py-8">
      {/* Subtle Top Controls */}
      <div className="mx-auto w-full max-w-6xl flex items-center justify-between gap-2 relative z-10">
        <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-amber-400/35 bg-slate-900/80 px-2.5 sm:px-3.5 py-1.5 text-[10px] sm:text-[11px] font-hud font-bold uppercase tracking-wider sm:tracking-widest text-amber-300 min-w-0 truncate">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">2025-26 TOPPS CHROME • {TOTAL_SET_CARDS}-CARD SET</span>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-900/80 hover:bg-slate-800 px-3 sm:px-3.5 py-1.5 text-xs font-hud font-semibold text-slate-200 cursor-pointer shrink-0 whitespace-nowrap"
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
        <div className="inline-block px-3 py-1 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 font-hud text-xs font-bold tracking-[0.28em] uppercase mb-2.5">
          TOPPS CHROME BASKETBALL ROGUELIKE
        </div>

        <h1 className="font-display text-5xl sm:text-7xl tracking-tight leading-none bg-gradient-to-b from-white via-cyan-100 to-amber-400 bg-clip-text text-transparent drop-shadow-[0_6px_30px_rgba(56,189,248,0.35)]">
          CHROME COURT
        </h1>

        <p className="mt-3 max-w-xl text-sm sm:text-base text-slate-300">
          Collect all <span className="text-white font-semibold">{TOTAL_SET_CARDS} official 2025-26 Topps Chrome Basketball cards</span> (stars, 50 Rookies &amp; 10 HOF Legends), stack{' '}
          <span className="text-amber-300 font-semibold">Refractor Multipliers</span> and{' '}
          <span className="text-cyan-300 font-semibold">PSA 10 / BGS 10 Slabs</span>, and rip hobby packs to win the NBA Finals!
        </p>

        {/* Interactive Full-Size Showcase Cards (horizontal swipe on iPhone, fanned row on iPad/Desktop) */}
        <div className="mt-5 sm:mt-6 w-full flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-3 sm:gap-5 overflow-x-auto sm:overflow-visible no-scrollbar px-3 py-3 snap-x snap-mandatory">
          {SHOWCASE_CARDS.map((card, i) => (
            <div
              key={card.templateId}
              className="shrink-0 snap-center transition-transform duration-300 hover:z-30"
              style={{
                transform: `rotate(${(i - 1.5) * 2.5}deg) translateY(${Math.abs(i - 1.5) * 3}px)`,
              }}
            >
              <ChromeCard card={card} />
            </div>
          ))}
        </div>

        {/* Play Mode Action Buttons */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={() => onStartGame('playoffs')}
            className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:brightness-110 px-7 py-4 font-display text-base sm:text-lg text-slate-950 shadow-[0_0_35px_rgba(251,191,36,0.5)] cursor-pointer transition-transform active:scale-95"
          >
            <Trophy className="w-5 h-5" />
            PLAYOFF RUN (3 NBA SERIES)
          </button>

          <button
            type="button"
            onClick={() => onStartGame('quick')}
            className="flex items-center gap-2 rounded-2xl border-2 border-cyan-400/70 bg-cyan-950/60 hover:bg-cyan-900/70 px-6 py-4 font-display text-base sm:text-lg text-cyan-200 shadow-[0_0_25px_rgba(56,189,248,0.25)] cursor-pointer transition-transform active:scale-95"
          >
            <Zap className="w-5 h-5 text-cyan-300" />
            QUICK GAME (4 QTRS VS LAKERS)
          </button>

          <button
            type="button"
            onClick={onOpenBinder}
            className="flex items-center gap-2 rounded-2xl border border-amber-400/55 bg-amber-950/45 hover:bg-amber-900/60 px-5 py-4 font-hud font-bold text-sm sm:text-base uppercase tracking-wider text-amber-200 cursor-pointer transition-all"
          >
            <BookOpen className="w-5 h-5 text-amber-300" />
            Set Binder
            <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold">
              {collectedCount}/{TOTAL_SET_CARDS}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenRookieMaker}
            className="flex items-center gap-2 rounded-2xl border border-fuchsia-400/50 bg-fuchsia-950/45 hover:bg-fuchsia-900/60 px-5 py-4 font-hud font-bold text-sm sm:text-base uppercase tracking-wider text-fuchsia-200 cursor-pointer transition-all"
          >
            <UserPlus className="w-5 h-5 text-fuchsia-300" />
            Make Your Own RC!
            {hof.savedRookies.length > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-fuchsia-400 text-slate-950 text-xs font-extrabold">
                {hof.savedRookies.length}
              </span>
            )}
          </button>
        </div>

        {/* Custom Rookies Active Notice */}
        {hof.savedRookies.length > 0 && (
          <div className="mt-3 text-xs font-hud text-emerald-300">
            ★ Custom Rookie Card{hof.savedRookies.length > 1 ? 's' : ''} ready for tip-off:{' '}
            {hof.savedRookies.map((r) => `${r.name} #${r.jerseyNumber || '1'}`).join(', ')}
          </div>
        )}
      </div>

      {/* Hall of Fame Stats Footer */}
      <div className="mx-auto w-full max-w-5xl relative z-10">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 rounded-2xl border border-white/10 bg-slate-900/70 backdrop-blur-md p-3.5 text-center">
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Set Binder
            </div>
            <div className="font-display text-xl text-emerald-300">
              {collectedCount}/{TOTAL_SET_CARDS}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Championships
            </div>
            <div className="font-display text-xl text-amber-300">🏆 {hof.championshipsWon}</div>
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Best Single Play
            </div>
            <div className="font-display text-xl text-cyan-300">
              {hof.highScoreSinglePlay.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              Packs Ripped
            </div>
            <div className="font-display text-xl text-fuchsia-300">{hof.packsRipped}</div>
          </div>
          <div>
            <div className="text-[10px] font-hud uppercase tracking-wider text-slate-400">
              1/1 Superfractors
            </div>
            <div className="font-display text-xl text-yellow-300">
              {hof.superfractorsPulled.length}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
