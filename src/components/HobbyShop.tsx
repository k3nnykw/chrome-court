import React, { useMemo, useState } from 'react';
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
  CUT_COST,
  DRILL_COST,
  FOIL_LAB_PTS_BONUS,
  MAX_SLABS,
  MIN_DECK_SIZE,
  REROLL_COST,
} from '../data/shopConstants';
import { sfx } from '../utils/sound';
import {
  COMBO_BY_ID,
  DRILL_MULT_PER_LEVEL,
  DRILL_PTS_PER_LEVEL,
  getScaledCombo,
} from '../engine/scoring';
import { CardInstance, ComboLevels, PackType, RivalTeam, SlabTemplate } from '../types/game';
import { ChromeCard } from './ChromeCard';
import { PsaSlab } from './PsaSlab';
import { VaultBackdrop } from './VaultBackdrop';

export { CUT_COST, DRILL_COST, FOIL_LAB_PTS_BONUS, MAX_SLABS, MIN_DECK_SIZE, REROLL_COST };

const PACK_TIER_ACCENTS: Record<PackType, { rim: string; glow: string }> = {
  blaster: {
    rim: 'border-cyan-300/40',
    glow: 'radial-gradient(circle at 50% 45%, rgba(56,189,248,0.22), rgba(8,8,11,0.96) 72%)',
  },
  hobby: {
    rim: 'border-amber-300/45',
    glow: 'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.26), rgba(8,8,11,0.96) 72%)',
  },
  jumbo: {
    rim: 'border-amber-200/60',
    glow: 'radial-gradient(circle at 50% 45%, rgba(253,224,71,0.34), rgba(14,10,6,0.96) 72%)',
  },
};

interface HobbyShopProps {
  cash: number;
  deck: CardInstance[];
  slabs: SlabTemplate[];
  shopSlabs: SlabTemplate[];
  shopDrills: string[];
  comboLevels: ComboLevels;
  nextRival: RivalTeam;
  nextQuarter: number; // 1-4
  paused?: boolean;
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
  paused = false,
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

  const upgradeableCards = useMemo(
    () =>
      [...deck].sort(
        (a, b) => REFRACTORS[b.refractor].tierIndex - REFRACTORS[a.refractor].tierIndex
      ),
    [deck]
  );

  const cuttableCards = useMemo(
    () =>
      [...deck].sort(
        (a, b) => REFRACTORS[a.refractor].tierIndex - REFRACTORS[b.refractor].tierIndex
      ),
    [deck]
  );

