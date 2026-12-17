import { PLAYER_BY_ID } from './players';
import { detectPlayCombo } from '../engine/scoring';
import {
  CardInstance,
  ComboLevels,
  Playstyle,
  Position,
  RefractorTier,
} from '../types/game';

export type ShowcaseBadgeMode = 'position' | 'playstyle' | 'refractor' | 'rookie';

export interface ComboShowcaseExampleCard {
  playerId: string;
  refractor?: RefractorTier;
}

export interface ComboShowcaseMeta {
  badgeMode: ShowcaseBadgeMode;
  targetPositions?: Position[];
  targetPlaystyle?: Playstyle;
  exampleCards: ComboShowcaseExampleCard[];
}

export const COMBO_SHOWCASE_META: Record<string, ComboShowcaseMeta> = {
  chrome_dynasty: {
    badgeMode: 'refractor',
    exampleCards: [
      { playerId: 'steph', refractor: 'gold' },
      { playerId: 'ant', refractor: 'prism' },
      { playerId: 'lebron', refractor: 'blue_wave' },
      { playerId: 'giannis', refractor: 'green' },
      { playerId: 'wemby', refractor: 'superfractor' },
    ],
  },
  starting_five: {
    badgeMode: 'position',
    targetPositions: ['PG', 'SG', 'SF', 'PF', 'C'],
    exampleCards: [
      { playerId: 'luka' },
      { playerId: 'ant' },
      { playerId: 'tatum' },
      { playerId: 'giannis' },
      { playerId: 'wemby' },
    ],
  },
  rainbow_refractors: {
    badgeMode: 'refractor',
    exampleCards: [
      { playerId: 'steph', refractor: 'refractor' },
      { playerId: 'lebron', refractor: 'prism' },
      { playerId: 'wemby', refractor: 'gold' },
    ],
  },
  rookie_showcase: {
    badgeMode: 'rookie',
    exampleCards: [
      { playerId: 'harper' },
      { playerId: 'knueppel' },
      { playerId: 'flagg' },
    ],
  },
  splash_squad: {
    badgeMode: 'playstyle',
    targetPlaystyle: 'Sharpshooter',
    exampleCards: [
      { playerId: 'steph' },
      { playerId: 'booker' },
      { playerId: 'kd' },
    ],
  },
  lob_city: {
    badgeMode: 'playstyle',
    targetPlaystyle: 'Slasher',
    exampleCards: [
      { playerId: 'ja' },
      { playerId: 'ant' },
      { playerId: 'giannis' },
    ],
  },
  showtime: {
    badgeMode: 'playstyle',
    targetPlaystyle: 'Playmaker',
    exampleCards: [
      { playerId: 'luka' },
      { playerId: 'lebron' },
      { playerId: 'jokic' },
    ],
  },
  no_fly_zone: {
    badgeMode: 'playstyle',
    targetPlaystyle: 'Rim Protector',
    exampleCards: [
      { playerId: 'ad' },
      { playerId: 'embiid' },
      { playerId: 'shaq' },
    ],
  },
  small_ball: {
    badgeMode: 'position',
    targetPositions: ['PG', 'SG', 'SF'],
    exampleCards: [
      { playerId: 'luka' },
      { playerId: 'steph' },
      { playerId: 'ant' },
      { playerId: 'lebron' },
    ],
  },
  big_three: {
    badgeMode: 'position',
    targetPositions: ['PG', 'SG', 'SF', 'PF', 'C'],
    exampleCards: [
      { playerId: 'luka' },
      { playerId: 'ant' },
      { playerId: 'wemby' },
    ],
  },
  twin_towers: {
    badgeMode: 'position',
    targetPositions: ['PF', 'C'],
    exampleCards: [
      { playerId: 'giannis' },
      { playerId: 'wemby' },
    ],
  },
  pick_and_roll: {
    badgeMode: 'position',
    targetPositions: ['PG', 'SG', 'PF', 'C'],
    exampleCards: [
      { playerId: 'steph' },
      { playerId: 'jokic' },
    ],
  },
  backcourt_duo: {
    badgeMode: 'position',
    targetPositions: ['PG', 'SG'],
    exampleCards: [
      { playerId: 'steph' },
      { playerId: 'ant' },
    ],
  },
  team_play: {
    badgeMode: 'position',
    targetPositions: ['PG', 'SG', 'SF', 'PF', 'C'],
    exampleCards: [
      { playerId: 'lebron' },
      { playerId: 'tatum' },
    ],
  },
  iso_bucket: {
    badgeMode: 'position',
    targetPositions: ['PG', 'SG', 'SF', 'PF', 'C'],
    exampleCards: [{ playerId: 'sga' }],
  },
};

const COMPACT_PLAYSTYLE_LABEL: Record<Playstyle, string> = {
  Sharpshooter: 'SHARP',
  Slasher: 'SLASH',
  Playmaker: 'PLAY',
  'Rim Protector': 'RIM',
  Unicorn: 'UNI',
};

const COMPACT_REFRACTOR_LABEL: Record<RefractorTier, string> = {
  base: 'BASE',
  refractor: 'REFR',
  prism: 'PRISM',
  green: 'GREEN',
  blue_wave: 'WAVE',
  gold: 'GOLD',
  red: 'RED',
  superfractor: '1/1',
};

