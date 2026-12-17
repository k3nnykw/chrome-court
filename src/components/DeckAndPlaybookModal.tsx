import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Flame, ShieldCheck, X } from 'lucide-react';
import {
  buildExampleLineup,
  findPlayableCombosInHand,
  getShowcaseCardBadge,
} from '../data/comboShowcase';
import { REFRACTORS, REFRACTOR_ORDER } from '../data/refractors';
import {
  ALL_PLAY_COMBOS,
  COMBO_BY_ID,
  DRILL_MULT_PER_LEVEL,
  DRILL_PTS_PER_LEVEL,
  getScaledCombo,
} from '../engine/scoring';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CardInstance, ComboLevels, Position } from '../types/game';
import { sfx } from '../utils/sound';
import { ChromeCard } from './ChromeCard';

type ModalTabKey = 'playbook' | 'refractors' | 'deck';

interface DeckAndPlaybookModalProps {
  initialTab: 'deck' | 'playbook';
  deck: CardInstance[];
  hand?: CardInstance[];
  selectedCards?: CardInstance[];
  selectedComboId?: string | null;
  lastComboId?: string | null;
  drawPileUids: Set<string>;
  comboLevels: ComboLevels;
  comboPlayCounts?: Record<string, number>;
  okcRepeatPenaltyActive?: boolean;
  onClose: () => void;
}

const POS_ORDER: Record<Position, number> = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 };
const TAB_ORDER: ModalTabKey[] = ['playbook', 'refractors', 'deck'];
const EMPTY_CARDS: CardInstance[] = [];
const EMPTY_COUNTS: Record<string, number> = {};

interface MiniShowcaseCardProps {
  card: CardInstance;
  comboId: string;
  angleDeg: number;
  offsetY: number;
  zIndex: number;
}