  return (
    <div
      data-stage-paused={paused ? 'true' : undefined}
      className="relative min-h-[100dvh] screen-safe arena-bg overflow-x-hidden flex flex-col"
    >
      <VaultBackdrop dimmed paused={paused} />

      <div className="relative z-10 flex-1 px-3 sm:px-6 py-4 sm:py-5">
      <div className="mx-auto max-w-6xl">
        {/* Top Shop Header Bar */}
        <div className="vault-glass flex flex-wrap items-center justify-between gap-4 rounded-2xl border-amber-300/35 px-4 sm:px-5 py-3.5 sm:py-4">
          <div>
            <div className="flex items-center gap-2 text-amber-300 font-hud text-xs uppercase tracking-[0.22em]">
              <ShoppingBag className="w-4 h-4" />
              BETWEEN-QUARTER TIMEOUT
            </div>
            <h1 className="font-display text-2xl sm:text-3xl bg-gradient-to-b from-[#fff7dc] via-[#f5cf7a] to-[#c98b2c] bg-clip-text text-transparent">
              TOPPS CHROME HOBBY SHOP
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-emerald-400/35 bg-black/55 px-4 py-1.5 text-center shadow-inner">
              <div className="text-[10px] font-hud uppercase tracking-wider text-emerald-300">
                Hobby Cash
              </div>
              <div className="font-display text-2xl text-emerald-300 leading-tight tabular-nums">
                ${cash}
              </div>
              <div className="text-[9.5px] font-hud text-emerald-200/80">
                Interest next Q: +${projectedInterest} (max $5)
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                sfx.playButtonClick('primary');
                onContinue();
              }}
              className="btn-bevel-gold btn-ready-sheen flex items-center gap-2 rounded-xl px-5 sm:px-6 py-3 font-display text-sm sm:text-base cursor-pointer transition-all"
            >
              <span>
                TIP OFF Q{nextQuarter} ({nextTarget.toLocaleString()} PTS)
              </span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Upcoming Opponent Scouting Strip */}
        <div className="vault-glass mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs">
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
            <span className="font-hud font-bold uppercase tracking-wider text-amber-200">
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
              <div className="px-2.5 py-1 rounded-lg bg-rose-950/80 border border-rose-400/50 text-rose-100 font-hud font-semibold">
                🚨 Q4 BOSS ({nextRival.bossModifier.name}):{' '}
                {nextRival.bossModifier.description.replace(/^Q4\s+Boss:\s*/i, '')}
              </div>
            )}
          </div>
        </div>

        {/* Unified Machined Vault Station Navigation Tabs */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={activeStation === 'shop'}
            onClick={() => {
              sfx.playButtonClick('ui');
              setActiveStation('shop');
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-hud text-xs sm:text-sm font-bold uppercase tracking-wider cursor-pointer transition-all ${
              activeStation === 'shop'
                ? 'btn-bevel-cyan'
                : 'vault-pill text-slate-200 hover:brightness-125'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Packs, Slabs &amp; Drills
          </button>
          <button
            type="button"
            aria-pressed={activeStation === 'upgrade'}
            onClick={() => {
              sfx.playButtonClick('ui');
              setActiveStation('upgrade');
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-hud text-xs sm:text-sm font-bold uppercase tracking-wider cursor-pointer transition-all ${
              activeStation === 'upgrade'
                ? 'btn-bevel-gold'
                : 'vault-pill text-slate-200 hover:brightness-125'
            }`}
          >
            <Layers className="w-4 h-4" />
            Refractor Foil Lab (+{FOIL_LAB_PTS_BONUS} PTS)
          </button>
          <button
            type="button"
            aria-pressed={activeStation === 'cut'}
            onClick={() => {
              sfx.playButtonClick('ui');
              setActiveStation('cut');
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-hud text-xs sm:text-sm font-bold uppercase tracking-wider cursor-pointer transition-all ${
              activeStation === 'cut'
                ? 'btn-bevel-crimson'
                : 'vault-pill text-slate-200 hover:brightness-125'
            }`}
          >
            <Scissors className="w-4 h-4" />
            Waive / Cut Player (${CUT_COST})
          </button>
        </div>

        {/* === MAIN SHOP: PACKS + GRADED SLABS + PLAYBOOK DRILLS === */}
        {activeStation === 'shop' && (
          <div className="mt-4 grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Wax Packs Smoked-Obsidian Vitrine Shelf */}
            <div className="xl:col-span-6 vault-glass rounded-2xl border-amber-200/25 p-4 sm:p-5 flex flex-col">
              <div className="mb-3.5">
                <h2 className="font-display text-xl text-white">RIP TOPPS CHROME PACKS</h2>
                <p className="text-xs text-slate-300/85">
                  Draft from the full 300-card 2025-26 Topps Chrome set (stars, 50 Rookies &amp; 10 HOF Legends) and chase 1/1 Superfractors!
                </p>
              </div>

              {/* Horizontal snap tray on iPhone (< sm), 3-col grid on sm+ */}
              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible flex-1">
                {(['blaster', 'hobby', 'jumbo'] as PackType[]).map((type) => {
                  const pack = PACK_CONFIGS[type];
                  const accent = PACK_TIER_ACCENTS[type];
                  const affordable = cash >= pack.price;
                  return (
                    <div
                      key={type}
                      className={`shrink-0 w-[220px] sm:w-auto snap-center flex flex-col justify-between rounded-xl border ${accent.rim} bg-black/70 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_24px_rgba(0,0,0,0.72)] hover:border-amber-300/75 transition-all`}
                    >
                      <div>
                        {/* Smoked-Obsidian Museum Vitrine Display Box */}
                        <div
                          className="relative rounded-lg overflow-hidden border border-white/15 p-2 mb-2.5 h-32 flex items-center justify-center shadow-[inset_0_4px_16px_rgba(0,0,0,0.85)]"
                          style={{ background: accent.glow }}
                        >
                          {pack.boxImageUrl && !failedImages.has(pack.boxImageUrl) ? (
                            <img
                              src={pack.boxImageUrl}
                              alt={pack.name}
                              decoding="async"
                              onError={() => pack.boxImageUrl && markImageFailed(pack.boxImageUrl)}
                              className="h-full max-w-[88%] w-auto object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.88)]"
                            />
                          ) : (
                            <div className="text-center text-amber-200">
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
                        <div className="text-[10.5px] font-hud font-bold text-amber-300 uppercase mt-0.5">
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
                            ? 'btn-bevel-cyan cursor-pointer'
                            : 'btn-bevel-disabled cursor-not-allowed'
                        }`}
                      >
                        RIP PACK • ${pack.price}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Graded Slabs Illuminated Display Case (slabs seated squarely inside wide 3D brass plinth!) */}
            <div className="xl:col-span-6 brass-pedestal rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display text-xl text-white">GRADED SLAB CASE</h2>
                  <p className="text-xs text-amber-100/75">
                    PSA 10 / BGS 10 passive boosts! ({slabs.length}/{MAX_SLABS} equipped)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={cash < REROLL_COST}
                  onClick={onRerollSlabs}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-hud font-bold uppercase transition-all ${
                    cash >= REROLL_COST
                      ? 'vault-pill border-amber-300/45 text-amber-200 hover:brightness-125 cursor-pointer'
                      : 'btn-bevel-disabled cursor-not-allowed'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reroll (${REROLL_COST})
                </button>
              </div>

              {shopSlabs.length === 0 ? (
                <div className="my-auto py-10 text-center text-amber-100/70 text-sm font-hud">
                  Case sold out! Click Reroll for fresh Graded Slabs.
                </div>
              ) : (
                <div className="my-auto flex flex-col items-center w-full">
                  <div className="relative z-20 w-full overflow-x-auto no-scrollbar snap-x snap-proximity sm:overflow-visible -mb-4">
                    <div className="mx-auto w-fit flex flex-nowrap items-stretch sm:justify-center gap-2.5 sm:gap-3 xl:gap-2 px-2 pb-1">
                      {shopSlabs.map((slab) => (
                        <div key={slab.id} className="shrink-0 snap-start flex">
                          <PsaSlab
                            slab={slab}
                            buyPrice={slab.price}
                            canAfford={cash >= slab.price && slabs.length < MAX_SLABS}
                            onBuy={() => onBuySlab(slab)}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  <img
                    src="./assets/brass-pedestal.webp"
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none relative z-10 w-full max-w-[540px] aspect-[800/173] object-contain opacity-95 drop-shadow-[0_14px_24px_rgba(0,0,0,0.9)]"
                  />
                </div>
              )}

              {slabs.length >= MAX_SLABS && (
                <p className="mt-2 text-center text-xs text-amber-300 font-hud">
                  Trophy shelf full ({MAX_SLABS}/{MAX_SLABS})! Sell a slab below to make room.
                </p>
              )}
            </div>

            {/* Coach's Playbook Drills (Unified Vault Styling!) */}
            <div className="xl:col-span-12 vault-glass rounded-2xl border-amber-200/25 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-amber-300" />
                  <div>
                    <h2 className="font-display text-lg text-white">COACH&apos;S PLAYBOOK DRILLS</h2>
                    <p className="text-xs text-slate-300/85">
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
                        className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/20 bg-black/65 px-3.5 py-3 shadow-inner"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-display text-sm text-white truncate">
                              {base.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/45 text-[10px] font-hud font-bold text-amber-200 shrink-0">
                              LV.{current.level} → {nextLevel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {base.tagline}
                          </div>
                          <div className="text-[11px] font-hud font-bold text-cyan-300 mt-1 tabular-nums">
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
                          className={`shrink-0 px-3.5 py-2 rounded-lg font-display text-xs tracking-wide transition-all ${
                            affordable
                              ? 'btn-bevel-gold cursor-pointer'
                              : 'btn-bevel-disabled cursor-not-allowed'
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
              <div className="xl:col-span-12 brass-pedestal rounded-2xl p-4">
                <div className="text-xs font-hud font-bold uppercase tracking-wider text-amber-200 mb-3">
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
          <div className="mt-5 vault-glass rounded-2xl border-amber-300/35 p-5">
            <div className="mb-4">
              <h2 className="font-display text-xl text-amber-200">REFRACTOR FOIL LAB</h2>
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
                    <ChromeCard card={card} compact lazyImage />
                    {nextTier ? (
                      <button
                        type="button"
                        disabled={!canUpgrade}
                        onClick={() => onUpgradeCard(card.uid, cost)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-hud font-bold uppercase tracking-wide transition-all ${
                          canUpgrade
                            ? 'btn-bevel-gold cursor-pointer'
                            : 'btn-bevel-disabled cursor-not-allowed'
                        }`}
                      >
                        → {REFRACTORS[nextTier].shortName} (${cost})
                      </button>
                    ) : (
                      <div className="vault-pill px-2.5 py-1.5 rounded-lg border-amber-300/50 text-[10px] font-hud font-bold text-amber-300">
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
          <div className="mt-5 vault-glass rounded-2xl border-rose-400/35 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-xl text-rose-300">WAIVE / CUT PLAYER</h2>
                <p className="text-xs sm:text-sm text-slate-300">
                  Pay ${CUT_COST} to waive a player from your deck so you draw your Superstars and Refractors way more often!
                </p>
              </div>
              <div className="vault-pill px-3 py-1.5 rounded-full text-xs font-hud">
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
                    <ChromeCard card={card} compact lazyImage />
                    <button
                      type="button"
                      disabled={!canCut}
                      onClick={() => onCutCard(card.uid, CUT_COST)}
                      className={`w-full px-3 py-1.5 rounded-lg text-[11px] font-hud font-bold uppercase transition-all ${
                        canCut
                          ? 'btn-bevel-crimson cursor-pointer'
                          : 'btn-bevel-disabled cursor-not-allowed'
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
    </div>
  );
};
