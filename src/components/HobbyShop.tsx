import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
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
import { resolveBlueprintTarget } from '../data/slabs';
import {
  CUT_COST,
  DRILL_COST,
  FOIL_LAB_PTS_BONUS,
  getPrestigeCost,
  MAX_SLABS,
  MIN_DECK_SIZE,
  PRESTIGE_COST_STEP,
  PRESTIGE_PTS_BONUS,
  REROLL_COST,
} from '../data/shopConstants';
import { formatCompactScore } from '../utils/formatScore';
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

export {
  CUT_COST,
  DRILL_COST,
  FOIL_LAB_PTS_BONUS,
  getPrestigeCost,
  MAX_SLABS,
  MIN_DECK_SIZE,
  PRESTIGE_COST_STEP,
  PRESTIGE_PTS_BONUS,
  REROLL_COST,
};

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
  nextOvertimeRound?: number; // 0 for regular rounds, 1+ for Endless Overtime
  paused?: boolean;
  onBuyPack: (packType: PackType) => void;
  onBuySlab: (slab: SlabTemplate) => void;
  onBuyDrill: (comboId: string) => void;
  onSellSlab: (slabId: string) => void;
  onMoveSlab?: (slabId: string, delta: -1 | 1) => void;
  onRerollSlabs: () => void;
  onUpgradeCard: (cardUid: string) => void;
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
  nextOvertimeRound = 0,
  paused = false,
  onBuyPack,
  onBuySlab,
  onBuyDrill,
  onSellSlab,
  onMoveSlab,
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
      [...deck].sort((a, b) => {
        const tierDiff = REFRACTORS[b.refractor].tierIndex - REFRACTORS[a.refractor].tierIndex;
        if (tierDiff !== 0) return tierDiff;
        const prestigeDiff = (b.prestigeLevel ?? 0) - (a.prestigeLevel ?? 0);
        if (prestigeDiff !== 0) return prestigeDiff;
        const ptsDiff =
          b.template.basePts + b.bonusPermanentPts - (a.template.basePts + a.bonusPermanentPts);
        if (ptsDiff !== 0) return ptsDiff;
        return a.uid.localeCompare(b.uid);
      }),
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
              <span title={`${nextTarget.toLocaleString()} PTS`}>
                TIP OFF {nextOvertimeRound > 0 ? `OT ${nextOvertimeRound} ` : ''}Q{nextQuarter} (
                {formatCompactScore(nextTarget)} PTS)
              </span>
              <ArrowRight className="w-5 h-5 shrink-0" />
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
              NEXT UP: {nextOvertimeRound > 0 ? `OT ${nextOvertimeRound} • ` : ''}
              {nextRival.name} • QUARTER {nextQuarter}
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
            Foil Lab &amp; Prestige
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

            {/* Your Active Trophy Case (Sellable + Balatro-style Reordering for Playbook Blueprint!) */}
            {slabs.length > 0 && (() => {
              const blueprintTarget = resolveBlueprintTarget(slabs);
              return (
                <div className="xl:col-span-12 brass-pedestal rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="text-xs font-hud font-bold uppercase tracking-wider text-amber-200">
                      YOUR EQUIPPED GRADED SLAB SHELF ({slabs.length}/{MAX_SLABS})
                    </div>
                    {slabs.length > 1 && onMoveSlab && (
                      <div className="text-[10.5px] font-hud text-slate-300/85">
                        Use ← / → to reorder Slabs (positions Playbook Blueprint!)
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {slabs.map((slab, idx) => (
                      <div key={slab.id} className="w-[128px] flex flex-col items-center gap-1.5">
                        <PsaSlab
                          slab={slab}
                          compact
                          onSell={() => onSellSlab(slab.id)}
                        />
                        {slab.id === 'slab_blueprint' && (
                          <span
                            title={
                              blueprintTarget ? `Copies: ${blueprintTarget.name}` : 'No target'
                            }
                            className={`max-w-full truncate px-2 py-0.5 rounded-full text-[9.5px] font-hud font-bold uppercase tracking-wide border ${
                              blueprintTarget
                                ? 'bg-cyan-950/85 border-cyan-300/55 text-cyan-200'
                                : 'bg-black/65 border-white/15 text-slate-400'
                            }`}
                          >
                            {blueprintTarget ? `Copies: ${blueprintTarget.name}` : 'No target'}
                          </span>
                        )}
                        {slabs.length > 1 && onMoveSlab && (
                          <div className="w-full flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              aria-label={`Move ${slab.name} left`}
                              onClick={() => {
                                sfx.playButtonClick('ui');
                                onMoveSlab(slab.id, -1);
                              }}
                              className="vault-pill flex-1 min-h-[34px] flex items-center justify-center px-2 py-1 rounded text-[10px] font-hud font-bold text-slate-100 hover:brightness-125 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === slabs.length - 1}
                              aria-label={`Move ${slab.name} right`}
                              onClick={() => {
                                sfx.playButtonClick('ui');
                                onMoveSlab(slab.id, 1);
                              }}
                              className="vault-pill flex-1 min-h-[34px] flex items-center justify-center px-2 py-1 rounded text-[10px] font-hud font-bold text-slate-100 hover:brightness-125 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* === REFRACTOR FOIL LAB & PRESTIGE TRAINING === */}
        {activeStation === 'upgrade' && (
          <div className="mt-5 vault-glass rounded-2xl border-amber-300/35 p-5">
            <div className="mb-4">
              <h2 className="font-display text-xl text-amber-200">
                REFRACTOR FOIL LAB &amp; PRESTIGE
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Boost any card&apos;s Topps Chrome foil tier{' '}
                <strong className="text-cyan-300">(+{FOIL_LAB_PTS_BONUS} permanent PTS)</strong> all
                the way to <span className="text-amber-300 font-bold">1/1 SUPERFRACTOR</span> — then
                keep leveling forever with{' '}
                <strong className="text-cyan-200">
                  ★ Prestige Training (+{PRESTIGE_PTS_BONUS} PTS, +${PRESTIGE_COST_STEP}/lv)
                </strong>
                !
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-4">
              {upgradeableCards.map((card) => {
                const nextTier = getNextRefractorTier(card.refractor);
                const foilCost = REFRACTORS[card.refractor].upgradeCost;
                const canFoilUpgrade = nextTier !== null && cash >= foilCost;
                const prestigeLevel = card.prestigeLevel ?? 0;
                const prestigeCost = getPrestigeCost(prestigeLevel);
                const canPrestige = nextTier === null && cash >= prestigeCost;
                return (
                  <div
                    key={card.uid}
                    className="w-[122px] sm:w-[132px] xl:w-[144px] flex flex-col items-center gap-2"
                  >
                    <ChromeCard card={card} compact lazyImage />
                    {nextTier ? (
                      <button
                        type="button"
                        disabled={!canFoilUpgrade}
                        onClick={() => onUpgradeCard(card.uid)}
                        className={`w-full px-2 py-1.5 rounded-lg text-[10.5px] font-hud font-bold uppercase tracking-wide transition-all ${
                          canFoilUpgrade
                            ? 'btn-bevel-gold cursor-pointer'
                            : 'btn-bevel-disabled cursor-not-allowed'
                        }`}
                      >
                        → {REFRACTORS[nextTier].shortName} (${foilCost})
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canPrestige}
                        onClick={() => onUpgradeCard(card.uid)}
                        className={`w-full px-1.5 py-1.5 rounded-lg text-[10px] leading-tight font-hud font-bold uppercase tracking-wide transition-all flex flex-col items-center justify-center ${
                          canPrestige
                            ? 'btn-bevel-cyan cursor-pointer'
                            : 'btn-bevel-disabled cursor-not-allowed'
                        }`}
                      >
                        <span>★ PRESTIGE P{prestigeLevel + 1}</span>
                        <span className="text-[9.5px] opacity-90 tabular-nums">
                          +{PRESTIGE_PTS_BONUS} PTS • ${prestigeCost}
                        </span>
                      </button>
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
                  <div
                    key={card.uid}
                    className="w-[122px] sm:w-[132px] xl:w-[144px] flex flex-col items-center gap-2"
                  >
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
