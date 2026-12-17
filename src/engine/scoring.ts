import { PACK_CONFIGS } from '../data/packs';
import { MODERN_PLAYERS, PLAYER_BY_ID, STARTER_ROSTER_IDS } from '../data/players';
import { REFRACTORS, rollSerialNumber } from '../data/refractors';
import { resolveBlueprintTarget } from '../data/slabs';
import {
  CardInstance,
  CollectionBinder,
  ComboLevels,
  CustomRookieConfig,
  PackType,
  PlayCombo,
  PlayerTemplate,
  Position,
  PossessionResult,
  RefractorTier,
  RivalModifier,
  ScoreStep,
  SlabTemplate,
} from '../types/game';

let uidCounter = 1;
export function nextUid(prefix = 'card'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export function createCardInstance(
  template: PlayerTemplate,
  refractor: RefractorTier = 'base'
): CardInstance {
  return {
    uid: nextUid('c'),
    templateId: template.id,
    template,
    refractor,
    serialNumber: rollSerialNumber(refractor),
    bonusPermanentPts: 0,
  };
}

export function buildCustomRookieTemplate(config: CustomRookieConfig, idx = 0): PlayerTemplate {
  const silhouetteMap = {
    Sharpshooter: 'shooter',
    Slasher: 'dunker',
    'Rim Protector': 'blocker',
    Playmaker: 'playmaker',
    Unicorn: 'unicorn',
  } as const;

  const fallbackId = `custom_rc_${idx}_${config.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  return {
    id: config.id || fallbackId,
    name: config.name.trim() || 'Future Legend',
    nickname: config.nickname.trim() || 'The Phenom',
    teamName: 'Topps Chrome Rookie',
    teamShort: 'MY',
    photoUrl: config.photoDataUrl,
    primaryColor: config.primaryColor,
    secondaryColor: config.secondaryColor,
    jerseyNumber: config.jerseyNumber.trim() || '1',
    position: config.position,
    playstyle: config.playstyle,
    silhouette: silhouetteMap[config.playstyle],
    isRookie: true,
    isCustom: true,
    basePts: 40,
    baseMult: 0.55,
    abilityName: 'Hometown Hero',
    abilityDesc: '+25 PTS, +1.0x Mult & +$2 Hobby Cash every time you hit the court!',
    rarityWeight: 'superstar',
  };
}

export const DRILL_PTS_PER_LEVEL = 30;
export const DRILL_MULT_PER_LEVEL = 0.85;

export const ALL_PLAY_COMBOS: PlayCombo[] = [
  {
    id: 'chrome_dynasty',
    name: 'CHROME DYNASTY!',
    tagline: '5 Refractor+ cards with 3+ positions',
    basePts: 150,
    baseMult: 5.0,
    tier: 13,
  },
  {
    id: 'starting_five',
    name: 'STARTING FIVE!',
    tagline: 'All 5 positions: PG + SG + SF + PF + C',
    basePts: 115,
    baseMult: 4.0,
    tier: 12,
  },
  {
    id: 'rainbow_refractors',
    name: 'RAINBOW REFRACTORS!',
    tagline: '3+ non-Base Refractor cards played together',
    basePts: 85,
    baseMult: 3.25,
    tier: 11,
  },
  {
    id: 'rookie_showcase',
    name: 'ROOKIE SHOWCASE!',
    tagline: '3+ Rookie Cards (RC) on the court',
    basePts: 82,
    baseMult: 3.1,
    tier: 10,
  },
  {
    id: 'splash_squad',
    name: 'SPLASH SQUAD!',
    tagline: '3+ Sharpshooters raining threes',
    basePts: 76,
    baseMult: 2.9,
    tier: 9,
  },
  {
    id: 'lob_city',
    name: 'LOB CITY!',
    tagline: '3+ Slashers attacking the rim',
    basePts: 76,
    baseMult: 2.9,
    tier: 8,
  },
  {
    id: 'showtime',
    name: 'SHOWTIME!',
    tagline: '3+ Playmakers running fastbreak magic',
    basePts: 76,
    baseMult: 2.9,
    tier: 8,
  },
  {
    id: 'no_fly_zone',
    name: 'NO-FLY ZONE!',
    tagline: '3+ Rim Protectors locking down the paint',
    basePts: 72,
    baseMult: 2.75,
    tier: 7,
  },
  {
    id: 'small_ball',
    name: 'PACE & SPACE!',
    tagline: '4+ Guards & Wings (PG / SG / SF)',
    basePts: 66,
    baseMult: 2.5,
    tier: 6,
  },
  {
    id: 'big_three',
    name: 'BIG THREE!',
    tagline: '3+ cards with 3+ unique positions',
    basePts: 58,
    baseMult: 2.25,
    tier: 5,
  },
  {
    id: 'twin_towers',
    name: 'TWIN TOWERS!',
    tagline: '2+ Bigs (PF / C) dominating inside',
    basePts: 52,
    baseMult: 1.95,
    tier: 4,
  },
  {
    id: 'pick_and_roll',
    name: 'PICK & ROLL!',
    tagline: 'Guard (PG/SG) + Big (PF/C) two-man game',
    basePts: 46,
    baseMult: 1.8,
    tier: 3,
  },
  {
    id: 'backcourt_duo',
    name: 'BACKCOURT DUO!',
    tagline: '2 Guards (PG / SG) running the perimeter',
    basePts: 44,
    baseMult: 1.75,
    tier: 2,
  },
  {
    id: 'team_play',
    name: 'TEAM MOTION',
    tagline: '2+ card team play (+4 PTS & +0.05x per extra card)',
    basePts: 26,
    baseMult: 1.3,
    tier: 1,
  },
  {
    id: 'iso_bucket',
    name: 'ISO BUCKET',
    tagline: '1-on-1 isolation score',
    basePts: 20,
    baseMult: 1.2,
    tier: 0,
  },
];

export const COMBO_BY_ID: Record<string, PlayCombo> = Object.fromEntries(
  ALL_PLAY_COMBOS.map((c) => [c.id, c])
);

export function getScaledCombo(combo: PlayCombo, comboLevels: ComboLevels = {}): PlayCombo {
  const level = Math.max(1, comboLevels[combo.id] ?? 1);
  if (level === 1) return { ...combo, level: 1 };
  const extraLevels = level - 1;
  return {
    ...combo,
    level,
    basePts: combo.basePts + extraLevels * DRILL_PTS_PER_LEVEL,
    baseMult: Number((combo.baseMult + extraLevels * DRILL_MULT_PER_LEVEL).toFixed(2)),
  };
}

interface LineupSummary {
  positions: Set<Position>;
  playstyles: Set<string>;
  refractorCount: number;
  distinctRefractors: number;
  rookiesCount: number;
  sharpshootersCount: number;
  slashersCount: number;
  blockersCount: number;
  playmakersCount: number;
  guardsCount: number;
  forwardsCount: number;
  frontcourtCount: number;
  bigsCount: number;
  perimeterCount: number;
  hasCenter: boolean;
  hasPG: boolean;
}

function summarizeLineup(cards: CardInstance[]): LineupSummary {
  const positions = new Set<Position>();
  const playstyles = new Set<string>();
  const nonBaseRefractors = new Set<RefractorTier>();
  let refractorCount = 0;
  let rookiesCount = 0;
  let sharpshootersCount = 0;
  let slashersCount = 0;
  let blockersCount = 0;
  let playmakersCount = 0;
  let guardsCount = 0;
  let forwardsCount = 0;
  let frontcourtCount = 0;
  let bigsCount = 0;
  let perimeterCount = 0;
  let hasCenter = false;
  let hasPG = false;

  for (const c of cards) {
    const t = c.template;
    positions.add(t.position);
    playstyles.add(t.playstyle);
    if (c.refractor !== 'base') {
      refractorCount += 1;
      nonBaseRefractors.add(c.refractor);
    }
    if (t.isRookie) rookiesCount += 1;
    if (t.playstyle === 'Sharpshooter') sharpshootersCount += 1;
    if (t.playstyle === 'Slasher') slashersCount += 1;
    if (t.playstyle === 'Rim Protector') blockersCount += 1;
    if (t.playstyle === 'Playmaker') playmakersCount += 1;
    if (t.position === 'PG' || t.position === 'SG') guardsCount += 1;
    if (t.position === 'SF' || t.position === 'PF') forwardsCount += 1;
    if (t.position === 'SF' || t.position === 'PF' || t.position === 'C') frontcourtCount += 1;
    if (t.position === 'PF' || t.position === 'C') bigsCount += 1;
    if (t.position === 'PG' || t.position === 'SG' || t.position === 'SF') perimeterCount += 1;
    if (t.position === 'C') hasCenter = true;
    if (t.position === 'PG') hasPG = true;
  }

  return {
    positions,
    playstyles,
    refractorCount,
    distinctRefractors: nonBaseRefractors.size,
    rookiesCount,
    sharpshootersCount,
    slashersCount,
    blockersCount,
    playmakersCount,
    guardsCount,
    forwardsCount,
    frontcourtCount,
    bigsCount,
    perimeterCount,
    hasCenter,
    hasPG,
  };
}

/**
 * Selects the HIGHEST-VALUE qualifying basketball play combo (using Playbook Drill levels),
 * so leveled-up archetype combos like Splash Squad Lv.3 or Pick & Roll Lv.4 are never
 * shadowed by generic Rainbow Refractors Lv.1!
 */
export function detectPlayCombo(
  cards: CardInstance[],
  comboLevels: ComboLevels = {}
): PlayCombo {
  if (cards.length === 0) {
    return {
      id: 'none',
      name: 'NO PLAY',
      tagline: 'Select 1 to 5 cards',
      basePts: 0,
      baseMult: 0,
      tier: -1,
      level: 1,
    };
  }

  const s = summarizeLineup(cards);
  const candidates: PlayCombo[] = [];

  if (cards.length === 5 && s.refractorCount === 5 && s.positions.size >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.chrome_dynasty, comboLevels));
  }
  if (s.positions.size === 5) {
    candidates.push(getScaledCombo(COMBO_BY_ID.starting_five, comboLevels));
  }
  if (s.refractorCount >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.rainbow_refractors, comboLevels));
  }
  if (s.rookiesCount >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.rookie_showcase, comboLevels));
  }
  if (s.sharpshootersCount >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.splash_squad, comboLevels));
  }
  if (s.slashersCount >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.lob_city, comboLevels));
  }
  if (s.playmakersCount >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.showtime, comboLevels));
  }
  if (s.blockersCount >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.no_fly_zone, comboLevels));
  }
  if (cards.length >= 4 && s.perimeterCount >= 4) {
    candidates.push(getScaledCombo(COMBO_BY_ID.small_ball, comboLevels));
  }
  if (cards.length >= 3 && s.positions.size >= 3) {
    candidates.push(getScaledCombo(COMBO_BY_ID.big_three, comboLevels));
  }
  if (s.bigsCount >= 2) {
    candidates.push(getScaledCombo(COMBO_BY_ID.twin_towers, comboLevels));
  }
  if (s.guardsCount >= 1 && s.bigsCount >= 1 && cards.length === 2) {
    candidates.push(getScaledCombo(COMBO_BY_ID.pick_and_roll, comboLevels));
  }
  if (s.guardsCount >= 2 && cards.length === 2) {
    candidates.push(getScaledCombo(COMBO_BY_ID.backcourt_duo, comboLevels));
  }

  if (candidates.length === 0) {
    if (cards.length >= 2) {
      const extra = cards.length - 2;
      const base = getScaledCombo(COMBO_BY_ID.team_play, comboLevels);
      candidates.push({
        ...base,
        basePts: base.basePts + extra * 4,
        baseMult: Number((base.baseMult + extra * 0.05).toFixed(2)),
      });
    } else {
      candidates.push(getScaledCombo(COMBO_BY_ID.iso_bucket, comboLevels));
    }
  }

  // Pick the highest-scoring combo (tie-break by combo tier so thematic plays win ties cleanly)
  candidates.sort((a, b) => {
    const scoreDiff = b.basePts * b.baseMult - a.basePts * a.baseMult;
    if (Math.abs(scoreDiff) > 0.01) return scoreDiff;
    return b.tier - a.tier;
  });

  return candidates[0];
}

export interface PossessionContext {
  possessionIndex: number; // 0-based (0 = first possession)
  possessionsRemainingAfterThis: number; // 0 = final possession!
  subsUsedThisQuarter: number;
  activeBossModifier: RivalModifier | null;
  comboLevels?: ComboLevels;
  lastComboId?: string | null; // Used for 🔥 ON FIRE! varied-combo streak & OKC Press!
  currentCash?: number; // Used by Collector Vault slab
  packsRippedRun?: number; // Used by Wax Ripper slab
  quarterPlayedComboIds?: string[]; // Used by Heat Check slab
  upgradesBoughtRun?: number; // Used by Gym Rat slab
  unplayedHandCards?: CardInstance[]; // Used by Bench Mob slab
}

interface AbilityDelta {
  pts?: number;
  mult?: number;
  multFactor?: number;
  cash?: number;
  detail?: string;
}

function resolvePlayerAbility(
  card: CardInstance,
  playedCards: CardInstance[],
  s: LineupSummary,
  remainingHandCount: number,
  ctx: PossessionContext
): AbilityDelta {
  const t = card.template;
  if (t.isCustom) {
    return {
      pts: 25,
      mult: 1.0,
      cash: 2,
      detail: 'Hometown Hero shines on the big stage!',
    };
  }

  const key = t.abilityKey ?? t.id;
  switch (key) {
    case 'wemby': {
      const mult = s.guardsCount > 0 ? 1.0 : 0;
      const pts = s.blockersCount * 15;
      return pts || mult ? { pts, mult, detail: 'Alien Reach stretches the floor!' } : {};
    }
    case 'steph':
      return {
        pts: s.sharpshootersCount * 18,
        mult: Number((s.sharpshootersCount * 0.6).toFixed(2)),
        multFactor: s.sharpshootersCount >= 3 ? 1.3 : undefined,
        detail:
          s.sharpshootersCount >= 3
            ? `LOGO THREE SPLASH! ×1.3 MULT with ${s.sharpshootersCount} Sharpshooters!`
            : `Logo Three × ${s.sharpshootersCount} Sharpshooter(s)!`,
      };
    case 'sga':
      return {
        mult: playedCards.length >= 3 ? 1.0 : 0,
        cash: 3,
        detail: 'Smooth Iso bucket + Hobby Cash!',
      };
    case 'ant':
      return playedCards.length >= 2
        ? { pts: 35, mult: 0.9, detail: 'Posterize dunk brings the crowd up!' }
        : {};
    case 'jokic':
      return playedCards.length > 1
        ? {
            pts: (playedCards.length - 1) * 18,
            mult: Number(((playedCards.length - 1) * 0.45).toFixed(2)),
            detail: `Triple-Double feeds ${playedCards.length - 1} teammates!`,
          }
        : {};
    case 'luka':
      return remainingHandCount > 0
        ? {
            mult: Number((remainingHandCount * 0.9).toFixed(2)),
            multFactor: remainingHandCount >= 4 ? 1.3 : undefined,
            detail:
              remainingHandCount >= 4
                ? `LUKA MAGIC! ×1.3 MULT with ${remainingHandCount} cards in hand!`
                : `Step-Back Magic × ${remainingHandCount} cards in hand!`,
          }
        : {};
    case 'giannis':
      return s.bigsCount >= 2
        ? {
            pts: 30,
            multFactor: 1.35,
            detail: 'Eurostep Slam ×1.35 MULT with Frontcourt Muscle!',
          }
        : {};
    case 'lebron':
      return playedCards.length > 1
        ? {
            pts: (playedCards.length - 1) * 15,
            mult: Number(((playedCards.length - 1) * 0.35).toFixed(2)),
            detail: `King's Vision elevates ${playedCards.length - 1} teammates!`,
          }
        : {};
    case 'tatum':
      return {
        mult: ctx.possessionsRemainingAfterThis === 0 ? 2.0 : 0.75,
        detail:
          ctx.possessionsRemainingAfterThis === 0
            ? 'FINAL POSSESSION BANNER CLUTCH!'
            : 'Banner Clutch steady boost!',
      };
    case 'kd':
      return { pts: 25, mult: 0.75, detail: 'Unblockable Pull-Up — pure buckets!' };
    case 'embiid':
      return { pts: 30, detail: 'Paint Eraser locks in the interior!' };
    case 'brunson':
      return ctx.subsUsedThisQuarter > 0
        ? { pts: 30, mult: 0.9, detail: 'Garden Grit activated after substituting!' }
        : {};
    case 'haliburton':
      return {
        mult: Number((s.positions.size * 0.4).toFixed(2)),
        detail: `No-Look Dime × ${s.positions.size} unique positions!`,
      };
    case 'maxey':
      return ctx.possessionIndex === 0
        ? { pts: 45, mult: 1.0, detail: 'Turbo Fastbreak on Opening Possession!' }
        : {};
    case 'cade':
      return {
        pts: playedCards.length * 12,
        mult: Number((playedCards.length * 0.3).toFixed(2)),
        detail: `Floor General × ${playedCards.length} players!`,
      };
    case 'lamelo':
      return playedCards.length >= 4
        ? { mult: 0.8, cash: 2, detail: 'Highlight Reel pass + $2 Cash!' }
        : {};
    case 'kat':
      return s.guardsCount > 0
        ? { pts: 25, mult: 0.65, detail: 'Stretch Five opens lanes for Guards!' }
        : {};
    case 'flagg':
      return { mult: 0.9, detail: 'Franchise Phenom takes over!' };
    case 'harper':
      return s.guardsCount >= 2 || s.rookiesCount >= 2
        ? { pts: 25, mult: 0.75, detail: 'Lefty Attack breaks down the defense!' }
        : {};
    case 'edgecombe':
      return s.slashersCount >= 2 || s.rookiesCount >= 2
        ? { pts: 30, mult: 0.8, detail: 'Skywalker RC takes flight!' }
        : {};
    case 'bailey':
      return playedCards.length === 3 || playedCards.length === 5
        ? { pts: 25, mult: 0.8, detail: 'Tough Shot Maker nails the jumper!' }
        : {};
    case 'knueppel':
      return s.sharpshootersCount >= 2
        ? { pts: 25, mult: 0.75, detail: 'Pure Stroke lights it up from deep!' }
        : {};
    case 'castle':
      return { pts: 20, cash: 3, detail: 'Perimeter Clamp earns +$3 Cash!' };
    case 'sarr':
      return s.sharpshootersCount > 0 || s.hasPG
        ? { pts: 30, mult: 0.75, detail: 'Stretch Swat connects with the perimeter!' }
        : {};
    case 'risacher':
      return playedCards.length >= 4
        ? { pts: 30, mult: 0.75, detail: 'Wing Sniper drains the corner 3!' }
        : {};
    case 'bmiller':
      return {
        pts: s.forwardsCount * 20,
        mult: Number((s.forwardsCount * 0.35).toFixed(2)),
        detail: `Deep Wing × ${s.forwardsCount} Forward(s)!`,
      };
    case 'scoot':
      return s.bigsCount > 0
        ? { pts: 30, mult: 0.75, detail: 'Downhill Burst lob to the Big!' }
        : {};
    case 'ablack':
      return {
        pts: s.playstyles.size * 15,
        mult: Number((s.playstyles.size * 0.4).toFixed(2)),
        detail: `Two-Way Guard × ${s.playstyles.size} styles!`,
      };
    case 'whitmore':
      return playedCards.length <= 2
        ? { pts: 30, multFactor: 1.55, detail: 'Rim Crusher ×1.55 MULT in small lineup!' }
        : {};
    case 'queen':
      return s.bigsCount >= 2 || playedCards.length === 5
        ? { pts: 30, mult: 0.85, detail: 'Paint Footwork dominates the post!' }
        : {};
    case 'coward': {
      const otherRefractors = playedCards.filter(
        (o) => o.uid !== card.uid && o.refractor !== 'base'
      ).length;
      return otherRefractors > 0
        ? {
            pts: otherRefractors * 20,
            mult: Number((otherRefractors * 0.55).toFixed(2)),
            detail: `Chrome Lockdown × ${otherRefractors} teammate Refractor(s)!`,
          }
        : {};
    }
    // Iconic 2025-26 NBA Superstars
    case 'booker':
      return {
        pts: s.guardsCount * 22,
        mult: Number((s.guardsCount * 0.5).toFixed(2)),
        detail: `Midrange Maestro × ${s.guardsCount} Guard(s)!`,
      };
    case 'spida':
      return playedCards.length >= 3
        ? { pts: 35, mult: 0.9, detail: 'Spida Sense ignites the offense!' }
        : {};
    case 'jbrown':
      return s.forwardsCount > 0
        ? { pts: 30, mult: 0.85, detail: 'Finals MVP Drive attacks the lane!' }
        : {};
    case 'ja':
      return {
        pts: s.slashersCount * 25,
        mult: Number((s.slashersCount * 0.65).toFixed(2)),
        detail: `Sky High Jam × ${s.slashersCount} Slasher(s)!`,
      };
    case 'ad':
      return {
        pts: s.blockersCount * 25,
        mult: Number((s.blockersCount * 0.65).toFixed(2)),
        detail: `Swat Party × ${s.blockersCount} Rim Protector(s)!`,
      };
    case 'chet':
      return s.sharpshootersCount > 0 || s.blockersCount > 0
        ? { pts: 30, mult: 0.85, detail: 'Thin Tower stretches and protects the rim!' }
        : {};
    case 'paolo':
      return s.guardsCount > 0
        ? { pts: 25, mult: 0.8, detail: 'Point Forward runs the two-man action!' }
        : {};
    case 'dame':
      return ctx.possessionsRemainingAfterThis === 0
        ? { multFactor: 1.4, detail: 'DAME TIME!! ×1.4 MULT on Final Possession!' }
        : { mult: 0.85, detail: 'Dame Time deep range boost!' };
    case 'trae': {
      const c = s.sharpshootersCount + s.playmakersCount;
      return {
        pts: c * 20,
        mult: Number((c * 0.55).toFixed(2)),
        detail: `Logo Floater × ${c} Shooter/Playmaker(s)!`,
      };
    }
    case 'harden':
      return remainingHandCount >= 3
        ? { mult: 0.75, cash: 2, detail: 'Step-Back Beard + $2 Hobby Cash!' }
        : {};
    case 'butler':
      return ctx.possessionsRemainingAfterThis <= 1
        ? { pts: 35, mult: 1.1, detail: 'Playoff Jimmy takes over late!' }
        : {};
    case 'bam':
      return {
        pts: s.positions.size * 20,
        mult: Number((s.positions.size * 0.45).toFixed(2)),
        detail: `Switch Everything × ${s.positions.size} positions!`,
      };
    // 10 Official 2025-26 Topps Chrome Hall of Fame Legends (#241-#250)
    case 'wade':
      return playedCards.length >= 3 && s.bigsCount > 0
        ? { pts: 35, multFactor: 1.3, detail: 'Flash Attack ×1.3 MULT with a Big!' }
        : {};
    case 'shaq':
      return s.bigsCount >= 2
        ? { pts: 45, multFactor: 1.35, detail: 'SHAQ ATTACK! ×1.35 MULT in Twin Towers!' }
        : {};
    case 'bird':
      return s.sharpshootersCount >= 2 || ctx.possessionsRemainingAfterThis === 0
        ? { pts: 30, multFactor: 1.35, detail: 'Larry Legend Dagger ×1.35 MULT!' }
        : {};
    case 'magic':
      return {
        pts: playedCards.length * 22,
        mult: Number((playedCards.length * 0.6).toFixed(2)),
        multFactor: playedCards.length === 5 ? 1.3 : undefined,
        detail:
          playedCards.length === 5
            ? 'SHOWTIME LEGEND! ×1.3 MULT in 5-card play!'
            : `Showtime Legend × ${playedCards.length} players!`,
      };
    case 'tmac':
      return ctx.possessionsRemainingAfterThis <= 1
        ? { pts: 40, multFactor: 1.35, detail: '13 in 33 Seconds ×1.35 MULT clutch!' }
        : {};
    case 'dirk':
      return s.guardsCount > 0
        ? { pts: 35, multFactor: 1.3, detail: 'One-Legged Fade ×1.3 MULT with a Guard!' }
        : {};
    case 'kg':
      return s.refractorCount > 0
        ? {
            pts: s.refractorCount * 25,
            mult: Number((s.refractorCount * 0.7).toFixed(2)),
            detail: `Anything Is Possible × ${s.refractorCount} Refractor(s)!`,
          }
        : {};
    case 'melo':
      return playedCards.length <= 3
        ? { pts: 40, mult: 1.1, detail: 'Jab Step Bucket pure scoring!' }
        : {};
    case 'rbarry':
      return { pts: 30, mult: 0.9, cash: 3, detail: 'Granny Free Throw automatic buckets + $3!' };
    case 'stockton':
      return s.bigsCount > 0
        ? { pts: 35, multFactor: 1.35, detail: 'Pick & Roll Master ×1.35 MULT with a Big!' }
        : {};
    // 18 Archetype Abilities covering all remaining 2025-26 Topps Chrome players (#1-#300)
    case 'corner_sniper':
      return s.sharpshootersCount >= 2
        ? { pts: 24, mult: 0.65, detail: 'Corner 3 Specialist drills it from the corner!' }
        : {};
    case 'catch_and_shoot': {
      const hasTeammateCreator = playedCards.some(
        (o) =>
          o.uid !== card.uid &&
          (o.template.playstyle === 'Playmaker' || o.template.position === 'PG')
      );
      return hasTeammateCreator
        ? { pts: 26, mult: 0.65, detail: 'Catch & Fire off the guard dish!' }
        : {};
    }
    case 'deep_range':
      return playedCards.length >= 4
        ? { pts: 28, mult: 0.7, detail: 'Deep Range stretches the 4+ card attack!' }
        : {};
    case 'heat_check':
      return ctx.possessionIndex >= 1
        ? { pts: 26, mult: 0.7, detail: 'Heat Check heats up after tip-off!' }
        : {};
    case 'rim_runner': {
      const hasPartner = playedCards.some(
        (o) =>
          o.uid !== card.uid &&
          (o.template.position === 'PG' ||
            o.template.position === 'SG' ||
            o.template.position === 'PF' ||
            o.template.position === 'C')
      );
      return hasPartner
        ? { pts: 26, mult: 0.65, detail: 'Rim Runner finishes at the cup!' }
        : {};
    }
    case 'slash_and_cash':
      return { pts: 18, mult: 0.45, cash: 2, detail: 'And-One Hustle + $2 Hobby Cash!' };
    case 'acrobat_finish':
      return playedCards.length >= 2 && playedCards.length <= 3
        ? { pts: 30, mult: 0.75, detail: 'Acrobat Finish in a tight 2–3 card set!' }
        : {};
    case 'fastbreak_jam':
      return ctx.possessionIndex <= 1
        ? { pts: 34, mult: 0.85, detail: 'Fastbreak Slam early-quarter burst!' }
        : {};
    case 'floor_spark':
      return {
        pts: playedCards.length * 12,
        mult: Number((playedCards.length * 0.28).toFixed(2)),
        detail: `Floor Connector × ${playedCards.length} players!`,
      };
    case 'fastbreak_dime':
      return s.slashersCount > 0 || s.sharpshootersCount > 0
        ? { pts: 26, mult: 0.65, detail: 'Outlet Dime finds the open scorer!' }
        : {};
    case 'pick_pocket': {
      const hasBigPartner = playedCards.some(
        (o) => o.uid !== card.uid && (o.template.position === 'PF' || o.template.position === 'C')
      );
      return hasBigPartner
        ? { pts: 24, mult: 0.55, cash: 2, detail: 'Pick & Dish with a Big + $2 Cash!' }
        : {};
    }
    case 'court_vision':
      return {
        pts: s.positions.size * 14,
        mult: Number((s.positions.size * 0.35).toFixed(2)),
        detail: `Court Vision × ${s.positions.size} positions!`,
      };
    case 'shot_blocker': {
      const hasBigPartner = playedCards.some(
        (o) => o.uid !== card.uid && (o.template.position === 'PF' || o.template.position === 'C')
      );
      return hasBigPartner
        ? { pts: 26, mult: 0.65, detail: 'Paint Patrol locks down with Twin Towers!' }
        : {};
    }
    case 'glass_cleaner':
      return remainingHandCount >= 3
        ? { pts: 24, mult: 0.65, detail: 'Board Crasher dominates the glass!' }
        : {};
    case 'lob_threat':
      return s.guardsCount > 0
        ? { pts: 28, mult: 0.7, detail: 'Lob Finisher catches the alley-oop!' }
        : {};
    case 'anchor_d':
      return {
        pts: s.playstyles.size * 16,
        mult: Number((s.playstyles.size * 0.4).toFixed(2)),
        detail: `Defensive Anchor × ${s.playstyles.size} playstyles!`,
      };
    case 'chrome_chaser':
      return s.refractorCount > 0
        ? {
            pts: s.refractorCount * 18,
            mult: Number((s.refractorCount * 0.5).toFixed(2)),
            detail: `Chrome Spark × ${s.refractorCount} Refractor(s)!`,
          }
        : {};
    case 'rookie_spark':
      return s.rookiesCount >= 2 || playedCards.length >= 3
        ? { pts: 24, mult: 0.75, detail: 'Rookie Rise sparks the lineup!' }
        : {};
    default:
      return {};
  }
}

