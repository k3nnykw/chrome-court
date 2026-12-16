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
      className={`group relative rounded-xl p-[3px] transition-all duration-200 ${
        pulsing
          ? `${compact ? 'scale-105' : 'scale-110'} ring-2 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.92),0_10px_20px_rgba(0,0,0,0.8)] z-30`
          : 'hover:-translate-y-1 shadow-[0_12px_22px_rgba(0,0,0,0.78),0_2px_6px_rgba(255,244,214,0.12)]'
      } ${
        isBlackLabel
          ? 'bg-gradient-to-b from-amber-200 via-amber-500 to-amber-900'
          : 'bg-gradient-to-b from-white/70 via-slate-300/60 to-slate-500/75'
      } ${compact ? 'w-[126px]' : 'w-[154px]'}`}
    >
      {/* Thick Crystal-Clear Sonic-Welded Acrylic Case Shell */}
      <div className="relative rounded-[9px] bg-gradient-to-b from-slate-900/95 via-[#0c111d] to-[#070a12] overflow-hidden border border-white/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),inset_0_-2px_6px_rgba(0,0,0,0.8)] flex flex-col h-full">
        {/* Specular Diagonal Acrylic Glass Reflection Sweep */}
        <div
          className="pointer-events-none absolute inset-0 z-20 opacity-45"
          style={{
            background:
              'linear-gradient(125deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.08) 24%, transparent 46%, transparent 72%, rgba(255,255,255,0.12) 100%)',
          }}
          aria-hidden="true"
        />

        {/* Authentic PSA Red-Border / BGS Gold-Black Top Label Flip */}
        <div
          className={`relative z-10 px-1.5 py-1 flex items-center justify-between border-b ${
            isBlackLabel
              ? 'bg-gradient-to-b from-slate-900 to-black border-amber-400 text-amber-300'
              : 'bg-gradient-to-b from-white to-slate-100 border-red-600 border-b-2 text-slate-900'
          }`}
        >
          <span
            className={`font-display text-[9px] px-1 rounded-xs shadow-xs ${
              isBlackLabel
                ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950'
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

        {/* Recessed Inner Encased Card Chamber */}
        <div
          className="relative z-10 m-1 rounded-md border border-white/15 px-1.5 py-2 flex flex-col items-center text-center flex-1 shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)]"
          style={{
            background: `radial-gradient(circle at 50% 22%, ${slab.accentColor}38, rgba(10,14,24,0.96) 76%)`,
          }}
        >
          <div className="text-xl leading-none mb-1 drop-shadow-[0_3px_6px_rgba(0,0,0,0.7)]">
            {slab.icon}
          </div>
          <div className="font-display text-[10.5px] leading-tight text-white">
            {slab.name}
          </div>
          <div className="text-[8px] font-hud tracking-wider text-amber-200/75 uppercase mt-0.5">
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
            className={`relative z-30 w-full py-1.5 text-[11px] font-hud font-bold uppercase tracking-wider transition-all ${
              canAfford
                ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-110 text-slate-950 cursor-pointer'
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
            className="relative z-30 w-full py-1 text-[9px] font-hud font-bold uppercase tracking-wider bg-slate-900/95 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer border-t border-white/15"
          >
            SELL (+${Math.max(3, Math.floor(slab.price / 2))})
          </button>
        )}
      </div>
    </div>
  );
};
