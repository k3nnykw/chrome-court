import React, { useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Sparkles, Check } from 'lucide-react';
import { PACK_CONFIGS } from '../data/packs';
import { REFRACTORS } from '../data/refractors';
import { CardInstance, PackType } from '../types/game';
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
  const [ripped, setRipped] = useState(false);
  const [revealedUids, setRevealedUids] = useState<string[]>([]);
  const [pickedUids, setPickedUids] = useState<string[]>([]);
  const [bigPullBanner, setBigPullBanner] = useState<string | null>(null);
  const [failedBoxUrl, setFailedBoxUrl] = useState<string | null>(null);
  const bestBannerTierRef = useRef(-1);
  const submittedRef = useRef(false);

  const allRevealed = revealedUids.length === cards.length;

  const triggerBigPull = (card: CardInstance) => {
    const info = REFRACTORS[card.refractor];
    if (card.refractor === 'superfractor') {
      if (info.tierIndex >= bestBannerTierRef.current) {
        bestBannerTierRef.current = info.tierIndex;
        setBigPullBanner(`1-OF-1 GOLD SUPERFRACTOR!! ${card.template.name.toUpperCase()}!`);
      }
      confetti({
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
      confetti({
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
    if (ripped) return;
    sfx.playPackRip();
    setRipped(true);
    confetti({
      particleCount: 55,
      spread: 75,
      origin: { y: 0.55 },
      colors: ['#38bdf8', '#fbbf24', '#e879f9', '#ffffff'],
    });
  };

  const revealCard = (card: CardInstance) => {
    if (revealedUids.includes(card.uid)) return;
    const tier = REFRACTORS[card.refractor];
    sfx.playCardReveal(tier.tierIndex);
    setRevealedUids((prev) => [...prev, card.uid]);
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
    sfx.playCardReveal(highestTier);
    triggerBigPull(bestCard);
  };

  const togglePick = (card: CardInstance) => {
    if (!revealedUids.includes(card.uid)) {
      revealCard(card);
      return;
    }
    sfx.playCardSelect(!pickedUids.includes(card.uid));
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
    const chosen = cards.filter((c) => pickedUids.includes(c.uid));
    sfx.playCashRegister();
    onConfirmDraft(chosen);
  };

  const isReadyToConfirm = pickedUids.length === pack.pickCount;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/92 backdrop-blur-md modal-safe-backdrop overflow-y-auto">
      <div className="relative my-auto w-full max-w-5xl rounded-2xl border border-amber-400/35 bg-[#090e1d] p-5 sm:p-8 shadow-[0_0_80px_rgba(56,189,248,0.2)] overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(251,191,36,0.14),transparent_60%),radial-gradient(ellipse_at_50%_100%,rgba(56,189,248,0.16),transparent_60%)]" />

        <div className="relative z-10 flex flex-col items-center">
          <div className="flex items-center gap-2 text-amber-300 font-hud text-xs uppercase tracking-[0.25em] mb-1">
            <Sparkles className="w-4 h-4" />
            TOPPS CHROME HOBBY BREAK
            <Sparkles className="w-4 h-4" />
          </div>
          <h2 className="font-display text-2xl sm:text-4xl text-center bg-gradient-to-r from-cyan-200 via-white to-amber-300 bg-clip-text text-transparent">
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
            <div className="mt-3 px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-300 text-slate-950 font-display text-xs sm:text-sm tracking-wide shadow-[0_0_25px_rgba(251,191,36,0.8)] animate-bounce text-center">
              🔥 {bigPullBanner} 🔥
            </div>
          )}

          {!ripped ? (
            <div className="my-7 flex flex-col items-center">
              <button
                type="button"
                onClick={handleRipPack}
                className="animate-pack-shake group relative w-56 sm:w-64 h-80 sm:h-96 rounded-2xl p-[4px] bg-gradient-to-br from-white via-amber-300 to-cyan-400 shadow-[0_20px_60px_rgba(56,189,248,0.35)] cursor-pointer transition-transform hover:scale-105"
              >
                <div className="h-full w-full rounded-[13px] bg-gradient-to-b from-slate-900 via-[#0d1730] to-slate-950 overflow-hidden flex flex-col justify-between relative border border-white/30">
                  <div
                    className={`h-7 w-full bg-gradient-to-r ${pack.foilGradient} flex items-center justify-center border-b-2 border-dashed border-slate-950/70`}
                  >
                    <span className="text-[10px] font-hud font-extrabold tracking-[0.3em] text-slate-950 uppercase">
                      ✂ TEAR HERE TO RIP ✂
                    </span>
                  </div>

                  <div className="relative flex-1 flex flex-col items-center justify-center p-4 text-center">
                    <div className="absolute inset-0 foil-refractor opacity-45" />
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="inline-block px-2.5 py-0.5 rounded bg-white/10 border border-white/25 text-[10px] font-hud font-bold tracking-[0.2em] text-cyan-200 mb-2">
                        2025-26 TOPPS CHROME
                      </div>
                      {pack.boxImageUrl && failedBoxUrl !== pack.boxImageUrl ? (
                        <img
                          src={pack.boxImageUrl}
                          alt={pack.name}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => setFailedBoxUrl(pack.boxImageUrl ?? null)}
                          className="h-44 sm:h-52 w-auto object-contain rounded-lg drop-shadow-[0_10px_25px_rgba(251,191,36,0.45)] my-1"
                        />
                      ) : (
                        <div className="my-4 text-5xl">🏀</div>
                      )}
                      <div className="font-hud text-sm font-bold text-amber-300 tracking-wider uppercase mt-2">
                        {pack.name}
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">{pack.subtitle}</div>
                    </div>
                  </div>

                  <div
                    className={`h-6 w-full bg-gradient-to-r ${pack.foilGradient} flex items-center justify-center`}
                  >
                    <span className="text-[9px] font-hud font-bold tracking-[0.25em] text-slate-950">
                      CHASE 1/1 SUPERFRACTORS
                    </span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleRipPack}
                className="mt-6 px-8 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:brightness-110 text-slate-950 font-display text-lg tracking-wide shadow-[0_0_30px_rgba(251,191,36,0.5)] cursor-pointer transition-transform active:scale-95"
              >
                RIP PACK OPEN!
              </button>
            </div>
          ) : (
            <div className="w-full mt-10">
              <div className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-5 gap-y-10">
                {cards.map((card) => {
                  const isRevealed = revealedUids.includes(card.uid);
                  const isPicked = pickedUids.includes(card.uid);
                  const isNewToBinder = Boolean(isRevealed && newCardIds?.has(card.templateId));
                  return (
                    <div key={card.uid} className="animate-card-pop">
                      <ChromeCard
                        card={card}
                        faceDown={!isRevealed}
                        selected={isPicked}
                        badgeText={
                          isPicked ? 'DRAFTED ✓' : isNewToBinder ? '★ NEW TO BINDER!' : undefined
                        }
                        onClick={() => togglePick(card)}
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
                    className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-hud font-bold uppercase tracking-wider cursor-pointer transition-all"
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
                        ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 text-slate-950 shadow-[0_0_25px_rgba(52,211,153,0.5)] cursor-pointer'
                        : 'bg-slate-800 text-slate-400 cursor-not-allowed'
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