export interface LivePlayPreview {
  combo: PlayCombo | null;
  activeAbilityUids: Set<string>;
  activeSlabIds: Set<string>;
  willBeOnFire: boolean;
  bossWarning: string | null;
  bossCountered: boolean;
}

/**
 * Single unified live preview helper for the UI: returns the detected Play Combo,
 * which selected cards' abilities and equipped Graded Slabs will fire, ON FIRE status,
 * and live Q4 Boss warning / counter status!
 */
export function getActiveSynergyPreview(
  selectedCards: CardInstance[],
  remainingHandCount: number,
  slabs: SlabTemplate[],
  ctx: PossessionContext
): LivePlayPreview {
  const activeAbilityUids = new Set<string>();
  const activeSlabIds = new Set<string>();
  if (selectedCards.length === 0) {
    return {
      combo: null,
      activeAbilityUids,
      activeSlabIds,
      willBeOnFire: false,
      bossWarning: null,
      bossCountered: false,
    };
  }

  const res = evaluatePossession(selectedCards, remainingHandCount, slabs, ctx);
  for (const id of res.triggeredSlabIds) {
    activeSlabIds.add(id);
  }
  let bossWarning: string | null = null;
  let bossCountered = false;

  for (const step of res.steps) {
    if (step.sourceType === 'ability' && step.sourceUid) {
      activeAbilityUids.add(step.sourceUid);
    }
    if (step.sourceType === 'slab' && step.sourceUid) {
      activeSlabIds.add(step.sourceUid);
    }
    if (step.sourceType === 'rival') {
      if (step.accent === 'emerald') {
        bossCountered = true;
      } else if (step.accent === 'rose' && !bossWarning) {
        bossWarning = step.detail;
      }
    }
  }

  const willBeOnFire = Boolean(ctx.lastComboId && ctx.lastComboId !== res.combo.id);
  return {
    combo: res.combo,
    activeAbilityUids,
    activeSlabIds,
    willBeOnFire,
    bossWarning,
    bossCountered,
  };
}