export function getShowcaseCardBadge(
  card: CardInstance,
  comboId: string
): { label: string; active: boolean } {
  const meta = COMBO_SHOWCASE_META[comboId];
  const mode = meta?.badgeMode ?? 'position';

  if (mode === 'rookie') {
    if (card.template.isRookie) return { label: 'RC', active: true };
    return { label: card.template.position, active: false };
  }
  if (mode === 'refractor') {
    if (card.refractor !== 'base') {
      return { label: COMPACT_REFRACTOR_LABEL[card.refractor], active: true };
    }
    return { label: 'BASE', active: false };
  }
  if (mode === 'playstyle') {
    const label = COMPACT_PLAYSTYLE_LABEL[card.template.playstyle];
    return {
      label,
      active: meta?.targetPlaystyle ? card.template.playstyle === meta.targetPlaystyle : true,
    };
  }
  const active = meta?.targetPositions
    ? meta.targetPositions.includes(card.template.position)
    : true;
  return { label: card.template.position, active };
}

const exampleCache = new Map<string, CardInstance[]>();

export function buildExampleLineup(comboId: string): CardInstance[] {
  const cached = exampleCache.get(comboId);
  if (cached) return cached;

  const meta = COMBO_SHOWCASE_META[comboId];
  if (!meta) return [];

  const cards: CardInstance[] = [];
  meta.exampleCards.forEach((spec, idx) => {
    const template = PLAYER_BY_ID[spec.playerId];
    if (!template) return;
    const refractor: RefractorTier = spec.refractor ?? 'base';
    cards.push({
      uid: `example_${comboId}_${idx}_${spec.playerId}`,
      templateId: template.id,
      template,
      refractor,
      bonusPermanentPts: 0,
    });
  });

  exampleCache.set(comboId, cards);
  return cards;
}

const POSITION_LANES: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

function cardPower(c: CardInstance): number {
  return c.template.basePts + c.bonusPermanentPts;
}

function buildSearchPool(hand: CardInstance[]): CardInstance[] {
  // Lossless equivalence-class cap: max lineup size is 5, so keeping top 5 cards per
  // (position, playstyle, isRookie, isRefractor) class is mathematically lossless.
  const buckets = new Map<string, { pos: Position; cards: CardInstance[] }>();
  for (const card of hand) {
    const key = `${card.template.position}|${card.template.playstyle}|${card.template.isRookie ? 1 : 0}|${card.refractor !== 'base' ? 1 : 0}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = { pos: card.template.position, cards: [] };
      buckets.set(key, entry);
    }
    entry.cards.push(card);
  }

  const capped: CardInstance[] = [];
  for (const entry of buckets.values()) {
    entry.cards.sort((a, b) => cardPower(b) - cardPower(a));
    if (entry.cards.length > 5) entry.cards.length = 5;
    capped.push(...entry.cards);
  }

  if (capped.length <= 15) return capped;

  // For extreme synthetic >15-card hands, round-robin across the 5 position lanes
  // so every represented position is guaranteed inclusion in the first 5 picks.
  const lanes = new Map<Position, CardInstance[][]>();
  for (const pos of POSITION_LANES) lanes.set(pos, []);
  for (const entry of buckets.values()) {
    lanes.get(entry.pos)?.push(entry.cards);
  }

  const selected: CardInstance[] = [];
  const laneOffsets = new Map<Position, { bucketIdx: number; cardDepth: number }>();
  for (const pos of POSITION_LANES) laneOffsets.set(pos, { bucketIdx: 0, cardDepth: 0 });

  let progress = true;
  while (selected.length < 15 && progress) {
    progress = false;
    for (const pos of POSITION_LANES) {
      if (selected.length >= 15) break;
      const posBuckets = lanes.get(pos)!;
      if (posBuckets.length === 0) continue;
      const state = laneOffsets.get(pos)!;
      let picked: CardInstance | null = null;
      let attempts = 0;
      while (attempts < posBuckets.length * 5 && !picked) {
        attempts += 1;
        const bucket = posBuckets[state.bucketIdx];
        if (state.cardDepth < bucket.length) {
          picked = bucket[state.cardDepth];
        }
        state.bucketIdx += 1;
        if (state.bucketIdx >= posBuckets.length) {
          state.bucketIdx = 0;
          state.cardDepth += 1;
          if (state.cardDepth >= 5) break;
        }
      }
      if (picked) {
        selected.push(picked);
        progress = true;
      }
    }
  }

  return selected;
}

/**
 * Finds every combo currently triggerable from `hand` via the exact live `detectPlayCombo`
 * engine, returning the cleanest representative witness subset (minimal card count, then
 * highest combined PTS) for each qualifying combo.
 */
export function findPlayableCombosInHand(
  hand: CardInstance[],
  comboLevels: ComboLevels = {}
): Map<string, CardInstance[]> {
  const bestByCombo = new Map<string, { cards: CardInstance[]; power: number }>();
  if (hand.length === 0) return new Map();

  const pool = buildSearchPool(hand);
  const n = pool.length;
  const maxK = Math.min(5, n);
  const subset: CardInstance[] = [];

  const evaluateSubset = () => {
    const combo = detectPlayCombo(subset, comboLevels);
    if (combo.id === 'none') return;
    let power = 0;
    for (let i = 0; i < subset.length; i += 1) power += cardPower(subset[i]);
    const existing = bestByCombo.get(combo.id);
    if (
      !existing ||
      subset.length < existing.cards.length ||
      (subset.length === existing.cards.length && power > existing.power)
    ) {
      bestByCombo.set(combo.id, { cards: [...subset], power });
    }
  };

  const dfs = (start: number, targetSize: number) => {
    if (subset.length === targetSize) {
      evaluateSubset();
      return;
    }
    const needed = targetSize - subset.length;
    for (let i = start; i <= n - needed; i += 1) {
      subset.push(pool[i]);
      dfs(i + 1, targetSize);
      subset.pop();
    }
  };

  for (let k = 1; k <= maxK; k += 1) {
    dfs(0, k);
  }

  const result = new Map<string, CardInstance[]>();
  for (const [id, entry] of bestByCombo.entries()) {
    result.set(id, entry.cards);
  }
  return result;
}
