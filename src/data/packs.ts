import { PackConfig, PackType } from '../types/game';

export const PACK_CONFIGS: Record<PackType, PackConfig> = {
  blaster: {
    id: 'blaster',
    name: 'Blaster Pack',
    subtitle: '3 CARDS • PICK 1',
    price: 6,
    cardCount: 3,
    pickCount: 1,
    guaranteeText: 'Guaranteed Refractor+ hit! Great chance at Prism & Green /99.',
    foilGradient: 'from-slate-300 via-cyan-300 to-blue-500',
    accentColor: '#38bdf8',
    boxImageUrl:
      'https://xcdn.checklistinsider.com/public/2025/11/2025-26-Topps-Basketball-exclusive-Black-Friday-Blaster-format-at-Target-sealed-box.jpg',
  },
  hobby: {
    id: 'hobby',
    name: 'Hobby Pack',
    subtitle: '4 CARDS • PICK 1',
    price: 10,
    cardCount: 4,
    pickCount: 1,
    guaranteeText: 'Guaranteed numbered Green /99+ hit! Strong odds at Purple Wave /75 & Gold /50.',
    foilGradient: 'from-fuchsia-400 via-purple-500 to-amber-400',
    accentColor: '#e879f9',
    boxImageUrl:
      'https://xcdn.checklistinsider.com/public/2025/11/2025-26-Topps-Chrome-Basketball-Sealed-Hobby-box.jpeg',
  },
  jumbo: {
    id: 'jumbo',
    name: 'Jumbo Chrome Box',
    subtitle: '5 CARDS • PICK 2',
    price: 16,
    cardCount: 5,
    pickCount: 2,
    guaranteeText: 'Guaranteed Purple Wave /75 or Gold /50+ chase! Best odds for Red /5 & 1/1 Superfractor!',
    foilGradient: 'from-yellow-200 via-amber-400 to-orange-500',
    accentColor: '#fbbf24',
    boxImageUrl:
      'https://xcdn.checklistinsider.com/public/2025/12/2025-26-Topps-Chrome-Basketball-1st-Day-Issue-FDI-Jumbo-Hobby-Box-Sealed.jpg',
  },
};