const MiniShowcaseCard: React.FC<MiniShowcaseCardProps> = React.memo(
  ({ card, comboId, angleDeg, offsetY, zIndex }) => {
    const [failedArtUrl, setFailedArtUrl] = useState<string | null>(null);
    const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

    const { template } = card;
    const refInfo = REFRACTORS[card.refractor];
    const isRefractor = card.refractor !== 'base';
    const badge = getShowcaseCardBadge(card, comboId);

    const showArt = Boolean(template.cardArtUrl && failedArtUrl !== template.cardArtUrl);
    const showPhoto = Boolean(!showArt && template.photoUrl && failedPhotoUrl !== template.photoUrl);

    return (
      <div
        className="flex flex-col items-center shrink-0 select-none"
        style={{
          transform: `translateY(${offsetY}px) rotate(${angleDeg}deg)`,
          zIndex,
        }}
      >
        <span
          className={`mb-1 px-1.5 py-[1px] rounded-full text-[8.5px] sm:text-[9.5px] font-hud font-bold uppercase tracking-wider leading-tight border ${
            badge.active
              ? 'bg-cyan-500/25 border-cyan-300/75 text-cyan-200 shadow-[0_0_10px_rgba(56,189,248,0.45)]'
              : 'bg-black/65 border-white/15 text-slate-400'
          }`}
        >
          {badge.label}
        </span>

        <div
          className={`relative w-[48px] sm:w-[62px] lg:w-[74px] xl:w-[82px] aspect-[5/7] rounded-[7px] p-[1.5px] sm:p-[2px] shadow-[0_8px_18px_rgba(0,0,0,0.85)] ${
            isRefractor
              ? `bg-gradient-to-br ${refInfo.borderGradient} ring-1 ring-amber-200/45`
              : 'bg-gradient-to-b from-slate-300/55 via-slate-500/35 to-slate-800/70'
          }`}
        >
          <div className="relative h-full w-full overflow-hidden rounded-[5.5px] bg-[#090c14]">
            {showArt ? (
              <img
                src={template.cardArtUrl}
                alt={template.name}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setFailedArtUrl(template.cardArtUrl ?? null)}
                className="h-full w-full object-cover object-top"
              />
            ) : showPhoto ? (
              <div
                className="relative h-full w-full flex items-end justify-center overflow-hidden"
                style={{
                  background: `radial-gradient(circle at 50% 32%, ${template.secondaryColor}66, ${template.primaryColor}e0 62%, #070b14 100%)`,
                }}
              >
                <img
                  src={template.photoUrl}
                  alt={template.name}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPhotoUrl(template.photoUrl ?? null)}
                  className={
                    template.isCustom
                      ? 'h-full w-full object-cover object-top'
                      : 'max-h-[88%] w-auto object-contain object-bottom'
                  }
                />
              </div>
            ) : (
              <div
                className="h-full w-full flex flex-col items-center justify-center p-1 text-center"
                style={{
                  background: `linear-gradient(155deg, ${template.primaryColor}ee 0%, ${template.secondaryColor}88 55%, #090c14 100%)`,
                }}
              >
                <span className="font-display text-xs sm:text-sm text-white drop-shadow leading-none">
                  #{template.jerseyNumber}
                </span>
                <span className="mt-0.5 text-[7px] sm:text-[8px] font-hud font-bold uppercase text-amber-100 truncate w-full">
                  {template.nickname}
                </span>
              </div>
            )}

            {isRefractor && (
              <div
                className={`foil-overlay ${refInfo.foilClass} animate-none opacity-65`}
                aria-hidden="true"
              />
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-1 pt-2 pb-0.5 text-center">
              <div className="text-[7px] sm:text-[8px] font-hud font-bold text-white truncate leading-tight">
                {template.nickname}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

export const DeckAndPlaybookModal: React.FC<DeckAndPlaybookModalProps> = ({
  initialTab,
  deck,
  hand = EMPTY_CARDS,
  selectedCards = EMPTY_CARDS,
  selectedComboId = null,
  lastComboId = null,
  drawPileUids,
  comboLevels,
  comboPlayCounts = EMPTY_COUNTS,
  okcRepeatPenaltyActive = false,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTabKey>(initialTab);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<ModalTabKey, HTMLButtonElement | null>>({
    playbook: null,
    refractors: null,
    deck: null,
  });
  const optionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useDialogFocus(dialogRef, true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const playableMap = useMemo(
    () => findPlayableCombosInHand(hand, comboLevels),
    [hand, comboLevels]
  );

  const scaledCombos = useMemo(
    () => ALL_PLAY_COMBOS.map((c) => getScaledCombo(c, comboLevels)),
    [comboLevels]
  );

  const defaultComboId = useMemo(() => {
    if (selectedComboId && selectedCards.length > 0 && COMBO_BY_ID[selectedComboId]) {
      return selectedComboId;
    }
    for (const c of ALL_PLAY_COMBOS) {
      if (playableMap.has(c.id)) return c.id;
    }
    return 'starting_five';
  }, [selectedComboId, selectedCards.length, playableMap]);

  const [activeComboId, setActiveComboId] = useState<string>(defaultComboId);

  const activeCombo = useMemo(
    () => scaledCombos.find((c) => c.id === activeComboId) ?? scaledCombos[0],
    [scaledCombos, activeComboId]
  );

  const isSelectedCombo = Boolean(
    selectedComboId && selectedCards.length > 0 && activeCombo.id === selectedComboId
  );
  const isActiveBuildable =
    isSelectedCombo || playableMap.has(activeCombo.id);

  const { showcaseCards, showcaseSource } = useMemo<{
    showcaseCards: CardInstance[];
    showcaseSource: 'selected' | 'hand' | 'example';
  }>(() => {
    if (isSelectedCombo) {
      return { showcaseCards: selectedCards, showcaseSource: 'selected' };
    }
    const handWitness = playableMap.get(activeCombo.id);
    if (handWitness && handWitness.length > 0) {
      return { showcaseCards: handWitness, showcaseSource: 'hand' };
    }
    return { showcaseCards: buildExampleLineup(activeCombo.id), showcaseSource: 'example' };
  }, [isSelectedCombo, selectedCards, playableMap, activeCombo.id]);

  const { displayPts, displayMult } = useMemo(() => {
    if (activeCombo.id === 'team_play') {
      const extra =
        showcaseSource === 'example' ? 0 : Math.max(0, showcaseCards.length - 2);
      return {
        displayPts: activeCombo.basePts + extra * 4,
        displayMult: Number((activeCombo.baseMult + extra * 0.05).toFixed(2)),
      };
    }
    return {
      displayPts: activeCombo.basePts,
      displayMult: activeCombo.baseMult,
    };
  }, [activeCombo, showcaseSource, showcaseCards.length]);

  const embiidCountersShowcase =
    showcaseSource !== 'example' && showcaseCards.some((c) => c.templateId === 'embiid');

  const sortedDeck = useMemo(
    () =>
      [...deck].sort((a, b) => {
        const tierDiff = REFRACTORS[b.refractor].tierIndex - REFRACTORS[a.refractor].tierIndex;
        if (tierDiff !== 0) return tierDiff;
        return POS_ORDER[a.template.position] - POS_ORDER[b.template.position];
      }),
    [deck]
  );

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = TAB_ORDER.indexOf(tab);
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TAB_ORDER.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TAB_ORDER.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const nextTab = TAB_ORDER[nextIdx];
      sfx.playButtonClick('ui');
      setTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const handleListboxKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = scaledCombos.findIndex((c) => c.id === activeCombo.id);
    let nextIdx = -1;
    if (e.key === 'ArrowDown') nextIdx = Math.min(scaledCombos.length - 1, idx + 1);
    else if (e.key === 'ArrowUp') nextIdx = Math.max(0, idx - 1);
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = scaledCombos.length - 1;
    if (nextIdx >= 0 && nextIdx !== idx) {
      e.preventDefault();
      const nextId = scaledCombos[nextIdx].id;
      setActiveComboId(nextId);
      const node = optionRefs.current[nextId];
      if (node) {
        node.focus();
        node.scrollIntoView({ block: 'nearest' });
      }
    }
  };

  const handleRowPointerSelect = (comboId: string) => {
    sfx.playButtonClick('ui');
    setActiveComboId(comboId);
    const splitEl = splitRef.current;
    if (splitEl && splitEl.scrollHeight > splitEl.clientHeight && splitEl.scrollTop > 24) {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      splitEl.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  };

  const activePlayedCount = comboPlayCounts[activeCombo.id] ?? 0;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Deck and Playbook"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-md modal-safe-backdrop outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="vault-glass relative flex flex-col w-full max-w-5xl h-[min(780px,88dvh,100%)] rounded-2xl border border-amber-300/35 shadow-[0_24px_70px_rgba(0,0,0,0.9),0_0_32px_rgba(251,191,36,0.12)] overflow-hidden">
        {/* Single-Row Championship Vault 3-Tab Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 sm:py-3.5 border-b border-amber-200/15 bg-black/45 shrink-0">
          <div
            role="tablist"
            aria-label="Playbook and Deck Sections"
            onKeyDown={handleTabKeyDown}
            className="flex items-center gap-1.5 sm:gap-2 min-w-0"
          >
            <button
              ref={(el) => {
                tabRefs.current.playbook = el;
              }}
              id="playbook-tab-playbook"
              type="button"
              role="tab"
              aria-selected={tab === 'playbook'}
              aria-controls="playbook-tabpanel"
              tabIndex={tab === 'playbook' ? 0 : -1}
              onClick={() => {
                sfx.playButtonClick('ui');
                setTab('playbook');
              }}
              className={`px-2 sm:px-4 py-1.5 sm:py-2 rounded-xl font-hud text-[10.5px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                tab === 'playbook'
                  ? 'btn-bevel-gold'
                  : 'vault-pill text-slate-300 hover:text-white hover:brightness-125'
              }`}
            >
              <span className="sm:hidden">COMBOS</span>
              <span className="hidden sm:inline">PLAYBOOK COMBOS</span>
            </button>

            <button
              ref={(el) => {
                tabRefs.current.refractors = el;
              }}
              id="playbook-tab-refractors"
              type="button"
              role="tab"
              aria-selected={tab === 'refractors'}
              aria-controls="playbook-tabpanel"
              tabIndex={tab === 'refractors' ? 0 : -1}
              onClick={() => {
                sfx.playButtonClick('ui');
                setTab('refractors');
              }}
              className={`px-2 sm:px-4 py-1.5 sm:py-2 rounded-xl font-hud text-[10.5px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                tab === 'refractors'
                  ? 'btn-bevel-gold'
                  : 'vault-pill text-slate-300 hover:text-white hover:brightness-125'
              }`}
            >
              <span className="sm:hidden">REFRACTORS</span>
              <span className="hidden sm:inline">REFRACTOR TIERS</span>
            </button>

            <button
              ref={(el) => {
                tabRefs.current.deck = el;
              }}
              id="playbook-tab-deck"
              type="button"
              role="tab"
              aria-selected={tab === 'deck'}
              aria-controls="playbook-tabpanel"
              tabIndex={tab === 'deck' ? 0 : -1}
              onClick={() => {
                sfx.playButtonClick('ui');
                setTab('deck');
              }}
              className={`px-2 sm:px-4 py-1.5 sm:py-2 rounded-xl font-hud text-[10.5px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer transition-all outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                tab === 'deck'
                  ? 'btn-bevel-gold'
                  : 'vault-pill text-slate-300 hover:text-white hover:brightness-125'
              }`}
            >
              <span className="sm:hidden">DECK ({deck.length})</span>
              <span className="hidden sm:inline">MY DECK ({deck.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.playButtonClick('ui');
              onClose();
            }}
            className="vault-pill w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-slate-200 hover:text-white hover:brightness-125 cursor-pointer shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            aria-label="Close"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* === TAB 1: VARIATION B "COURTSIDE TACTICAL SHOWCASE" SPLIT-VIEW === */}
        {tab === 'playbook' && (
          <div
            ref={splitRef}
            id="playbook-tabpanel"
            role="tabpanel"
            aria-labelledby="playbook-tab-playbook"
            className="playbook-split gap-2.5 sm:gap-4 p-2.5 sm:p-4 lg:p-5"
          >
            {/* Left Column (Below Showcase on < lg): Balatro Ranked 15-Combo Ladder */}
            <div
              role="listbox"
              aria-label="Playbook Combos"
              onKeyDown={handleListboxKeyDown}
              className="playbook-ladder space-y-1.5 pr-0.5 sm:pr-1"
            >
              {scaledCombos.map((combo) => {
                const isActive = combo.id === activeCombo.id;
                const rowIsSelected = Boolean(
                  selectedComboId && selectedCards.length > 0 && combo.id === selectedComboId
                );
                const isBuildable = rowIsSelected || playableMap.has(combo.id);
                const playedCount = comboPlayCounts[combo.id] ?? 0;
                const level = combo.level ?? 1;

                return (
                  <div
                    key={combo.id}
                    ref={(el) => {
                      optionRefs.current[combo.id] = el;
                    }}
                    role="option"
                    aria-selected={isActive}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => handleRowPointerSelect(combo.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveComboId(combo.id);
                      }
                    }}
                    className={`group rounded-xl border px-2.5 sm:px-3 py-2 cursor-pointer transition-all outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                      isActive
                        ? 'border-amber-300/80 bg-gradient-to-r from-amber-400/18 via-amber-500/10 to-black/70 shadow-[0_0_20px_rgba(251,191,36,0.22),inset_0_1px_0_rgba(255,245,214,0.25)]'
                        : 'border-amber-200/14 bg-black/50 hover:border-amber-200/35 hover:bg-black/65'
                    }`}
                  >
                    {/* Responsive Row Interior: 2-line compact on < sm, crisp single-row Balatro bar on sm+ */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                      {/* Left Cluster: Availability Dot + LVL Pill + Name + Selected Tag */}
                      <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          {hand.length > 0 && (
                            <span
                              title={isBuildable ? 'Buildable in your hand' : 'Not in current hand'}
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isBuildable
                                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                                  : 'border border-slate-500/80 bg-transparent'
                              }`}
                              aria-hidden="true"
                            />
                          )}

                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-md border font-hud text-[9.5px] font-bold uppercase tracking-wider tabular-nums ${
                              level > 1
                                ? 'bg-fuchsia-500/25 border-fuchsia-300/65 text-fuchsia-100 shadow-[0_0_8px_rgba(217,70,239,0.3)]'
                                : 'bg-white/6 border-amber-200/20 text-amber-100/85'
                            }`}
                          >
                            LVL.{level}
                          </span>

                          <span
                            className={`font-display text-[12px] sm:text-[13px] tracking-wide truncate ${
                              isActive ? 'text-amber-200' : 'text-white'
                            }`}
                          >
                            {combo.name}
                          </span>

                          {rowIsSelected && (
                            <span className="shrink-0 px-1.5 py-[1px] rounded-full bg-amber-400/25 border border-amber-300/70 text-[8.5px] font-hud font-bold uppercase tracking-wider text-amber-200">
                              ★ SELECTED
                            </span>
                          )}
                        </div>

                        {/* Mobile-only right played counter on Line 1 */}
                        <span className="sm:hidden shrink-0 font-hud text-[11px] font-bold text-slate-400 tabular-nums">
                          #{playedCount}
                        </span>
                      </div>

                      {/* Right Cluster: Gold PTS × Cyan MULT Pills + Played Counter + Active Chevron */}
                      <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                        <div className="flex items-center gap-1 sm:gap-1.5">
                          <span className="px-2 py-0.5 rounded-lg border border-amber-300/50 bg-amber-950/55 font-hud text-[10.5px] sm:text-[11px] font-bold text-amber-200 tabular-nums whitespace-nowrap">
                            {combo.basePts} PTS
                          </span>
                          <span className="font-display text-[11px] text-amber-200/60">×</span>
                          <span className="px-2 py-0.5 rounded-lg border border-cyan-300/55 bg-cyan-950/60 font-hud text-[10.5px] sm:text-[11px] font-bold text-cyan-200 tabular-nums whitespace-nowrap">
                            {combo.baseMult.toFixed(2)}x
                            <span className="hidden xl:inline"> MULT</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <span
                            className="hidden sm:inline-block min-w-[26px] text-right font-hud text-[11px] font-bold text-slate-400 tabular-nums"
                            title={`Played ${playedCount} time${playedCount === 1 ? '' : 's'} this run`}
                          >
                            #{playedCount}
                          </span>
                          <ChevronRight
                            className={`w-3.5 h-3.5 transition-opacity ${
                              isActive
                                ? 'text-amber-300 opacity-100'
                                : 'text-slate-500 opacity-0 group-hover:opacity-60'
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Column (Pinned Top on < lg): Live Tactical Card Showcase Pane */}
            <div className="playbook-showcase rounded-2xl border border-amber-300/30 bg-gradient-to-b from-[#171310]/92 via-[#0f0c0a]/95 to-[#090808]/98 p-2.5 sm:p-3.5 lg:p-5 flex flex-col justify-between lg:justify-center lg:gap-5 shadow-[inset_0_1px_0_rgba(255,244,214,0.18),0_12px_28px_rgba(0,0,0,0.65)]">
              {/* Showcase Title & Live Status Badges */}
              <div className="text-center">
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  <h3 className="font-display text-base sm:text-xl lg:text-2xl tracking-wide bg-gradient-to-b from-[#fff7dc] via-[#f5cf7a] to-[#c98e30] bg-clip-text text-transparent leading-tight">
                    {activeCombo.name}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-md border font-hud text-[10px] font-bold uppercase tracking-wider tabular-nums ${
                      (activeCombo.level ?? 1) > 1
                        ? 'bg-fuchsia-500/25 border-fuchsia-300/65 text-fuchsia-100'
                        : 'bg-white/8 border-amber-200/25 text-amber-100/90'
                    }`}
                  >
                    LVL.{activeCombo.level ?? 1}
                  </span>
                </div>

                {/* Live Availability & ON FIRE / OKC Press Boss Badges */}
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                  {hand.length > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] sm:text-[10.5px] font-hud font-bold uppercase tracking-wider ${
                        isSelectedCombo
                          ? 'bg-amber-400/25 border-amber-300/75 text-amber-200'
                          : isActiveBuildable
                            ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                            : 'bg-white/5 border-white/15 text-slate-400'
                      }`}
                    >
                      {isSelectedCombo
                        ? '★ CURRENTLY SELECTED'
                        : isActiveBuildable
                          ? '✓ BUILDABLE IN HAND'
                          : 'NOT IN CURRENT HAND'}
                    </span>
                  )}

                  {lastComboId && activeCombo.id !== lastComboId && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] sm:text-[10.5px] font-hud font-bold uppercase tracking-wider ${
                        isActiveBuildable
                          ? 'bg-orange-500/22 border-orange-400/75 text-orange-200 shadow-[0_0_12px_rgba(251,146,60,0.35)]'
                          : 'bg-amber-950/50 border-amber-400/30 text-amber-200/75'
                      }`}
                    >
                      <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {isActiveBuildable ? 'ON FIRE ×1.25 READY' : '+×1.25 IF PLAYED'}
                    </span>
                  )}

                  {lastComboId && activeCombo.id === lastComboId && (
                    okcRepeatPenaltyActive ? (
                      embiidCountersShowcase ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-emerald-500/20 border-emerald-400/70 text-emerald-200 text-[9.5px] sm:text-[10.5px] font-hud font-bold uppercase tracking-wider">
                          <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                          BOSS COUNTERED (EMBIID)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-rose-950/85 border-rose-400/75 text-rose-200 text-[9.5px] sm:text-[10.5px] font-hud font-bold uppercase tracking-wider animate-pulse">
                          ⚠️ OKC PRESS ×0.65 IF REPEATED
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full border bg-white/5 border-white/15 text-slate-400 text-[9.5px] sm:text-[10.5px] font-hud font-bold uppercase tracking-wider">
                        PLAYED LAST TURN — VARY FOR 🔥
                      </span>
                    )
                  )}
                </div>
              </div>

              {/* Fanned Miniature Real 2025-26 Topps Chrome Card Showcase */}
              <div className="my-2 sm:my-3 lg:my-4 flex flex-col items-center">
                <div className="mb-1 text-[8.5px] sm:text-[9.5px] font-hud font-bold uppercase tracking-[0.2em] text-amber-200/75">
                  {showcaseSource === 'selected'
                    ? 'YOUR SELECTED LINEUP'
                    : showcaseSource === 'hand'
                      ? 'FROM YOUR HAND'
                      : 'EXAMPLE LINEUP'}
                </div>

                <div className="relative flex items-end justify-center -space-x-2 sm:-space-x-1.5 pt-1 pb-2 min-h-[88px] sm:min-h-[112px] lg:min-h-[138px] xl:min-h-[154px]">
                  {showcaseCards.map((card, idx) => {
                    const count = showcaseCards.length;
                    const center = (count - 1) / 2;
                    const norm = count <= 1 ? 0 : (idx - center) / Math.max(1, center);
                    const angleDeg = count <= 1 ? 0 : Number((norm * (count >= 4 ? 7 : 5)).toFixed(1));
                    const offsetY = count <= 1 ? 0 : Math.round(norm * norm * 6);
                    return (
                      <MiniShowcaseCard
                        key={`${activeCombo.id}_${card.uid}`}
                        card={card}
                        comboId={activeCombo.id}
                        angleDeg={angleDeg}
                        offsetY={offsetY}
                        zIndex={10 + idx}
                      />
                    );
                  })}
                </div>

                <p className="text-[11px] sm:text-xs text-slate-200/90 text-center leading-snug max-w-sm">
                  {activeCombo.tagline}
                </p>
              </div>

              {/* Balatro Equation Boxes & Level Progression Footer */}
              <div className="pt-2 border-t border-amber-200/15 flex flex-col items-center gap-1.5 sm:gap-2">
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  <div className="rounded-xl border border-amber-300/60 bg-amber-950/55 px-2.5 sm:px-3.5 py-1 shadow-inner">
                    <span className="font-display text-sm sm:text-lg lg:text-xl text-amber-200 tabular-nums">
                      {displayPts} PTS
                    </span>
                  </div>
                  <span className="font-display text-sm sm:text-lg text-amber-200/70">×</span>
                  <div className="rounded-xl border border-cyan-300/65 bg-cyan-950/65 px-2.5 sm:px-3.5 py-1 shadow-[0_0_16px_rgba(56,189,248,0.22)]">
                    <span className="font-display text-sm sm:text-lg lg:text-xl text-cyan-200 tabular-nums">
                      {displayMult.toFixed(2)}x MULT
                    </span>
                  </div>
                  <span className="text-[10.5px] sm:text-xs font-hud font-bold text-emerald-300/90 tabular-nums">
                    = {Math.round(displayPts * displayMult).toLocaleString()} BASE
                  </span>
                </div>

                <div className="flex flex-wrap lg:flex-col items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-300/90 text-center">
                  {activeCombo.id === 'team_play' ? (
                    <span>
                      <span className="lg:hidden">+4 PTS &amp; +0.05x/card beyond 2 • Not drillable</span>
                      <span className="hidden lg:inline">
                        +4 PTS &amp; +0.05x MULT per extra card beyond 2 • Not upgradable via Drills
                      </span>
                    </span>
                  ) : (
                    <span>
                      <span className="lg:hidden">
                        Next LVL:{' '}
                        <strong className="text-amber-200">+{DRILL_PTS_PER_LEVEL} PTS</strong>,{' '}
                        <strong className="text-cyan-300">+{DRILL_MULT_PER_LEVEL.toFixed(2)}x</strong>
                      </span>
                      <span className="hidden lg:inline">
                        Next Level:{' '}
                        <strong className="text-amber-200">+{DRILL_PTS_PER_LEVEL} PTS</strong>,{' '}
                        <strong className="text-cyan-300">+{DRILL_MULT_PER_LEVEL.toFixed(2)}x MULT</strong>{' '}
                        via Playbook Drills
                      </span>
                    </span>
                  )}
                  <span className="text-amber-200/50 lg:hidden" aria-hidden="true">•</span>
                  <span className="font-hud font-bold text-slate-300 tabular-nums">
                    <span className="lg:hidden">Played: {activePlayedCount}</span>
                    <span className="hidden lg:inline">Times Played This Run: {activePlayedCount}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === TAB 2: TOPPS CHROME REFRACTOR TIERS === */}
        {tab === 'refractors' && (
          <div
            id="playbook-tabpanel"
            role="tabpanel"
            aria-labelledby="playbook-tab-refractors"
            tabIndex={0}
            className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {REFRACTOR_ORDER.map((tierId) => {
                const r = REFRACTORS[tierId];
                const serialBadge =
                  r.serialMax !== undefined
                    ? r.serialMax === 1
                      ? '1/1'
                      : `/${r.serialMax}`
                    : null;

                return (
                  <div
                    key={tierId}
                    className="rounded-xl border border-amber-200/18 bg-black/55 overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.45)]"
                  >
                    {/* Authentic Chrome Border & Foil Swatch Strip */}
                    <div
                      className={`relative h-2.5 w-full overflow-hidden bg-gradient-to-r ${r.borderGradient}`}
                      aria-hidden="true"
                    >
                      <div className={`foil-overlay ${r.foilClass} animate-none opacity-80`} />
                    </div>

                    <div className="p-3 sm:p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-hud font-bold uppercase border ${r.badgeColor}`}
                          >
                            {r.name}
                          </span>
                          {serialBadge && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-300/40 text-[9.5px] font-hud font-bold text-amber-200 tabular-nums">
                              {serialBadge}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1 text-[10.5px] font-hud font-bold tabular-nums">
                          {tierId === 'base' ? (
                            <span className="text-slate-300">Base Stats</span>
                          ) : (
                            <>
                              <span className="text-amber-200">+{r.bonusPts} PTS</span>
                              <span className="text-slate-500">•</span>
                              <span className="text-cyan-300">+{r.bonusMult.toFixed(2)}x</span>
                              {r.multFactor && (
                                <>
                                  <span className="text-slate-500">•</span>
                                  <span className="text-fuchsia-300">×{r.multFactor} MULT</span>
                                </>
                              )}
                              {r.bonusCash && (
                                <>
                                  <span className="text-slate-500">•</span>
                                  <span className="text-emerald-300">+${r.bonusCash}</span>
                                </>
                              )}
                              {r.extraDraw && (
                                <>
                                  <span className="text-slate-500">•</span>
                                  <span className="text-violet-300">+{r.extraDraw} Card Draw</span>
                                </>
                              )}
                              {r.retrigger && (
                                <>
                                  <span className="text-slate-500">•</span>
                                  <span className="text-rose-300">2× Retrigger</span>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-300/85 mt-1.5 leading-snug">
                        {r.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* === TAB 3: MY DECK (DRAW PILE TRACKER) === */}
        {tab === 'deck' && (
          <div
            id="playbook-tabpanel"
            role="tabpanel"
            aria-labelledby="playbook-tab-deck"
            tabIndex={0}
            className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs">
              <p className="text-slate-300">
                <span className="text-cyan-300 font-bold">Glowing cyan ring</span> = still in Draw Pile.{' '}
                <span className="text-slate-400">Dimmed</span> = currently in your hand or discard pile.
              </p>
              <span className="vault-pill px-3 py-1 rounded-full font-hud font-bold text-cyan-200 tabular-nums">
                {drawPileUids.size}/{deck.length} left in Draw Pile
              </span>
            </div>
            <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
              {sortedDeck.map((card) => {
                const inDrawPile = drawPileUids.has(card.uid);
                return (
                  <div
                    key={card.uid}
                    className={`rounded-xl transition-all ${
                      inDrawPile
                        ? 'ring-2 ring-cyan-400/80 shadow-[0_0_18px_rgba(56,189,248,0.4)]'
                        : 'opacity-45 grayscale-[30%]'
                    }`}
                  >
                    <ChromeCard card={card} compact lazyImage />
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
