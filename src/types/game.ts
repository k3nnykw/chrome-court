export type Position = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export type Playstyle =
  | 'Sharpshooter'
  | 'Slasher'
  | 'Rim Protector'
  | 'Playmaker'
  | 'Unicorn';

export type RefractorTier =
  | 'base'
  | 'refractor'
  | 'prism'
  | 'green'
  | 'blue_wave'
  | 'gold'
  | 'red'
  | 'superfractor';

export type SilhouetteType =
  | 'shooter'
  | 'dunker'
  | 'blocker'
  | 'playmaker'
  | 'unicorn';

export interface RefractorInfo {
  id: RefractorTier;
  name: string;
  shortName: string;
  serialMax?: number;
  bonusPts: number;
  bonusMult: number;
  multFactor?: number;
  bonusCash?: number;
  extraDraw?: number;
  retrigger?: boolean;
  description: string;
  badgeColor: string;
  borderGradient: string;
  foilClass: string;
  upgradeCost: number;
  tierIndex: number;
}

export interface PlayerTemplate {
  id: string;
  cardNumber?: number; // Official 2025-26 Topps Chrome Basketball set number (#1-#300)
  name: string;
  nickname: string;
  teamName: string;
  teamShort: string;
  teamLogoUrl?: string;
  cardArtUrl?: string;
  photoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  jerseyNumber: string;
  position: Position;
  playstyle: Playstyle;
  silhouette: SilhouetteType;
  isRookie?: boolean;
  isLegend?: boolean;
  isUpdateSP?: boolean;
  isCustom?: boolean;
  basePts: number;
  baseMult: number;
  abilityKey?: string;
  abilityName: string;
  abilityDesc: string;
  rarityWeight: 'common' | 'star' | 'superstar';
}

export interface CardInstance {
  uid: string;
  templateId: string;
  template: PlayerTemplate;
  refractor: RefractorTier;
  serialNumber?: number; // e.g., 23 out of 50
  bonusPermanentPts: number; // Scaling cards like Cooper Flagg, Foil Lab & Prestige Training
  prestigeLevel?: number; // Post-1/1 Superfractor Prestige Training level (0+)
  runBonusPts?: number; // Run-only passive PTS (e.g. Cooper Flagg per-quarter +15) excluded from Vault
}

export interface SlabTemplate {
  id: string;
  name: string;
  grade: 'PSA 10' | 'BGS 10';
  certNumber: string;
  subtitle: string;
  description: string;
  price: number;
  accentColor: string;
  icon: string;
}

export interface RivalModifier {
  id:
    | 'zone_defense'
    | 'paint_pack'
    | 'perimeter_lock'
    | 'chrome_championship';
  name: string;
  description: string;
}

export interface RivalTeam {
  id: string;
  round: number;
  roundTitle: string;
  name: string;
  city: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  quarterTargets: [number, number, number, number];
  bossModifier: RivalModifier;
  mascotEmoji: string;
}

export interface PlayCombo {
  id: string;
  name: string;
  tagline: string;
  basePts: number;
  baseMult: number;
  tier: number; // Higher = rarer / stronger
  level?: number; // Coach's Playbook Drill level (1+)
}

export type ComboLevels = Record<string, number>;

export interface ScoreStep {
  id: string;
  sourceType: 'combo' | 'card' | 'refractor' | 'ability' | 'slab' | 'rival';
  sourceUid?: string;
  label: string;
  detail: string;
  deltaPts?: number;
  deltaMult?: number;
  multFactor?: number;
  deltaCash?: number;
  runningPts: number;
  runningMult: number;
  accent: 'gold' | 'cyan' | 'emerald' | 'rose' | 'purple' | 'amber';
}

export interface PossessionResult {
  combo: PlayCombo;
  steps: ScoreStep[];
  finalPts: number;
  finalMult: number;
  totalScore: number;
  cashEarned: number;
  extraDraw: number;
  triggeredCardUids: string[];
  triggeredSlabIds: string[];
}

export type PackType = 'blaster' | 'hobby' | 'jumbo';

export interface PackConfig {
  id: PackType;
  name: string;
  subtitle: string;
  price: number;
  cardCount: number;
  pickCount: number;
  guaranteeText: string;
  foilGradient: string;
  accentColor: string;
  boxImageUrl?: string;
}

export type GameMode = 'quick' | 'playoffs';

export type ScreenPhase =
  | 'title'
  | 'game'
  | 'quarter_clear'
  | 'shop'
  | 'pack_open'
  | 'victory'
  | 'gameover';

export interface CustomRookieConfig {
  id?: string;
  name: string;
  nickname: string;
  jerseyNumber: string;
  position: Position;
  playstyle: Playstyle;
  primaryColor: string;
  secondaryColor: string;
  photoDataUrl?: string;
  bestRefractor?: RefractorTier;
  bestBonusPts?: number;
  bestPrestigeLevel?: number;
}

export interface BinderEntry {
  count: number;
  bestRefractor: RefractorTier;
  bestBonusPts?: number;
  bestPrestigeLevel?: number;
  firstPulledAt: number;
}

export type CollectionBinder = Record<string, BinderEntry>;

export interface HallOfFame {
  highScoreSinglePlay: number;
  highScoreQuarter: number;
  championshipsWon: number;
  bestOvertimeRound: number;
  highestDynastyUnlocked: number;
  bestDynastyWon: number;
  franchiseStarId?: string | null;
  gamesPlayed: number;
  packsRipped: number;
  superfractorsPulled: string[];
  savedRookies: CustomRookieConfig[];
}

export interface QuarterPayout {
  baseBonus: number;
  leftoverBonus: number;
  interestBonus: number;
  slabBonus: number;
  dynastyBonus: number;
  total: number;
  flaggUpgraded: boolean;
  unlockedDynastyRank?: number;
}

export interface SerializedCustomMeta {
  id: string;
  name: string;
  nickname: string;
  jerseyNumber: string;
  position: Position;
  playstyle: Playstyle;
  primaryColor: string;
  secondaryColor: string;
}

export interface SerializedCard {
  uid: string;
  templateId: string;
  refractor: RefractorTier;
  serialNumber?: number;
  bonusPermanentPts: number;
  prestigeLevel?: number;
  runBonusPts?: number;
  customMeta?: SerializedCustomMeta;
}

export interface SavedRunState {
  version: 1;
  savedAt: number;
  phase: 'game' | 'shop' | 'quarter_clear' | 'victory';
  mode: GameMode;
  dynastyRank: number;
  deck: SerializedCard[];
  slabIds: string[];
  comboLevels: ComboLevels;
  comboPlayCounts: Record<string, number>;
  packsRippedRun: number;
  upgradesBoughtRun: number;
  cash: number;
  roundIdx: number;
  quarter: number;
  quarterScore: number;
  bestPlayThisRun: number;
  shopSlabIds: string[];
  shopDrills: string[];
  quarterPayout: QuarterPayout | null;
  drawUids: string[];
  handUids: string[];
  discardUids: string[];
  possessionsLeft: number;
  possessionsUsed: number;
  subsLeft: number;
  subsUsed: number;
  lastComboId: string | null;
  quarterPlayedComboIds: string[];
}
