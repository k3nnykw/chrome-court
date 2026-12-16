import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, BookOpen, Layers } from 'lucide-react';
import { REFRACTORS, REFRACTOR_ORDER } from '../data/refractors';
import { ALL_PLAY_COMBOS, getScaledCombo } from '../engine/scoring';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CardInstance, ComboLevels, Position } from '../types/game';
import { sfx } from '../utils/sound';
import { ChromeCard } from './ChromeCard';

interface DeckAndPlaybookModalProps {
  initialTab: 'deck' | 'playbook';
  deck: CardInstance[];
  drawPileUids: Set<string>;
  comboLevels: ComboLevels;
  onClose: () => void;
}

const POS_ORDER: Record<Position, number> = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 };

export const DeckAndPlaybookModal: React.FC<DeckAndPlaybookModalProps> = ({
  initialTab,
  deck,
  drawPileUids,
  comboLevels,
  onClose,
}) => {
  const [tab, setTab] = useState<'deck' | 'playbook'>(initialTab);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef, true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sortedDeck = useMemo(
    () =>
      [...deck].sort((a, b) => {
        const tierDiff = REFRACTORS[b.refractor].tierIndex - REFRACTORS[a.refractor].tierIndex;
        if (tierDiff !== 0) return tierDiff;
        return POS_ORDER[a.template.position] - POS_ORDER[b.template.position];
      }),
    [deck]
  );

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Deck and Playbook"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md modal-safe-backdrop outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-5xl max-h-[88dvh] rounded-2xl border border-cyan-400/30 bg-[#0a1020] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 sm:py-4 border-b border-white/10 bg-slate-900/80 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              aria-pressed={tab === 'deck'}
              onClick={() => {
                sfx.playButtonClick('ui');
                setTab('deck');
              }}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl font-hud text-xs sm:text-sm font-bold uppercase cursor-pointer ${
                tab === 'deck'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" />
              My Deck ({deck.length})
            </button>
            <button
              type="button"
              aria-pressed={tab === 'playbook'}
              onClick={() => {
                sfx.playButtonClick('ui');
                setTab('playbook');
              }}
              className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl font-hud text-xs sm:text-sm font-bold uppercase cursor-pointer ${
                tab === 'playbook'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              Playbook &amp; Refractors
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.playButtonClick('ui');
              onClose();
            }}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'deck' ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs">
                <p className="text-slate-300">
                  <span className="text-cyan-300 font-bold">Glowing cyan ring</span> = still in Draw Pile.{' '}
                  <span className="text-slate-400">Dimmed</span> = currently in your hand or discard pile.
                </p>
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-cyan-400/35 font-hud font-bold text-cyan-200">
                  {drawPileUids.size}/{deck.length} left in Draw Pile
                </span>
              </div>
              <div className="flex flex-wrap justify-center gap-4">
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
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Basketball Lineup Combos */}
              <div>
                <h3 className="font-display text-lg text-amber-300 mb-3">
                  BASKETBALL LINEUP COMBOS
                </h3>
                <div className="space-y-2">
                  {ALL_PLAY_COMBOS.map((rawCombo) => {
                    const combo = getScaledCombo(rawCombo, comboLevels);
                    return (
                      <div
                        key={combo.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display text-sm text-white">{combo.name}</span>
                            {(combo.level ?? 1) > 1 && (
                              <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/25 border border-fuchsia-400/50 text-[9.5px] font-hud font-bold text-fuchsia-200">
                                LV.{combo.level}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400">{combo.tagline}</div>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          {combo.id === 'team_play' ? (
                            <>
                              <span className="font-hud font-bold text-cyan-300 text-xs">
                                {combo.basePts}–{combo.basePts + 8} PTS
                              </span>{' '}
                              <span className="text-slate-500">×</span>{' '}
                              <span className="font-hud font-bold text-amber-300 text-xs">
                                {combo.baseMult.toFixed(2)}–{(combo.baseMult + 0.1).toFixed(2)}x
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="font-hud font-bold text-cyan-300 text-xs">
                                {combo.basePts} PTS
                              </span>{' '}
                              <span className="text-slate-500">×</span>{' '}
                              <span className="font-hud font-bold text-amber-300 text-xs">
                                {combo.baseMult.toFixed(2)}x
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Topps Chrome Refractor Tiers */}
              <div>
                <h3 className="font-display text-lg text-cyan-300 mb-3">
                  TOPPS CHROME REFRACTOR TIERS
                </h3>
                <div className="space-y-2">
                  {REFRACTOR_ORDER.map((tierId) => {
                    const r = REFRACTORS[tierId];
                    return (
                      <div
                        key={tierId}
                        className="rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-hud font-bold uppercase border ${r.badgeColor}`}
                          >
                            {r.name}
                          </span>
                          <span className="text-xs font-hud font-bold text-slate-200">
                            {tierId === 'base'
                              ? 'Base Stats'
                              : `+${r.bonusPts} PTS • +${r.bonusMult.toFixed(2)}x${
                                  r.multFactor ? ` • ×${r.multFactor}` : ''
                                }`}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{r.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
