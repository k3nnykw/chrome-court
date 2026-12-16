import React, { useState } from 'react';
import {
  ArrowRight,
  RefreshCw,
  Sparkles,
  Scissors,
  Layers,
  ShoppingBag,
  ClipboardList,
} from 'lucide-react';
import { PACK_CONFIGS } from '../data/packs';
import { getNextRefractorTier, REFRACTORS } from '../data/refractors';
import {
  COMBO_BY_ID,
  DRILL_MULT_PER_LEVEL,
  DRILL_PTS_PER_LEVEL,
  getScaledCombo,
} from '../engine/scoring';
import { CardInstance, ComboLevels, PackType, RivalTeam, SlabTemplate } from '../types/game';
import { ChromeCard } from './ChromeCard';
import { PsaSlab } from './PsaSlab';

export const MAX_SLABS = 5;
export const CUT_COST = 4;
export const REROLL_COST = 3;
export const DRILL_COST = 5;
export const MIN_DECK_SIZE = 8;
export const FOIL_LAB_PTS_BONUS = 10;

interface HobbyShopProps {
  cash: number;
  deck: CardInstance[];
  slabs: SlabTemplate[];
  shopSlabs: SlabTemplate[];
  shopDrills: string[];
  comboLevels: ComboLevels;
  nextRival: RivalTeam;
  nextQuarter: number; // 1-4
  onBuyPack: (packType: PackType) => void;
  onBuySlab: (slab: SlabTemplate) => void;
  onBuyDrill: (comboId: string) => void;
  onSellSlab: (slabId: string) => void;
  onRerollSlabs: () => void;
  onUpgradeCard: (cardUid: string, cost: number) => void;
  onCutCard: (cardUid: string, cost: number) => void;
  onContinue: () => void;
}

