import React from 'react';
import { SlabTemplate } from '../types/game';

interface PsaSlabProps {
  slab: SlabTemplate;
  pulsing?: boolean;
  onSell?: () => void;
  buyPrice?: number;
  canAfford?: boolean;
  onBuy?: () => void;
  compact?: boolean;
}

export const PsaSlab: React.FC<PsaSlabProps> = ({
  slab,
  pulsing = false,
  onSell,
  buyPrice,
  canAfford = true,
  onBuy,
  compact = false,
}) => {
  const isBlackLabel = slab.grade === 'BGS 10';

  return (
    <div
      className={`group relative rounded-lg p-[2px] transition-all duration-200 ${
        pulsing
          ? 'scale-110 ring-2 ring-amber-300 shadow-[0_0_25px_rgba(251,191,36,0.9)] z-30'
          : 'hover:-translate-y-1 shadow-[0_6px_16px_rgba(0,0,0,0.6)]'
      } ${
        isBlackLabel
          ? 'bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700'
          : 'bg-gradient-to-b from-slate-200 via-slate-400 to-slate-500'
      } ${compact ? 'w-[126px]' : 'w-[154px]'}`}
    >
      {/* Clear Acrylic Inner Slab */}
      <div className="rounded-[6px] bg-slate-900/95 overflow-hidden border border-white/25 flex flex-col h-full">
        {/* Authentic PSA Red-Border / BGS Gold-Black Top Label */}
        <div
          className={`px-1.5 py-1 flex items-center justify-between border-b ${
            isBlackLabel
              ? 'bg-slate-950 border-amber-400 text-amber-300'
              : 'bg-white border-red-600 border-b-2 text-slate-900'
          }`}
        >
          <span
            className={`font-display text-[9px] px-1 rounded-xs ${
              isBlackLabel
                ? 'bg-amber-400 text-slate-950'
                : 'bg-red-600 text-white'
            }`}
          >
            {isBlackLabel ? 'BGS' : 'PSA'}
          </span>
          <span className="font-mono text-[8px] opacity-75">#{slab.certNumber.slice(-5)}</span>
          <span
            className={`font-display text-[10px] leading-none ${
              isBlackLabel ? 'text-amber-300' : 'text-red-600'
            }`}
          >
            10
          </span>
        </div>

        {/* Slab Encased Card Center */}
        <div
          className="relative px-2 py-2 flex flex-col items-center text-center flex-1"
          style={{
            background: `radial-gradient(circle at 50% 25%, ${slab.accentColor}30, rgba(15,23,42,0.95) 75%)`,
          }}
        >
          <div className="text-xl leading-none mb-1 drop-shadow">{slab.icon}</div>
          <div className="font-display text-[11px] leading-tight text-white">
            {slab.name}
          </div>
          <div className="text-[8px] font-hud tracking-wider text-slate-400 uppercase mt-0.5">
            {slab.subtitle}
          </div>
          <p className="mt-1.5 text-[9.5px] leading-tight text-slate-200">
            {slab.description}
          </p>
        </div>

        {/* Optional Shop Buy or Trophy Case Sell Action */}
        {onBuy && buyPrice !== undefined && (
          <button
            type="button"
            disabled={!canAfford}
            onClick={onBuy}
            className={`w-full py-1.5 text-[11px] font-hud font-bold uppercase tracking-wider transition-colors ${
              canAfford
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            BUY ${buyPrice}
          </button>
        )}

        {onSell && (
          <button
            type="button"
            onClick={onSell}
            className="w-full py-1 text-[9px] font-hud font-bold uppercase tracking-wider bg-slate-800/90 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer border-t border-white/10"
          >
            SELL (+${Math.max(3, Math.floor(slab.price / 2))})
          </button>
        )}
      </div>
    </div>
  );
};
