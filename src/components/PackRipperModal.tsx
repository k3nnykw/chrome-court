import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Check } from 'lucide-react';
import { PACK_CONFIGS } from '../data/packs';
import { REFRACTORS } from '../data/refractors';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CardInstance, PackType } from '../types/game';
import { fireConfetti, resetConfetti } from '../utils/confetti';
import { sfx } from '../utils/sound';
import { ChromeCard } from './ChromeCard';

interface PackRipperModalProps {
  packType: PackType;
  cards: CardInstance[];
  newCardIds?: Set<string>;
  onConfirmDraft: (selectedCards: CardInstance[]) => void;
}

export const PackRipperModal: React.FC<PackRipperModalProps> = ({
  packType,
  cards,
  newCardIds,
  onConfirmDraft,
}) => {
  const pack = PACK_CONFIGS[packType];
  const [ripping, setRipping] = useState(false);
  const [ripped, setRipped] = useState(false);
  const [revealedUids, setRevealedUids] = useState<string[]>([]);
  const [flippingUids, setFlippingUids] = useState<string[]>([]);
  const [pickedUids, setPickedUids] = useState<string[]>([]);
  const [bigPullBanner, setBigPullBanner] = useState<string | null>(null);
  const [failedBoxUrl, setFailedBoxUrl] = useState<string | null>(null);
  const bestBannerTierRef = useRef(-1);
  const submittedRef = useRef(false);
  const ripTimerRef = useRef<number | null>(null);
  const flipTimersRef = useRef<number[]>([]);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef, true);

  useEffect(() => {
    return () => {
      if (ripTimerRef.current !== null) window.clearTimeout(ripTimerRef.current);
      flipTimersRef.current.forEach((id) => window.clearTimeout(id));
      flipTimersRef.current = [];
      resetConfetti();
    };
  }, []);

  const triggerTransientFlip = (uids: string[]) => {
    setFlippingUids((prev) => Array.from(new Set([...prev, ...uids])));
    const id = window.setTimeout(() => {
      setFlippingUids((prev) => prev.filter((u) => !uids.includes(u)));
    }, 520);
    flipTimersRef.current.push(id);
  };

  const allRevealed = revealedUids.length === cards.length;

  const triggerBigPull = (card: CardInstance) => {
    const info = REFRACTORS[card.refractor];
    if (card.refractor === 'superfractor') {
      if (info.tierIndex >= bestBannerTierRef.current) {
        bestBannerTierRef.current = info.tierIndex;
        setBigPullBanner(`1-OF-1 GOLD SUPERFRACTOR!! ${card.template.name.toUpperCase()}!`);
      }
      fireConfetti({
        particleCount: 140,
        spread: 110,
        origin: { y: 0.5 },
        colors: ['#fef08a', '#f59e0b', '#fbbf24', '#ffffff'],
      });
    } else if (card.refractor === 'red' || card.refractor === 'gold') {
      if (info.tierIndex > bestBannerTierRef.current) {
        bestBannerTierRef.current = info.tierIndex;
        setBigPullBanner(`MASSIVE HIT! ${info.name.toUpperCase()} ${card.template.name}!`);
      }
      fireConfetti({
        particleCount: 70,
        spread: 80,
        origin: { y: 0.52 },
        colors:
          card.refractor === 'red'
            ? ['#ef4444', '#fb923c', '#ffffff']
            : ['#fbbf24', '#fef08a', '#ffffff'],
      });
    }
  };

  const handleRipPack = () => {
    if (ripped || ripping) return;
    sfx.playPackRip();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setRipped(true);
      return;
    }

    setRipping(true);
    fireConfetti({
      particleCount: 55,
      spread: 75,
      origin: { y: 0.52 },
      colors: ['#38bdf8', '#fbbf24', '#fde68a', '#ffffff'],
    });
    ripTimerRef.current = window.setTimeout(() => {
      setRipping(false);
      setRipped(true);
      ripTimerRef.current = null;
    }, 380);
  };

  const revealCard = (card: CardInstance, idx: number) => {
    if (revealedUids.includes(card.uid)) return;
    const tier = REFRACTORS[card.refractor];
    const pan = cards.length > 1 ? ((idx / (cards.length - 1)) - 0.5) * 1.1 : 0;
    sfx.playCardReveal(tier.tierIndex, pan);
    setRevealedUids((prev) => [...prev, card.uid]);
    triggerTransientFlip([card.uid]);
    triggerBigPull(card);
  };

  const handleRevealAll = () => {
    const unrevealed = cards.filter((c) => !revealedUids.includes(c.uid));
    if (unrevealed.length === 0) return;

    let bestCard = unrevealed[0];
    let highestTier = REFRACTORS[bestCard.refractor].tierIndex;
    for (const c of unrevealed) {
      const t = REFRACTORS[c.refractor].tierIndex;
      if (t >= highestTier) {
        highestTier = t;
        bestCard = c;
      }
    }

    setRevealedUids(cards.map((c) => c.uid));
    triggerTransientFlip(unrevealed.map((c) => c.uid));
    sfx.playCardReveal(highestTier);
    triggerBigPull(bestCard);
  };

  const togglePick = (card: CardInstance, idx: number) => {
    if (!revealedUids.includes(card.uid)) {
      revealCard(card, idx);
      return;
    }
    const pan = cards.length > 1 ? ((idx / (cards.length - 1)) - 0.5) * 1.1 : 0;
    sfx.playCardSelect(!pickedUids.includes(card.uid), pan);
    setPickedUids((prev) => {
      if (prev.includes(card.uid)) {
        return prev.filter((id) => id !== card.uid);
      }
      if (prev.length >= pack.pickCount) {
        return [...prev.slice(1), card.uid];
      }
      return [...prev, card.uid];
    });
  };

  const handleFinish = () => {
    if (submittedRef.current || pickedUids.length !== pack.pickCount) return;
    submittedRef.current = true;
    resetConfetti();
    const chosen = cards.filter((c) => pickedUids.includes(c.uid));
    sfx.playCashRegister();
    onConfirmDraft(chosen);
  };

  const isReadyToConfirm = pickedUids.length === pack.pickCount;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${pack.name} Pack Break`}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/88 backdrop-blur-md modal-safe-backdrop overflow-y-auto overflow-x-hidden outline-none"
    >
      <div className="vault-glass relative my-auto w-full max-w-5xl rounded-2xl border-amber-300/40 p-3.5 sm:p-8 shadow-[0_0_90px_rgba(251,191,36,0.22)]">
        <div
          className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden bg-[radial-gradient(ellipse_at_50%_18%,rgba(251,191,36,0.16),transparent_60%),radial-gradient(ellipse_at_50%_100%,rgba(56,189,248,0.14),transparent_60%)]"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col items-center">
          <div className="flex items-center gap-2 text-amber-300 font-hud text-xs uppercase tracking-[0.25em] mb-1">
            <Sparkles className="w-4 h-4" />
            TOPPS CHROME HOBBY BREAK
            <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="font-display text-2xl sm:text-4xl text-center bg-gradient-to-b from-[#fff7dc] via-[#f5cf7a] to-[#c98b2c] bg-clip-text text-transparent">
            {pack.name.toUpperCase()}
          </h2>
          <p className="text-slate-300 text-xs sm:text-sm mt-1 text-center">
            {!ripped
              ? pack.guaranteeText
              : !allRevealed
                ? 'Tap each card to flip it — or click Reveal All!'
                : `Pick ${pack.pickCount} card${pack.pickCount > 1 ? 's' : ''} to add to your Championship Deck!`}
          </p>

          {bigPullBanner && (
            <div className="mt-3 px-4 py-1.5 rounded-full bg-gradient-to-b from-[#fff3c4] via-amber-400 to-amber-500 text-slate-950 font-display text-xs sm:text-sm tracking-wide shadow-[0_0_28px_rgba(251,191,36,0.85)] animate-card-pop text-center">
              🔥 {bigPullBanner} 🔥
            </div>
          )}

          {!ripped ? (
            <div className="my-7 flex flex-col items-center">
              <button
                type="button"
                onClick={handleRipPack}
                className={`${
                  !ripping ? 'animate-pack-shake hover:scale-105 motion-reduce:hover:scale-100' : ''
                } group relative w-56 sm:w-64 h-80 sm:h-96 rounded-2xl p-[4px] bg-gradient-to-br from-[#fff3c4] via-amber-400 to-amber-700 shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_36px_rgba(251,191,36,0.28)] cursor-pointer transition-transform motion-reduce:transition-none`}
              >
                {/* Unclipped Light Fissure Bloom radiating cleanly past foil edges when ripped */}
                {ripping && (
                  <div
                    className="animate-pack-fissure pointer-events-none absolute top-4 -inset-x-6 z-40 h-14 bg-[radial-gradient(ellipse_at_50%_50%,rgba(255,252,235,0.98),rgba(251,191,36,0.85)_42%,rgba(56,189,248,0.48)_68%,transparent_88%)]"
                    aria-hidden="true"
                  />
                )}
                <div className="h-full w-full rounded-[13px] bg-gradient-to-b from-[#1a1715] via-[#0e0c0b] to-[#080706] flex flex-col justify-between relative border border-amber-200/30">
                  <div
                    className={`relative z-30 h-7 shrink-0 w-full rounded-t-[12px] bg-gradient-to-r from-amber-500 via-[#fff0be] to-amber-500 flex items-center justify-center border-b-2 border-dashed border-black/70 ${
                      ripping ? 'animate-tear-strip' : ''
                    }`}
                  >
                    <span className="text-[10px] font-hud font-extrabold tracking-[0.28em] text-slate-950 uppercase">
                      ✂ TEAR HERE TO RIP ✂
                    </span>
                  </div>

                  <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center p-3 text-center">
                    <div className="absolute inset-0 foil-refractor opacity-35" />
                    <div className="relative z-10 flex flex-col items-center max-w-full">
                      <div className="inline-block px-2.5 py-0.5 rounded-full bg-black/60 border border-amber-300/40 text-[10px] font-hud font-bold tracking-[0.2em] text-amber-200 mb-2">
                        2025-26 TOPPS CHROME
                      </div>
                      {pack.boxImageUrl && failedBoxUrl !== pack.boxImageUrl ? (
                        <img
                          src={pack.boxImageUrl}
                          alt={pack.name}
                          decoding="async"
                          onError={() => setFailedBoxUrl(pack.boxImageUrl ?? null)}
                          className="h-32 sm:h-44 max-w-full w-auto object-contain drop-shadow-[0_14px_28px_rgba(0,0,0,0.88)] my-1"
                        />
                      ) : (
                        <div className="my-3 text-5xl">🏀</div>
                      )}
                      <div className="font-hud text-sm font-bold text-amber-200 tracking-wider uppercase mt-2">
                        {pack.name}
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">{pack.subtitle}</div>
                    </div>
                  </div>

                  <div className="h-6 shrink-0 w-full rounded-b-[12px] bg-gradient-to-r from-amber-600 via-[#fae39e] to-amber-600 flex items-center justify-center">
                    <span className="text-[9px] font-hud font-extrabold tracking-[0.25em] text-slate-950">
                      CHASE 1/1 SUPERFRACTORS
                    </span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleRipPack}
                className="btn-bevel-gold mt-6 px-8 py-3 rounded-xl font-display text-lg tracking-wide cursor-pointer transition-all"
              >
                RIP PACK OPEN!
              </button>
            </div>
          ) : (
            <div className="w-full mt-10">
              <div className="flex flex-wrap items-center justify-center gap-x-3 sm:gap-x-5 gap-y-10">
                {cards.map((card, idx) => {
                  const isRevealed = revealedUids.includes(card.uid);
                  const isPicked = pickedUids.includes(card.uid);
                  const isNewToBinder = Boolean(isRevealed && newCardIds?.has(card.templateId));
                  const pan = cards.length > 1 ? ((idx / (cards.length - 1)) - 0.5) * 1.1 : 0;
                  return (
                    <div key={card.uid} className="animate-card-pop">
                      <ChromeCard
                        card={card}
                        faceDown={!isRevealed}
                        flipReveal={flippingUids.includes(card.uid)}
                        selected={isPicked}
                        panPosition={pan}
                        badgeText={
                          isPicked ? 'DRAFTED ✓' : isNewToBinder ? '★ NEW TO BINDER!' : undefined
                        }
                        onClick={() => togglePick(card, idx)}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                {!allRevealed && (
                  <button
                    type="button"
                    onClick={handleRevealAll}
                    className="btn-bevel-cyan px-6 py-2.5 rounded-xl font-hud font-bold uppercase tracking-wider cursor-pointer transition-all"
                  >
                    Reveal All Cards
                  </button>
                )}

                {allRevealed && (
                  <button
                    type="button"
                    disabled={!isReadyToConfirm}
                    onClick={handleFinish}
                    className={`flex items-center gap-2 px-8 py-3 rounded-xl font-display text-base sm:text-lg tracking-wide transition-all ${
                      isReadyToConfirm
                        ? 'btn-bevel-gold cursor-pointer'
                        : 'btn-bevel-disabled cursor-not-allowed'
                    }`}
                  >
                    {isReadyToConfirm && <Check className="w-5 h-5" />}
                    {isReadyToConfirm
                      ? `ADD ${pack.pickCount} CARD${pack.pickCount > 1 ? 'S' : ''} TO DECK`
                      : `SELECT ${pack.pickCount - pickedUids.length} MORE CARD${
                          pack.pickCount - pickedUids.length > 1 ? 'S' : ''
                        }`}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