export const HobbyShop: React.FC<HobbyShopProps> = ({
  cash,
  deck,
  slabs,
  shopSlabs,
  shopDrills,
  comboLevels,
  nextRival,
  nextQuarter,
  onBuyPack,
  onBuySlab,
  onBuyDrill,
  onSellSlab,
  onRerollSlabs,
  onUpgradeCard,
  onCutCard,
  onContinue,
}) => {
  const [activeStation, setActiveStation] = useState<'shop' | 'upgrade' | 'cut'>('shop');
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const markImageFailed = (url: string) =>
    setFailedImages((prev) => {
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  const nextTarget = nextRival.quarterTargets[nextQuarter - 1];
  const projectedInterest = Math.min(5, Math.floor(cash / 5));

  const upgradeableCards = [...deck].sort(
    (a, b) => REFRACTORS[b.refractor].tierIndex - REFRACTORS[a.refractor].tierIndex
  );

  const cuttableCards = [...deck].sort(
    (a, b) => REFRACTORS[a.refractor].tierIndex - REFRACTORS[b.refractor].tierIndex
  );

  return (
    <div className="min-h-[100dvh] arena-bg px-3 sm:px-6 py-5">
      <div className="mx-auto max-w-6xl">
        {/* Top Shop Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/30 bg-slate-900/85 backdrop-blur-md px-5 py-4 shadow-xl">
          <div>
            <div className="flex items-center gap-2 text-amber-300 font-hud text-xs uppercase tracking-[0.2em]">
              <ShoppingBag className="w-4 h-4" />
              BETWEEN-QUARTER TIMEOUT
            </div>
            <h1 className="font-display text-2xl sm:text-3xl bg-gradient-to-r from-white via-cyan-200 to-amber-300 bg-clip-text text-transparent">
              TOPPS CHROME HOBBY SHOP
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/60 px-4 py-1.5 text-center">
              <div className="text-[10px] font-hud uppercase tracking-wider text-emerald-300">
                Hobby Cash
              </div>
              <div className="font-display text-2xl text-emerald-300 leading-tight">${cash}</div>
              <div className="text-[9.5px] font-hud text-emerald-200/80">
                Interest next Q: +${projectedInterest} (max $5)
              </div>
            </div>

            <button
              type="button"
              onClick={onContinue}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:brightness-110 px-6 py-3 font-display text-sm sm:text-base text-slate-950 shadow-[0_0_25px_rgba(251,191,36,0.45)] cursor-pointer transition-transform active:scale-95"
            >
              <span>
                TIP OFF Q{nextQuarter} ({nextTarget.toLocaleString()} PTS)
              </span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Upcoming Opponent Scouting Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            {nextRival.logoUrl && !failedImages.has(nextRival.logoUrl) ? (
              <img
                src={nextRival.logoUrl}
                alt={nextRival.name}
                referrerPolicy="no-referrer"
                onError={() => markImageFailed(nextRival.logoUrl)}
                className="w-6 h-6 object-contain"
              />
            ) : (
              <span className="text-base leading-none">{nextRival.mascotEmoji}</span>
            )}
            <span className="font-hud font-bold uppercase text-cyan-300">
              NEXT UP: {nextRival.name} • QUARTER {nextQuarter}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-slate-300 font-hud">
              Deck: <strong className="text-white">{deck.length} Cards</strong> • Slabs:{' '}
              <strong className="text-amber-300">
                {slabs.length}/{MAX_SLABS}
              </strong>
            </div>
            {nextQuarter === 4 && (
              <div className="px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 font-hud font-semibold">
                🚨 Q4 BOSS ({nextRival.bossModifier.name}): {nextRival.bossModifier.description}
              </div>
            )}
          </div>
        </div>

        {/* Station Navigation Tabs */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveStation('shop')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-hud text-sm font-bold uppercase tracking-wider cursor-pointer transition-all ${
              activeStation === 'shop'
                ? 'bg-cyan-500 text-slate-950 shadow-lg'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Packs, Slabs & Drills
          </button>
          <button
            type="button"
            onClick={() => setActiveStation('upgrade')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-hud text-sm font-bold uppercase tracking-wider cursor-pointer transition-all ${
              activeStation === 'upgrade'
                ? 'bg-amber-400 text-slate-950 shadow-lg'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Layers className="w-4 h-4" />
            Refractor Foil Lab (+{FOIL_LAB_PTS_BONUS} PTS)
          </button>
          <button
            type="button"
            onClick={() => setActiveStation('cut')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-hud text-sm font-bold uppercase tracking-wider cursor-pointer transition-all ${
              activeStation === 'cut'
                ? 'bg-rose-500 text-white shadow-lg'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Scissors className="w-4 h-4" />
            Waive / Cut Player (${CUT_COST})
          </button>
        </div>

        {/* === MAIN SHOP: PACKS + GRADED SLABS + PLAYBOOK DRILLS === */}
        {activeStation === 'shop' && (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Wax Packs Shelf */}
            <div className="lg:col-span-6 rounded-2xl border border-cyan-400/25 bg-slate-900/75 p-5">
              <div className="mb-4">
                <h2 className="font-display text-xl text-white">RIP TOPPS CHROME PACKS</h2>
                <p className="text-xs text-slate-400">
                  Draft from the full 300-card 2025-26 Topps Chrome set (stars, 50 Rookies &amp; 10 HOF Legends) and chase 1/1 Superfractors!
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {(['blaster', 'hobby', 'jumbo'] as PackType[]).map((type) => {
                  const pack = PACK_CONFIGS[type];
                  const affordable = cash >= pack.price;
                  return (
                    <div
                      key={type}
                      className="flex flex-col justify-between rounded-xl border border-white/15 bg-slate-950/85 p-3 hover:border-amber-300/60 transition-all"
                    >
                      <div>
                        <div
                          className={`relative rounded-lg overflow-hidden bg-gradient-to-br ${pack.foilGradient} p-1.5 shadow-inner mb-2.5 h-32 flex items-center justify-center`}
                        >
                          {pack.boxImageUrl && !failedImages.has(pack.boxImageUrl) ? (
                            <img
                              src={pack.boxImageUrl}
                              alt={pack.name}
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => pack.boxImageUrl && markImageFailed(pack.boxImageUrl)}
                              className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
                            />
                          ) : (
                            <div className="text-center text-slate-950">
                              <div className="text-[9px] font-hud font-extrabold tracking-widest uppercase">
                                TOPPS CHROME
                              </div>
                              <div className="text-3xl my-1">🏀</div>
                            </div>
                          )}
                        </div>
                        <div className="font-display text-sm text-white leading-tight">
                          {pack.name}
                        </div>
                        <div className="text-[11px] font-hud font-bold text-amber-300 uppercase mt-0.5">
                          {pack.subtitle}
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                          {pack.guaranteeText}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => onBuyPack(type)}
                        className={`mt-4 w-full py-2 rounded-lg font-display text-sm tracking-wide transition-all ${
                          affordable
                            ? 'bg-gradient-to-r from-cyan-400 to-blue-500 hover:brightness-110 text-slate-950 cursor-pointer shadow-md'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        RIP PACK • ${pack.price}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Graded Slabs Display Case */}
            <div className="lg:col-span-6 rounded-2xl border border-amber-400/25 bg-slate-900/75 p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display text-xl text-white">GRADED SLAB CASE</h2>
                  <p className="text-xs text-slate-400">
                    PSA 10 / BGS 10 passive boosts! ({slabs.length}/{MAX_SLABS} equipped)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={cash < REROLL_COST}
                  onClick={onRerollSlabs}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-hud font-bold uppercase ${
                    cash >= REROLL_COST
                      ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40 cursor-pointer'
                      : 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reroll Shop (${REROLL_COST})
                </button>
              </div>

              {shopSlabs.length === 0 ? (
                <div className="py-10 text-center text-slate-400 text-sm">
                  Case sold out! Click Reroll for fresh Graded Slabs.
                </div>
              ) : (
                <div className="flex flex-wrap justify-center gap-3">
                  {shopSlabs.map((slab) => (
                    <PsaSlab
                      key={slab.id}
                      slab={slab}
                      buyPrice={slab.price}
                      canAfford={cash >= slab.price && slabs.length < MAX_SLABS}
                      onBuy={() => onBuySlab(slab)}
                    />
                  ))}
                </div>
              )}

              {slabs.length >= MAX_SLABS && (
                <p className="mt-3 text-center text-xs text-amber-300 font-hud">
                  Trophy shelf full ({MAX_SLABS}/{MAX_SLABS})! Sell a slab below to make room.
                </p>
              )}
            </div>

            {/* Coach's Playbook Drills (Permanent Combo Level-Ups!) */}
            <div className="lg:col-span-12 rounded-2xl border border-fuchsia-400/25 bg-slate-900/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-fuchsia-300" />
                  <div>
                    <h2 className="font-display text-lg text-white">COACH&apos;S PLAYBOOK DRILLS</h2>
                    <p className="text-xs text-slate-400">
                      Permanently level up a Basketball Play Combo (+{DRILL_PTS_PER_LEVEL} Base PTS &amp; +{DRILL_MULT_PER_LEVEL}x Mult per level!)
                    </p>
                  </div>
                </div>
              </div>

              {shopDrills.length === 0 ? (
                <div className="text-xs text-slate-400 font-hud py-2">
                  All drills completed this timeout!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {shopDrills.map((comboId) => {
                    const base = COMBO_BY_ID[comboId];
                    if (!base) return null;
                    const current = getScaledCombo(base, comboLevels);
                    const nextLevel = (current.level ?? 1) + 1;
                    const affordable = cash >= DRILL_COST;
                    return (
                      <div
                        key={comboId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-display text-sm text-white truncate">
                              {base.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/25 border border-fuchsia-400/50 text-[10px] font-hud font-bold text-fuchsia-200 shrink-0">
                              LV.{current.level} → {nextLevel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {base.tagline}
                          </div>
                          <div className="text-[11px] font-hud font-bold text-cyan-300 mt-1">
                            {current.basePts}→{current.basePts + DRILL_PTS_PER_LEVEL} PTS •{' '}
                            <span className="text-amber-300">
                              {current.baseMult.toFixed(2)}x→
                              {(current.baseMult + DRILL_MULT_PER_LEVEL).toFixed(2)}x
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!affordable}
                          onClick={() => onBuyDrill(comboId)}
                          className={`shrink-0 px-3 py-2 rounded-lg font-display text-xs tracking-wide ${
                            affordable
                              ? 'bg-gradient-to-r from-fuchsia-400 to-purple-400 hover:brightness-110 text-slate-950 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          TRAIN ${DRILL_COST}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Your Active Trophy Case (Sellable) */}
            {slabs.length > 0 && (
              <div className="lg:col-span-12 rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                <div className="text-xs font-hud font-bold uppercase tracking-wider text-slate-300 mb-3">
                  YOUR EQUIPPED GRADED SLAB SHELF ({slabs.length}/{MAX_SLABS})
                </div>
                <div className="flex flex-wrap gap-3">
                  {slabs.map((slab) => (
                    <PsaSlab
                      key={slab.id}
                      slab={slab}
                      compact
                      onSell={() => onSellSlab(slab.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* === REFRACTOR FOIL LAB (UPGRADE CARDS!) === */}
        {activeStation === 'upgrade' && (
          <div className="mt-5 rounded-2xl border border-amber-400/30 bg-slate-900/80 p-5">
            <div className="mb-4">
              <h2 className="font-display text-xl text-amber-300">REFRACTOR FOIL LAB</h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Click the upgrade button below any player to boost their Topps Chrome foil tier{' '}
                <strong className="text-cyan-300">AND train +{FOIL_LAB_PTS_BONUS} permanent PTS</strong>{' '}
                (all the way to <span className="text-amber-300 font-bold">1/1 GOLD SUPERFRACTOR</span>)!
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-4">
              {upgradeableCards.map((card) => {
                const nextTier = getNextRefractorTier(card.refractor);
                const cost = REFRACTORS[card.refractor].upgradeCost;
                const canUpgrade = nextTier !== null && cash >= cost;
                return (
                  <div key={card.uid} className="flex flex-col items-center gap-2">
                    <ChromeCard card={card} compact />
                    {nextTier ? (
                      <button
                        type="button"
                        disabled={!canUpgrade}
                        onClick={() => onUpgradeCard(card.uid, cost)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-hud font-bold uppercase tracking-wide transition-all ${
                          canUpgrade
                            ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 hover:brightness-110 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        → {REFRACTORS[nextTier].shortName} (${cost})
                      </button>
                    ) : (
                      <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-[10px] font-hud font-bold text-amber-300">
                        MAX 1/1 GRAIL!
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* === WAIVE / CUT STATION === */}
        {activeStation === 'cut' && (
          <div className="mt-5 rounded-2xl border border-rose-400/30 bg-slate-900/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-xl text-rose-300">WAIVE / CUT PLAYER</h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Pay ${CUT_COST} to waive a player from your deck so you draw your Superstars and Refractors way more often!
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs font-hud">
                Roster: <strong className="text-white">{deck.length}</strong> (Min {MIN_DECK_SIZE})
              </div>
            </div>

            {deck.length <= MIN_DECK_SIZE && (
              <div className="mb-4 rounded-xl bg-amber-950/60 border border-amber-400/40 px-4 py-2.5 text-xs font-hud text-amber-200 text-center">
                Minimum deck size reached ({deck.length}/{MIN_DECK_SIZE}) — draft more players from packs before waiving anyone else.
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-4">
              {cuttableCards.map((card) => {
                const canCut = cash >= CUT_COST && deck.length > MIN_DECK_SIZE;
                return (
                  <div key={card.uid} className="flex flex-col items-center gap-2">
                    <ChromeCard card={card} compact />
                    <button
                      type="button"
                      disabled={!canCut}
                      onClick={() => onCutCard(card.uid, CUT_COST)}
                      className={`w-full px-3 py-1.5 rounded-lg text-[11px] font-hud font-bold uppercase ${
                        canCut
                          ? 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      WAIVE PLAYER (${CUT_COST})
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