export function evaluatePossession(
  playedCards: CardInstance[],
  remainingHandCount: number,
  slabs: SlabTemplate[],
  ctx: PossessionContext
): PossessionResult {
  const combo = detectPlayCombo(playedCards, ctx.comboLevels);
  if (playedCards.length === 0) {
    return {
      combo,
      steps: [],
      finalPts: 0,
      finalMult: 0,
      totalScore: 0,
      cashEarned: 0,
      extraDraw: 0,
      triggeredCardUids: [],
      triggeredSlabIds: [],
    };
  }

  const s = summarizeLineup(playedCards);
  const steps: ScoreStep[] = [];
  const triggeredCardUids = new Set<string>();
  const triggeredSlabIds = new Set<string>();

  let pts = combo.basePts;
  let mult = combo.baseMult;
  let cashEarned = 0;
  let extraDraw = 0;

  // Track effective trigger counts (Red /5 & 1/1 Superfractor count as 2 triggers for per-card slabs!)
  let sharpshooterTriggers = 0;
  let slasherTriggers = 0;
  let rookieTriggers = 0;
  let refractorTriggers = 0;
  let activeBaseCardsCount = 0;

  const hasSlab = (id: string) => slabs.some((sl) => sl.id === id);
  const blueprintTarget = hasSlab('slab_blueprint') ? resolveBlueprintTarget(slabs) : null;
  const hasEmbiid = playedCards.some((c) => c.templateId === 'embiid');
  const bossBlocked = hasSlab('slab_lockdown') || hasEmbiid;
  const activeBoss = bossBlocked ? null : ctx.activeBossModifier;

  steps.push({
    id: nextUid('step'),
    sourceType: 'combo',
    label: combo.level && combo.level > 1 ? `${combo.name} (LV.${combo.level})` : combo.name,
    detail: combo.tagline,
    deltaPts: combo.basePts,
    deltaMult: combo.baseMult,
    runningPts: pts,
    runningMult: mult,
    accent: 'gold',
  });

  if (ctx.activeBossModifier && bossBlocked) {
    steps.push({
      id: nextUid('step'),
      sourceType: 'rival',
      label: 'DEFENSE BLOCKED!',
      detail: hasEmbiid
        ? 'Joel Embiid erases the opponent Boss modifier!'
        : 'Lockdown Shield Slab nullifies Opponent Boss Modifier!',
      runningPts: pts,
      runningMult: mult,
      accent: 'emerald',
    });
  }

  // Timberwolves Paint Wall check: bypassed if 2+ Sharpshooters space the floor!
  const paintWallActive = activeBoss?.id === 'paint_pack' && s.sharpshootersCount < 2;
  if (activeBoss?.id === 'paint_pack' && s.sharpshootersCount >= 2) {
    steps.push({
      id: nextUid('step'),
      sourceType: 'rival',
      label: 'FLOOR SPACED!',
      detail: '2+ Sharpshooters break the Timberwolves Paint Wall!',
      runningPts: pts,
      runningMult: mult,
      accent: 'emerald',
    });
  }

  // Lakers 2-3 Zone check: bypassed if 1+ Sharpshooter spaces the floor!
  const lakersZoneActive = activeBoss?.id === 'zone_defense' && s.sharpshootersCount === 0;
  if (activeBoss?.id === 'zone_defense' && s.sharpshootersCount >= 1) {
    steps.push({
      id: nextUid('step'),
      sourceType: 'rival',
      label: 'ZONE BUSTED!',
      detail: 'Sharpshooter spacing beats the Lakers 2-3 Zone!',
      runningPts: pts,
      runningMult: mult,
      accent: 'emerald',
    });
  }

  // Queue card-level ×Mult factors (1/1 Superfractor & superstar ×Mult) to run AFTER all cards add +PTS/+Mult,
  // so sort order (POS vs CHROME) never nerfs Steph, Luka, or 1/1 Superfractors!
  const pendingCardFactors: Array<{
    sourceType: 'refractor' | 'ability';
    sourceUid: string;
    label: string;
    detail: string;
    factor: number;
    accent: 'gold' | 'amber';
  }> = [];

  // Evaluate each card in lineup (additive PTS/Mult/Cash first)
  let zonePenalizedCount = 0;
  for (let cardIdx = 0; cardIdx < playedCards.length; cardIdx += 1) {
    const card = playedCards[cardIdx];
    triggeredCardUids.add(card.uid);
    const refInfo = REFRACTORS[card.refractor];
    const t = card.template;
    const rawCardPts = t.basePts + card.bonusPermanentPts;

    // Celtics Finals Lock: Base Chrome cards locked out (0 PTS / 0 Mult), KD immune!
    if (activeBoss?.id === 'chrome_championship' && card.refractor === 'base') {
      if (t.id === 'kd') {
        steps.push({
          id: nextUid('step'),
          sourceType: 'ability',
          sourceUid: card.uid,
          label: 'Unblockable Pull-Up',
          detail: 'Kevin Durant ignores Celtics Finals Lock!',
          runningPts: pts,
          runningMult: mult,
          accent: 'emerald',
        });
      } else {
        steps.push({
          id: nextUid('step'),
          sourceType: 'rival',
          sourceUid: card.uid,
          label: activeBoss.name,
          detail: `${t.name} (Base Chrome) locked down for 0 PTS!`,
          deltaPts: 0,
          runningPts: pts,
          runningMult: mult,
          accent: 'rose',
        });
        continue;
      }
    }

    const recordCardTriggerCounters = () => {
      if (t.playstyle === 'Sharpshooter') sharpshooterTriggers += 1;
      if (t.playstyle === 'Slasher') slasherTriggers += 1;
      if (t.isRookie) rookieTriggers += 1;
      if (card.refractor !== 'base') refractorTriggers += 1;
    };

    recordCardTriggerCounters();
    if (card.refractor === 'base') activeBaseCardsCount += 1;

    // Card base score (Lakers 2-3 Zone cuts Slasher & Rim Protector PTS by 40% if no Sharpshooter!)
    let effectiveCardPts = rawCardPts;
    let zonePenalty = 0;
    if (
      lakersZoneActive &&
      (t.playstyle === 'Slasher' || t.playstyle === 'Rim Protector') &&
      t.id !== 'kd'
    ) {
      zonePenalty = Math.round(rawCardPts * 0.4);
      effectiveCardPts = Math.max(5, rawCardPts - zonePenalty);
      zonePenalizedCount += 1;
    }

    pts += effectiveCardPts;
    mult = Number((mult + t.baseMult).toFixed(2));
    steps.push({
      id: nextUid('step'),
      sourceType: 'card',
      sourceUid: card.uid,
      label: `${t.name} #${t.jerseyNumber}`,
      detail:
        zonePenalty > 0
          ? `${t.position} • Lakers 2-3 Zone (-${zonePenalty} PTS)`
          : `${t.position} • ${t.playstyle}`,
      deltaPts: effectiveCardPts,
      deltaMult: t.baseMult,
      runningPts: pts,
      runningMult: mult,
      accent: zonePenalty > 0 ? 'rose' : 'cyan',
    });

    // Refractor Finish Bonus (additive stats inline; 1/1 ×1.5 queued to card-finisher pass!)
    if (card.refractor !== 'base') {
      pts += refInfo.bonusPts;
      mult = Number((mult + refInfo.bonusMult).toFixed(2));
      const refCash = refInfo.bonusCash ?? 0;
      cashEarned += refCash;
      if (refInfo.extraDraw) extraDraw += refInfo.extraDraw;

      steps.push({
        id: nextUid('step'),
        sourceType: 'refractor',
        sourceUid: card.uid,
        label: `${refInfo.name}${card.serialNumber ? ` (${card.serialNumber}/${refInfo.serialMax})` : ''}`,
        detail: refInfo.multFactor
          ? `1-OF-1 GRAIL! +${refInfo.bonusPts} PTS, +${refInfo.bonusMult}x & +$${refCash}!`
          : refInfo.extraDraw
            ? 'Foil Surge + Draw 1!'
            : refCash > 0
              ? `Foil Surge + $${refCash} Cash!`
              : 'Topps Chrome Foil Multiplier!',
        deltaPts: refInfo.bonusPts,
        deltaMult: refInfo.bonusMult,
        deltaCash: refCash || undefined,
        runningPts: pts,
        runningMult: mult,
        accent: card.refractor === 'superfractor' || card.refractor === 'gold' ? 'gold' : 'purple',
      });

      if (refInfo.multFactor) {
        pendingCardFactors.push({
          sourceType: 'refractor',
          sourceUid: card.uid,
          label: `1/1 SUPERFRACTOR FINISHER!`,
          detail: `${t.name} ignites ×${refInfo.multFactor} MULT!`,
          factor: refInfo.multFactor,
          accent: 'gold',
        });
      }
    }

    // Player Special Ability (Timberwolves Paint Wall locks Slasher & PF/C abilities unless spaced!)
    const abilityLocked =
      paintWallActive &&
      (t.playstyle === 'Slasher' || t.position === 'PF' || t.position === 'C') &&
      t.id !== 'kd';

    const applyAbilityOnce = (isRetrigger: boolean) => {
      if (abilityLocked) {
        if (!isRetrigger) {
          steps.push({
            id: nextUid('step'),
            sourceType: 'rival',
            sourceUid: card.uid,
            label: activeBoss!.name,
            detail: `${t.name}'s ability locked in the paint!`,
            runningPts: pts,
            runningMult: mult,
            accent: 'rose',
          });
        }
        return;
      }

      const ab = resolvePlayerAbility(card, playedCards, s, remainingHandCount, ctx);
      const hasAdditive = (ab.pts ?? 0) > 0 || (ab.mult ?? 0) > 0 || (ab.cash ?? 0) > 0;
      if (hasAdditive) {
        pts += ab.pts ?? 0;
        if (ab.mult) mult = Number((mult + ab.mult).toFixed(2));
        cashEarned += ab.cash ?? 0;
        steps.push({
          id: nextUid('step'),
          sourceType: 'ability',
          sourceUid: card.uid,
          label: isRetrigger ? `RETRIGGER ★ ${t.abilityName}` : t.abilityName,
          detail: ab.detail ?? t.abilityDesc,
          deltaPts: ab.pts || undefined,
          deltaMult: ab.mult || undefined,
          deltaCash: ab.cash || undefined,
          runningPts: pts,
          runningMult: mult,
          accent: isRetrigger ? 'gold' : 'amber',
        });
      }

      if (ab.multFactor) {
        pendingCardFactors.push({
          sourceType: 'ability',
          sourceUid: card.uid,
          label: isRetrigger ? `RETRIGGER ★ ${t.abilityName}` : `★ ${t.abilityName}`,
          detail: ab.detail ?? `${t.name} triggers ×${ab.multFactor} MULT!`,
          factor: ab.multFactor,
          accent: isRetrigger ? 'gold' : 'amber',
        });
      }
    };

    applyAbilityOnce(false);

    // Bounded Per-Card Retriggers (Red /5, 1/1 Superfractor, First Option, Fourth-Quarter Closer & Blueprint!)
    const retriggerSources: Array<{
      sourceType: 'refractor' | 'slab';
      sourceUid: string;
      label: string;
      detail: string;
      accent: 'gold' | 'emerald';
    }> = [];

    if (refInfo.retrigger) {
      retriggerSources.push({
        sourceType: 'refractor',
        sourceUid: card.uid,
        label: `RETRIGGER! (${refInfo.shortName})`,
        detail: `${t.name} fires stats & ability a SECOND TIME!`,
        accent: 'gold',
      });
    }
    if (cardIdx === 0 && hasSlab('slab_first_option')) {
      retriggerSources.push({
        sourceType: 'slab',
        sourceUid: 'slab_first_option',
        label: 'PSA 10 First Option',
        detail: `Lead scorer ${t.name} retriggers stats & ability!`,
        accent: 'emerald',
      });
      if (blueprintTarget?.id === 'slab_first_option') {
        retriggerSources.push({
          sourceType: 'slab',
          sourceUid: 'slab_blueprint',
          label: 'BGS 10 Playbook Blueprint',
          detail: `Blueprint copies First Option: ${t.name} retriggers again!`,
          accent: 'emerald',
        });
      }
    }
    if (ctx.possessionsRemainingAfterThis === 0 && hasSlab('slab_clutch_dusk')) {
      retriggerSources.push({
        sourceType: 'slab',
        sourceUid: 'slab_clutch_dusk',
        label: 'BGS 10 Fourth-Quarter Closer',
        detail: `Clutch retrigger: ${t.name} fires again on the final shot!`,
        accent: 'emerald',
      });
      if (blueprintTarget?.id === 'slab_clutch_dusk') {
        retriggerSources.push({
          sourceType: 'slab',
          sourceUid: 'slab_blueprint',
          label: 'BGS 10 Playbook Blueprint',
          detail: `Blueprint copies Closer: ${t.name} fires again!`,
          accent: 'emerald',
        });
      }
    }

    for (const rt of retriggerSources) {
      if (rt.sourceType === 'slab') {
        triggeredSlabIds.add(rt.sourceUid);
      }
      recordCardTriggerCounters();
      pts += effectiveCardPts;
      mult = Number((mult + t.baseMult).toFixed(2));
      steps.push({
        id: nextUid('step'),
        sourceType: rt.sourceType,
        sourceUid: rt.sourceUid,
        label: rt.label,
        detail: rt.detail,
        deltaPts: effectiveCardPts,
        deltaMult: t.baseMult,
        runningPts: pts,
        runningMult: mult,
        accent: rt.accent,
      });
      applyAbilityOnce(true);
    }
  }

  // Emit explicit rival step when Lakers 2-3 Zone penalized inside cards (consistent across all 4 Q4 bosses!)
  if (lakersZoneActive && zonePenalizedCount > 0 && activeBoss) {
    steps.push({
      id: nextUid('step'),
      sourceType: 'rival',
      label: activeBoss.name,
      detail: `Lakers 2-3 Zone cuts inside PTS by 40% on ${zonePenalizedCount} card(s) — play a Sharpshooter to space the floor!`,
      runningPts: pts,
      runningMult: mult,
      accent: 'rose',
    });
  }

  // Apply all card-level ×Mult finishers in canonical order so card sort order never affects rounding!
  pendingCardFactors.sort(
    (a, b) =>
      a.factor - b.factor ||
      a.sourceType.localeCompare(b.sourceType) ||
      a.label.localeCompare(b.label)
  );
  for (const cf of pendingCardFactors) {
    mult = Number((mult * cf.factor).toFixed(2));
    steps.push({
      id: nextUid('step'),
      sourceType: cf.sourceType,
      sourceUid: cf.sourceUid,
      label: cf.label,
      detail: cf.detail,
      multFactor: cf.factor,
      runningPts: pts,
      runningMult: mult,
      accent: cf.accent,
    });
  }

  // 🔥 NBA Jam-style ON FIRE! Streak Bonus (varying your Play Combo across possessions!)
  const isRepeatedCombo = Boolean(ctx.lastComboId && ctx.lastComboId === combo.id);
  const isVariedCombo = Boolean(ctx.lastComboId && ctx.lastComboId !== combo.id);
  if (isVariedCombo) {
    mult = Number((mult * 1.25).toFixed(2));
    steps.push({
      id: nextUid('step'),
      sourceType: 'combo',
      label: '🔥 ON FIRE! PLAY VARIETY',
      detail: 'Mixed up your playcall for ×1.25 MULT!',
      multFactor: 1.25,
      runningPts: pts,
      runningMult: mult,
      accent: 'amber',
    });
  }

  // Lineup-level Boss Modifiers (OKC Full-Court Press & Celtics Opening Jitters)
  if (activeBoss?.id === 'perimeter_lock' && isRepeatedCombo) {
    mult = Math.max(1, Number((mult * 0.65).toFixed(2)));
    steps.push({
      id: nextUid('step'),
      sourceType: 'rival',
      label: activeBoss.name,
      detail: 'Repeated the same Play Combo — OKC read it for ×0.65 MULT!',
      multFactor: 0.65,
      runningPts: pts,
      runningMult: mult,
      accent: 'rose',
    });
  }

  if (activeBoss?.id === 'chrome_championship' && ctx.possessionIndex === 0) {
    mult = Math.max(1, Number((mult * 0.75).toFixed(2)));
    steps.push({
      id: nextUid('step'),
      sourceType: 'rival',
      label: 'Finals Opening Pressure',
      detail: 'Celtics crowd intensity applies ×0.75 MULT on Possession 1!',
      multFactor: 0.75,
      runningPts: pts,
      runningMult: mult,
      accent: 'rose',
    });
  }

  // Evaluate Graded Slabs in two clean passes (ALL additive +PTS/+Mult/+Cash first, then ALL ×Mult factors),
  // making final score 100% independent of shop buy order!
  interface SlabEval {
    slab: SlabTemplate;
    sPts: number;
    sMult: number;
    sFactor: number;
    sCash: number;
    detail: string;
  }

  const activeSlabEvals: SlabEval[] = [];

  const evaluateSingleSlab = (
    effectId: string,
    ownerSlab: SlabTemplate,
    copiedName?: string
  ) => {
    let sPts = 0;
    let sMult = 0;
    let sFactor = 0;
    let sCash = 0;
    let detail = '';

    switch (effectId) {
      case 'slab_splash':
        if (sharpshooterTriggers > 0) {
          sMult = sharpshooterTriggers * 1.0;
          if (s.sharpshootersCount >= 3) sFactor = 1.35;
          detail =
            sFactor > 0
              ? `${sharpshooterTriggers} Sharpshooter trigger(s) + ×1.35 Splash Zone!`
              : `${sharpshooterTriggers} Sharpshooter trigger(s) lit up Splash Zone!`;
        }
        break;
      case 'slab_poster':
        if (slasherTriggers > 0) {
          sPts = slasherTriggers * 30;
          if (s.slashersCount >= 3) sFactor = 1.45;
          detail =
            sFactor > 0
              ? `${slasherTriggers} Slasher trigger(s) + ×1.45 Rim Rattler!`
              : `${slasherTriggers} Slasher trigger(s) triggered Rim Rattler!`;
        }
        break;
      case 'slab_rookie_auto':
        if (rookieTriggers > 0) {
          sMult = Number((rookieTriggers * 1.5).toFixed(2));
          sCash = rookieTriggers * 2;
          detail = `${rookieTriggers} RC trigger(s) hit Rookie Patch Auto!`;
        }
        break;
      case 'slab_chrome_shine':
        if (refractorTriggers > 0) {
          sMult = refractorTriggers * 1.0;
          detail = `${refractorTriggers} Refractor trigger(s) lit up the Vault!`;
        }
        break;
      case 'slab_whiteboard': {
        const qualifiesWhiteboard =
          s.positions.size === 5 ||
          (playedCards.length === 5 && s.refractorCount === 5 && s.positions.size >= 3);
        if (qualifiesWhiteboard) {
          sMult = 3.0;
          sFactor = 1.4;
          detail = `Master playcall boosts ${combo.name} (+3x & ×1.4)!`;
        }
        break;
      }
      case 'slab_buzzer':
        if (ctx.possessionsRemainingAfterThis === 0) {
          sFactor = 1.75;
          detail = 'FINAL POSSESSION ×1.75 MULTIPLIER!';
        }
        break;
      case 'slab_fastbreak':
        if (ctx.possessionIndex === 0) {
          sPts = 60;
          sFactor = 1.5;
          detail = 'Opening Tip Breakaway Blitz (+60 & ×1.5)!';
        }
        break;
      case 'slab_twin_towers':
        if (s.bigsCount >= 2) {
          sPts = 65;
          sFactor = 1.35;
          detail = 'Frontcourt Twin Towers Dominance (+65 & ×1.35)!';
        }
        break;
      case 'slab_dpoy':
        if (s.blockersCount >= 2) {
          sFactor = s.blockersCount >= 3 ? 1.85 : 1.45;
          detail = `${s.blockersCount} Rim Protectors unleash DPOY ×${sFactor} MULT!`;
        }
        break;
      case 'slab_showtime':
        if (s.playmakersCount >= 2) {
          sFactor = s.playmakersCount >= 3 ? 1.85 : 1.5;
          detail = `${s.playmakersCount} Playmakers run Showtime ×${sFactor} MULT!`;
        }
        break;
      case 'slab_iso_hero':
        if (playedCards.length <= 2) {
          sPts = 60;
          sFactor = 2.25;
          detail = 'Two-Man Game explodes for +60 PTS & ×2.25 MULT!';
        }
        break;
      case 'slab_vault': {
        const tens = Math.floor((ctx.currentCash ?? 0) / 10);
        if (tens > 0) {
          sFactor = Math.min(2.0, Number((1 + tens * 0.1).toFixed(2)));
          detail = `$${ctx.currentCash} banked triggers Collector Vault ×${sFactor}!`;
        }
        break;
      }
      case 'slab_wax_ripper': {
        const ripped = ctx.packsRippedRun ?? 0;
        if (ripped > 0) {
          sFactor = Number((1 + ripped * 0.15).toFixed(2));
          detail = `${ripped} pack(s) ripped this run → Wax Ripper ×${sFactor}!`;
        }
        break;
      }
      case 'slab_rainbow':
        if (s.distinctRefractors >= 3) {
          sFactor = 1.75;
          detail = `${s.distinctRefractors} Refractor finishes trigger Rainbow Hunter ×1.75!`;
        }
        break;
      case 'slab_allstar_patch':
        sPts = s.positions.size * 20;
        sMult = Number((s.positions.size * 0.4).toFixed(2));
        detail = `${s.positions.size} unique Positions boosted!`;
        break;
      case 'slab_lockdown':
        sPts = 35;
        sFactor = 1.15;
        detail = 'Lockdown Shield (+35 PTS & ×1.15 MULT)!';
        break;
      case 'slab_midas_chrome':
        if (activeBaseCardsCount > 0) {
          sPts = activeBaseCardsCount * 20;
          detail = `Midas Chrome gilds ${activeBaseCardsCount} Base card(s) (+${sPts} PTS → Refractor)!`;
        }
        break;
      case 'slab_heat_check':
        if (ctx.quarterPlayedComboIds?.includes(combo.id)) {
          sFactor = 2.25;
          detail = `Repeat ${combo.name} ignites Heat Check ×2.25 MULT!`;
        }
        break;
      case 'slab_gym_rat': {
        const upgrades = ctx.upgradesBoughtRun ?? 0;
        if (upgrades > 0) {
          sFactor = Math.min(4.0, Number((1 + upgrades * 0.15).toFixed(2)));
          detail = `${upgrades} upgrade(s) trained this run → Gym Rat ×${sFactor}!`;
        }
        break;
      }
      case 'slab_bench_mob': {
        const bench = ctx.unplayedHandCards ?? [];
        if (bench.length > 0) {
          let bestBenchPts = 0;
          let bestBenchName = '';
          for (const bc of bench) {
            const p =
              bc.template.basePts + bc.bonusPermanentPts + REFRACTORS[bc.refractor].bonusPts;
            if (p > bestBenchPts) {
              bestBenchPts = p;
              bestBenchName = bc.template.name;
            }
          }
          if (bestBenchPts > 0) {
            sPts = bestBenchPts * 2;
            detail = `${bestBenchName} sparks from the bench (+${sPts} PTS)!`;
          }
        }
        break;
      }
      case 'slab_triple_double':
        if (s.playstyles.size >= 3) {
          sFactor = s.playstyles.size >= 4 ? 2.0 : 1.5;
          detail = `${s.playstyles.size} Playstyles unleash Triple-Double ×${sFactor}!`;
        }
        break;
    }

    if (sPts > 0 || sMult > 0 || sFactor > 0 || sCash > 0) {
      triggeredSlabIds.add(ownerSlab.id);
      activeSlabEvals.push({
        slab: ownerSlab,
        sPts,
        sMult,
        sFactor,
        sCash,
        detail: copiedName ? `Blueprint copies ${copiedName}: ${detail}` : detail,
      });
    }
  };

  for (const slab of slabs) {
    if (slab.id === 'slab_blueprint') {
      if (
        blueprintTarget &&
        blueprintTarget.id !== 'slab_first_option' &&
        blueprintTarget.id !== 'slab_clutch_dusk'
      ) {
        evaluateSingleSlab(blueprintTarget.id, slab, blueprintTarget.name);
      }
      continue;
    }
    evaluateSingleSlab(slab.id, slab);
  }

  activeSlabEvals.sort((a, b) => a.slab.id.localeCompare(b.slab.id));

  // Pass 1: Apply all additive slab +PTS, +Mult, +Cash first
  for (const ev of activeSlabEvals) {
    if (ev.sPts > 0 || ev.sMult > 0 || ev.sCash > 0) {
      pts += ev.sPts;
      if (ev.sMult > 0) mult = Number((mult + ev.sMult).toFixed(2));
      cashEarned += ev.sCash;
      steps.push({
        id: nextUid('step'),
        sourceType: 'slab',
        sourceUid: ev.slab.id,
        label: `${ev.slab.grade} ${ev.slab.name}`,
        detail: ev.detail,
        deltaPts: ev.sPts || undefined,
        deltaMult: ev.sMult || undefined,
        deltaCash: ev.sCash || undefined,
        runningPts: pts,
        runningMult: mult,
        accent: 'emerald',
      });
    }
  }

  // Pass 2: Apply all multiplicative slab ×Mult factors (Buzzer Beater last for dramatic finish!)
  const factorEvals = activeSlabEvals
    .filter((ev) => ev.sFactor > 0)
    .sort((a, b) => {
      const aBuzzer = a.slab.id === 'slab_buzzer' ? 1 : 0;
      const bBuzzer = b.slab.id === 'slab_buzzer' ? 1 : 0;
      if (aBuzzer !== bBuzzer) return aBuzzer - bBuzzer;
      return a.slab.id.localeCompare(b.slab.id);
    });

  for (const ev of factorEvals) {
    mult = Number((mult * ev.sFactor).toFixed(2));
    steps.push({
      id: nextUid('step'),
      sourceType: 'slab',
      sourceUid: ev.slab.id,
      label: `${ev.slab.grade} ${ev.slab.name}`,
      detail: ev.detail,
      multFactor: ev.sFactor,
      runningPts: pts,
      runningMult: mult,
      accent: 'emerald',
    });
  }

  const totalScore = Math.round(pts * mult);

  return {
    combo,
    steps,
    finalPts: pts,
    finalMult: mult,
    totalScore,
    cashEarned,
    extraDraw,
    triggeredCardUids: Array.from(triggeredCardUids),
    triggeredSlabIds: Array.from(triggeredSlabIds),
  };
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const STARTER_REFRACTOR_IDS = new Set(['knueppel', 'sarr']);

export function applyVaultToCard(
  card: CardInstance,
  binder?: CollectionBinder
): CardInstance {
  if (!binder || card.template.isCustom) return card;
  const entry = binder[card.templateId];
  if (!entry) return card;
  const currentIdx = REFRACTORS[card.refractor].tierIndex;
  const vaultIdx = REFRACTORS[entry.bestRefractor].tierIndex;
  const bestTier: RefractorTier =
    vaultIdx > currentIdx ? entry.bestRefractor : card.refractor;
  const vaultBonusPts = Math.max(0, Math.floor(entry.bestBonusPts ?? 0));
  const vaultPrestige = Math.max(0, Math.floor(entry.bestPrestigeLevel ?? 0));
  const runBonusPts = Math.max(0, Math.floor(card.runBonusPts ?? 0));
  const nextBonusPts = Math.max(card.bonusPermanentPts, vaultBonusPts + runBonusPts);
  const nextPrestige = Math.max(card.prestigeLevel ?? 0, vaultPrestige);

  if (
    bestTier === card.refractor &&
    nextBonusPts === card.bonusPermanentPts &&
    nextPrestige === (card.prestigeLevel ?? 0)
  ) {
    return card;
  }

  return {
    ...card,
    refractor: bestTier,
    serialNumber: bestTier === card.refractor ? card.serialNumber : rollSerialNumber(bestTier),
    bonusPermanentPts: nextBonusPts,
    prestigeLevel: nextPrestige,
  };
}

export function applyRookieVaultToCard(
  card: CardInstance,
  savedRookies?: CustomRookieConfig[]
): CardInstance {
  if (!card.template.isCustom || !savedRookies?.length) return card;
  const rc = savedRookies.find((r) => r.id && r.id === card.templateId);
  if (!rc) return card;
  const vaultTier: RefractorTier = rc.bestRefractor ?? 'prism';
  const bestTier: RefractorTier =
    REFRACTORS[vaultTier].tierIndex > REFRACTORS[card.refractor].tierIndex
      ? vaultTier
      : card.refractor;
  const vaultBonusPts = Math.max(0, Math.floor(rc.bestBonusPts ?? 0));
  const vaultPrestige = Math.max(0, Math.floor(rc.bestPrestigeLevel ?? 0));
  const runBonusPts = Math.max(0, Math.floor(card.runBonusPts ?? 0));
  const nextBonusPts = Math.max(card.bonusPermanentPts, vaultBonusPts + runBonusPts);
  const nextPrestige = Math.max(card.prestigeLevel ?? 0, vaultPrestige);

  return {
    ...card,
    refractor: bestTier,
    serialNumber: bestTier === card.refractor ? card.serialNumber : rollSerialNumber(bestTier),
    bonusPermanentPts: nextBonusPts,
    prestigeLevel: nextPrestige,
  };
}

export function generateStarterDeck(
  customRookies: CustomRookieConfig[] = [],
  binder?: CollectionBinder,
  franchiseStarId?: string | null
): CardInstance[] {
  // Balanced 14-card 2025-26 Topps Chrome starter roster (single source of truth: STARTER_ROSTER_IDS)
  const rosterIds = [...STARTER_ROSTER_IDS];

  if (
    franchiseStarId &&
    Object.prototype.hasOwnProperty.call(PLAYER_BY_ID, franchiseStarId) &&
    binder &&
    binder[franchiseStarId] &&
    !rosterIds.includes(franchiseStarId)
  ) {
    const starTpl = PLAYER_BY_ID[franchiseStarId];
    const samePosIndices = rosterIds
      .map((id, index) => ({ id, index, tpl: PLAYER_BY_ID[id] }))
      .filter((item) => item.tpl && item.tpl.position === starTpl.position);
    const candidates =
      samePosIndices.length > 0
        ? samePosIndices
        : rosterIds
            .map((id, index) => ({ id, index, tpl: PLAYER_BY_ID[id] }))
            .filter((item) => Boolean(item.tpl));

    candidates.sort((a, b) => {
      const aDefaultTier: RefractorTier = STARTER_REFRACTOR_IDS.has(a.id) ? 'refractor' : 'base';
      const bDefaultTier: RefractorTier = STARTER_REFRACTOR_IDS.has(b.id) ? 'refractor' : 'base';
      const aVault = binder[a.id];
      const bVault = binder[b.id];
      const aTier = Math.max(
        REFRACTORS[aDefaultTier].tierIndex,
        aVault ? REFRACTORS[aVault.bestRefractor].tierIndex : 0
      );
      const bTier = Math.max(
        REFRACTORS[bDefaultTier].tierIndex,
        bVault ? REFRACTORS[bVault.bestRefractor].tierIndex : 0
      );
      if (aTier !== bTier) return aTier - bTier;
      const aPrestige = aVault?.bestPrestigeLevel ?? 0;
      const bPrestige = bVault?.bestPrestigeLevel ?? 0;
      if (aPrestige !== bPrestige) return aPrestige - bPrestige;
      const aBonus = aVault?.bestBonusPts ?? 0;
      const bBonus = bVault?.bestBonusPts ?? 0;
      if (aBonus !== bBonus) return aBonus - bBonus;
      return a.tpl.basePts - b.tpl.basePts;
    });

    if (candidates[0]) {
      rosterIds[candidates[0].index] = franchiseStarId;
    }
  }

  const cards: CardInstance[] = rosterIds
    .map((id) => {
      const tpl = PLAYER_BY_ID[id];
      if (!tpl) return null;
      const tier: RefractorTier = STARTER_REFRACTOR_IDS.has(id) ? 'refractor' : 'base';
      return applyVaultToCard(createCardInstance(tpl, tier), binder);
    })
    .filter((c): c is CardInstance => c !== null);

  customRookies.forEach((rc, idx) => {
    const tpl = buildCustomRookieTemplate(rc, idx);
    const baseTier: RefractorTier =
      rc.bestRefractor && REFRACTORS[rc.bestRefractor].tierIndex > REFRACTORS.prism.tierIndex
        ? rc.bestRefractor
        : 'prism';
    const card = createCardInstance(tpl, baseTier);
    card.bonusPermanentPts = Math.max(0, Math.floor(rc.bestBonusPts ?? 0));
    card.prestigeLevel = Math.max(0, Math.floor(rc.bestPrestigeLevel ?? 0));
    cards.push(card);
  });

  return shuffleArray(cards);
}

function pickWeightedPlayer(
  packType: PackType,
  excludeIds: Set<string>,
  collectedIds?: Set<string>
): PlayerTemplate {
  const pool = MODERN_PLAYERS.filter((p) => !excludeIds.has(p.id));
  const candidates = pool.length > 0 ? pool : MODERN_PLAYERS;

  const weights = candidates.map((p) => {
    let baseWeight = 1;
    if (packType === 'jumbo') {
      baseWeight = p.rarityWeight === 'superstar' ? 5.0 : p.rarityWeight === 'star' ? 2.8 : 0.9;
    } else if (packType === 'hobby') {
      baseWeight = p.rarityWeight === 'superstar' ? 3.2 : p.rarityWeight === 'star' ? 2.4 : 1.2;
    } else {
      baseWeight = p.rarityWeight === 'superstar' ? 1.6 : p.rarityWeight === 'star' ? 2.2 : 2.5;
    }
    // Gentle binder discovery boost so ripping packs steadily fills out the 300-card set!
    if (collectedIds && !collectedIds.has(p.id)) {
      baseWeight *= 1.45;
    }
    return baseWeight;
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < candidates.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[0];
}

function rollRefractorForPack(packType: PackType, slotIndex: number): RefractorTier {
  const r = Math.random();

  if (packType === 'blaster') {
    if (slotIndex === 0) {
      if (r < 0.015) return 'superfractor';
      if (r < 0.05) return 'red';
      if (r < 0.14) return 'gold';
      if (r < 0.3) return 'blue_wave';
      if (r < 0.52) return 'green';
      if (r < 0.78) return 'prism';
      return 'refractor';
    }
    if (r < 0.04) return 'green';
    if (r < 0.16) return 'prism';
    if (r < 0.4) return 'refractor';
    return 'base';
  }

  if (packType === 'hobby') {
    if (slotIndex === 0) {
      if (r < 0.04) return 'superfractor';
      if (r < 0.12) return 'red';
      if (r < 0.34) return 'gold';
      if (r < 0.68) return 'blue_wave';
      return 'green';
    }
    if (r < 0.03) return 'gold';
    if (r < 0.15) return 'blue_wave';
    if (r < 0.38) return 'green';
    if (r < 0.68) return 'prism';
    return 'refractor';
  }

  // Jumbo Chrome Box — exciting chase without invalidating the Foil Lab
  if (slotIndex === 0) {
    if (r < 0.09) return 'superfractor';
    if (r < 0.28) return 'red';
    if (r < 0.68) return 'gold';
    return 'blue_wave';
  }
  if (slotIndex === 1) {
    if (r < 0.04) return 'superfractor';
    if (r < 0.14) return 'red';
    if (r < 0.44) return 'gold';
    if (r < 0.78) return 'blue_wave';
    return 'green';
  }
  if (r < 0.12) return 'gold';
  if (r < 0.4) return 'blue_wave';
  if (r < 0.72) return 'green';
  return 'prism';
}

export function generatePackCards(
  packType: PackType,
  collectedIds?: Set<string>,
  binder?: CollectionBinder
): CardInstance[] {
  const count = PACK_CONFIGS[packType].cardCount;
  const usedIds = new Set<string>();
  const cards: CardInstance[] = [];

  for (let i = 0; i < count; i += 1) {
    const tpl = pickWeightedPlayer(packType, usedIds, collectedIds);
    usedIds.add(tpl.id);
    const tier = rollRefractorForPack(packType, i);
    cards.push(applyVaultToCard(createCardInstance(tpl, tier), binder));
  }

  return cards.sort(
    (a, b) => REFRACTORS[a.refractor].tierIndex - REFRACTORS[b.refractor].tierIndex
  );
}
