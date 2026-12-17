import { PLAYER_BY_ID } from '../data/players';
import { REFRACTORS } from '../data/refractors';
import { MAX_DYNASTY_RANK, PLAYOFF_RIVALS } from '../data/rivals';
import { MAX_SLABS } from '../data/shopConstants';
import { SLAB_BY_ID } from '../data/slabs';
import {
  applyRookieVaultToCard,
  applyVaultToCard,
  buildCustomRookieTemplate,
  COMBO_BY_ID,
} from '../engine/scoring';
import {
  CardInstance,
  CollectionBinder,
  ComboLevels,
  CustomRookieConfig,
  GameMode,
  HallOfFame,
  QuarterPayout,
  SavedRunState,
  SerializedCard,
  SlabTemplate,
} from '../types/game';
import {
  clampInt,
  freshDefaultHof,
  isReservedObjectKey,
  isValidPlayerId,
  isValidRefractor,
  MAX_SAVED_ROOKIES,
  sanitizeBinder,
  sanitizeCustomRookie,
  sanitizeHof,
} from './vaultMerge';
import {
  bumpActiveRunWriteEpoch,
  deleteActiveRunFromIdb,
  mirrorActiveRunToIdb,
} from './vaultPersistence';

const STATS_STORAGE_KEY = 'chrome_court_hof_v1';
const ROOKIES_STORAGE_KEY = 'chrome_court_rookies_v1';
const BINDER_STORAGE_KEY = 'chrome_court_binder_v1';
const ACTIVE_RUN_STORAGE_KEY = 'chrome_court_active_run_v1';

export { MAX_SAVED_ROOKIES };

export function loadHallOfFame(): HallOfFame {
  let rawStats: unknown = null;
  let rawRookies: unknown = undefined;

  try {
    const str = localStorage.getItem(STATS_STORAGE_KEY);
    if (str) rawStats = JSON.parse(str);
  } catch {
    rawStats = null;
  }

  try {
    const str = localStorage.getItem(ROOKIES_STORAGE_KEY);
    if (str) rawRookies = JSON.parse(str);
  } catch {
    rawRookies = undefined;
  }

  return sanitizeHof(rawStats, rawRookies);
}

export function saveHallOfFame(data: HallOfFame): boolean {
  let statsSaved = false;
  let rookiesSaved = false;

  // Persist compact stats independently so large rookie photos can never break Hall of Fame!
  try {
    const statsPayload = {
      highScoreSinglePlay: data.highScoreSinglePlay,
      highScoreQuarter: data.highScoreQuarter,
      championshipsWon: data.championshipsWon,
      bestOvertimeRound: data.bestOvertimeRound,
      highestDynastyUnlocked: data.highestDynastyUnlocked,
      bestDynastyWon: data.bestDynastyWon,
      franchiseStarId: data.franchiseStarId ?? null,
      gamesPlayed: data.gamesPlayed,
      packsRipped: data.packsRipped,
      superfractorsPulled: data.superfractorsPulled,
    };
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(statsPayload));
    statsSaved = true;
  } catch {
    statsSaved = false;
  }

  try {
    localStorage.setItem(
      ROOKIES_STORAGE_KEY,
      JSON.stringify(data.savedRookies.slice(0, MAX_SAVED_ROOKIES))
    );
    rookiesSaved = true;
  } catch {
    // Fallback: strip photoDataUrl if quota exceeded so custom rookie metadata still persists
    try {
      const stripped = data.savedRookies
        .slice(0, MAX_SAVED_ROOKIES)
        .map(({ photoDataUrl: _drop, ...rest }) => rest);
      localStorage.setItem(ROOKIES_STORAGE_KEY, JSON.stringify(stripped));
      rookiesSaved = false;
    } catch {
      rookiesSaved = false;
    }
  }

  return statsSaved && rookiesSaved;
}

// Pure state transforms — persistence flows through App.tsx's hydration-gated effects
export function addSavedRookie(
  current: HallOfFame,
  rookie: CustomRookieConfig
): HallOfFame {
  if (current.savedRookies.length >= MAX_SAVED_ROOKIES) {
    return current;
  }
  const uniqueId =
    rookie.id?.trim() ||
    `custom_rc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const clean = sanitizeCustomRookie({ ...rookie, id: uniqueId }, current.savedRookies.length);
  if (!clean) return current;
  return {
    ...current,
    savedRookies: [...current.savedRookies, clean],
  };
}

export function removeSavedRookie(current: HallOfFame, index: number): HallOfFame {
  return {
    ...current,
    savedRookies: current.savedRookies.filter((_, i) => i !== index),
  };
}

export function loadCollectionBinder(): CollectionBinder {
  try {
    const raw = localStorage.getItem(BINDER_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeBinder(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveCollectionBinder(binder: CollectionBinder): boolean {
  try {
    localStorage.setItem(BINDER_STORAGE_KEY, JSON.stringify(binder));
    return true;
  } catch {
    return false;
  }
}

export function recordCardsInBinder(
  current: CollectionBinder,
  cards: CardInstance[]
): CollectionBinder {
  let changed = false;
  const next: CollectionBinder = { ...current };
  const now = Date.now();

  for (const card of cards) {
    if (card.template.isCustom || !isValidPlayerId(card.templateId)) continue;
    const id = card.templateId;
    const existing = next[id];
    const incomingTier = REFRACTORS[card.refractor].tierIndex;
    const paidBonusPts = Math.max(0, card.bonusPermanentPts - (card.runBonusPts ?? 0));
    const prestige = Math.max(0, Math.floor(card.prestigeLevel ?? 0));

    if (!existing) {
      next[id] = {
        count: 1,
        bestRefractor: card.refractor,
        bestBonusPts: paidBonusPts,
        bestPrestigeLevel: prestige,
        firstPulledAt: now,
      };
      changed = true;
    } else {
      const existingTier = REFRACTORS[existing.bestRefractor].tierIndex;
      next[id] = {
        count: existing.count + 1,
        bestRefractor: incomingTier > existingTier ? card.refractor : existing.bestRefractor,
        bestBonusPts: Math.max(existing.bestBonusPts ?? 0, paidBonusPts),
        bestPrestigeLevel: Math.max(existing.bestPrestigeLevel ?? 0, prestige),
        firstPulledAt: existing.firstPulledAt,
      };
      changed = true;
    }
  }

  return changed ? next : current;
}

/**
 * Single source of truth for saving permanent card upgrades (Foil Lab, Prestige, Midas Chrome)
 * without inflating Binder pull count or leaking run-only passives like Cooper Flagg's +15/Q.
 */
export function recordVaultUpgradeInBinder(
  current: CollectionBinder,
  card: CardInstance
): CollectionBinder {
  if (card.template.isCustom || !isValidPlayerId(card.templateId)) return current;
  const id = card.templateId;
  const existing = current[id];
  const paidBonusPts = Math.max(0, card.bonusPermanentPts - (card.runBonusPts ?? 0));
  const prestige = Math.max(0, Math.floor(card.prestigeLevel ?? 0));

  if (!existing) {
    return {
      ...current,
      [id]: {
        count: 1,
        bestRefractor: card.refractor,
        bestBonusPts: paidBonusPts,
        bestPrestigeLevel: prestige,
        firstPulledAt: Date.now(),
      },
    };
  }

  const nextBestRefractor =
    REFRACTORS[card.refractor].tierIndex > REFRACTORS[existing.bestRefractor].tierIndex
      ? card.refractor
      : existing.bestRefractor;
  const nextBestPts = Math.max(existing.bestBonusPts ?? 0, paidBonusPts);
  const nextBestPrestige = Math.max(existing.bestPrestigeLevel ?? 0, prestige);

  if (
    nextBestRefractor === existing.bestRefractor &&
    nextBestPts === (existing.bestBonusPts ?? 0) &&
    nextBestPrestige === (existing.bestPrestigeLevel ?? 0)
  ) {
    return current;
  }

  return {
    ...current,
    [id]: {
      ...existing,
      bestRefractor: nextBestRefractor,
      bestBonusPts: nextBestPts,
      bestPrestigeLevel: nextBestPrestige,
    },
  };
}

export function serializeCardForRun(card: CardInstance): SerializedCard {
  const base: SerializedCard = {
    uid: card.uid,
    templateId: card.templateId,
    refractor: card.refractor,
    ...(card.serialNumber !== undefined ? { serialNumber: card.serialNumber } : {}),
    bonusPermanentPts: card.bonusPermanentPts,
    ...(card.prestigeLevel ? { prestigeLevel: card.prestigeLevel } : {}),
    ...(card.runBonusPts ? { runBonusPts: card.runBonusPts } : {}),
  };
  if (card.template.isCustom) {
    base.customMeta = {
      id: card.templateId,
      name: card.template.name,
      nickname: card.template.nickname,
      jerseyNumber: card.template.jerseyNumber,
      position: card.template.position,
      playstyle: card.template.playstyle,
      primaryColor: card.template.primaryColor,
      secondaryColor: card.template.secondaryColor,
    };
  }
  return base;
}

function isNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= 0;
}

function validateQuarterPayout(raw: unknown): QuarterPayout | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const dynastyBonus = p.dynastyBonus === undefined ? 0 : p.dynastyBonus;
  if (
    !isNonNegInt(p.baseBonus) ||
    !isNonNegInt(p.leftoverBonus) ||
    !isNonNegInt(p.interestBonus) ||
    !isNonNegInt(p.slabBonus) ||
    !isNonNegInt(dynastyBonus) ||
    !isNonNegInt(p.total) ||
    typeof p.flaggUpgraded !== 'boolean'
  ) {
    return null;
  }
  let unlockedDynastyRank: number | undefined;
  if (p.unlockedDynastyRank !== undefined) {
    if (
      !isNonNegInt(p.unlockedDynastyRank) ||
      p.unlockedDynastyRank < 2 ||
      p.unlockedDynastyRank > MAX_DYNASTY_RANK
    ) {
      return null;
    }
    unlockedDynastyRank = p.unlockedDynastyRank;
  }
  return {
    baseBonus: p.baseBonus,
    leftoverBonus: p.leftoverBonus,
    interestBonus: p.interestBonus,
    slabBonus: p.slabBonus,
    dynastyBonus,
    total: p.total,
    flaggUpgraded: p.flaggUpgraded,
    ...(unlockedDynastyRank !== undefined ? { unlockedDynastyRank } : {}),
  };
}

export interface HydratedSavedRun {
  raw: SavedRunState;
  phase: 'game' | 'shop' | 'quarter_clear' | 'victory';
  mode: GameMode;
  dynastyRank: number;
  deck: CardInstance[];
  slabs: SlabTemplate[];
  comboLevels: ComboLevels;
  comboPlayCounts: Record<string, number>;
  packsRippedRun: number;
  upgradesBoughtRun: number;
  cash: number;
  roundIdx: number;
  quarter: number;
  quarterScore: number;
  bestPlayThisRun: number;
  shopSlabs: SlabTemplate[];
  shopDrills: string[];
  quarterPayout: QuarterPayout | null;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  possessionsLeft: number;
  possessionsUsed: number;
  subsLeft: number;
  subsUsed: number;
  lastComboId: string | null;
  quarterPlayedComboIds: string[];
}

export function validateSavedRunRaw(raw: unknown): SavedRunState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) return null;
  if (
    r.phase !== 'game' &&
    r.phase !== 'shop' &&
    r.phase !== 'quarter_clear' &&
    r.phase !== 'victory'
  ) {
    return null;
  }
  if (r.mode !== 'quick' && r.mode !== 'playoffs') return null;
  if (r.phase === 'victory' && r.mode === 'quick') return null;

  if (!isNonNegInt(r.dynastyRank) || r.dynastyRank < 1 || r.dynastyRank > MAX_DYNASTY_RANK) {
    return null;
  }
  if (r.mode === 'quick' && r.dynastyRank !== 1) return null;

  if (!isNonNegInt(r.quarter) || r.quarter < 1 || r.quarter > 4) return null;
  if (!isNonNegInt(r.roundIdx) || r.roundIdx > 9999) return null;
  if (r.mode === 'quick' && r.roundIdx !== 0) return null;
  if (r.mode === 'quick' && r.quarter === 4 && (r.phase === 'shop' || r.phase === 'quarter_clear')) {
    return null;
  }
  if (r.phase === 'victory' && (r.roundIdx !== PLAYOFF_RIVALS.length - 1 || r.quarter !== 4)) {
    return null;
  }

  if (
    !isNonNegInt(r.cash) ||
    !isNonNegInt(r.quarterScore) ||
    !isNonNegInt(r.bestPlayThisRun) ||
    !isNonNegInt(r.packsRippedRun) ||
    !isNonNegInt(r.upgradesBoughtRun) ||
    !isNonNegInt(r.possessionsLeft) ||
    !isNonNegInt(r.possessionsUsed) ||
    !isNonNegInt(r.subsLeft) ||
    !isNonNegInt(r.subsUsed)
  ) {
    return null;
  }

  const savedAt = Number(r.savedAt);
  if (!Number.isFinite(savedAt) || savedAt <= 0) return null;

  if (!Array.isArray(r.deck) || r.deck.length === 0) return null;
  const seenUids = new Set<string>();
  const cleanDeck: SerializedCard[] = [];

  for (let i = 0; i < r.deck.length; i += 1) {
    const item = r.deck[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const c = item as Record<string, unknown>;
    const uid = typeof c.uid === 'string' ? c.uid.trim() : '';
    if (!uid || seenUids.has(uid)) return null;
    if (!isValidRefractor(c.refractor)) return null;
    const templateId = typeof c.templateId === 'string' ? c.templateId.trim() : '';
    if (!templateId) return null;

    let cleanCustomMeta: SerializedCard['customMeta'];
    if (!isValidPlayerId(templateId)) {
      if (isReservedObjectKey(templateId)) return null;
      const metaInput =
        c.customMeta && typeof c.customMeta === 'object' && !Array.isArray(c.customMeta)
          ? {
              ...(c.customMeta as Record<string, unknown>),
              id:
                typeof (c.customMeta as Record<string, unknown>).id === 'string' &&
                ((c.customMeta as Record<string, unknown>).id as string).trim()
                  ? (c.customMeta as Record<string, unknown>).id
                  : templateId,
            }
          : c.customMeta;
      const sanitized = sanitizeCustomRookie(metaInput, i);
      if (!sanitized || !sanitized.id) return null;
      cleanCustomMeta = {
        id: sanitized.id,
        name: sanitized.name,
        nickname: sanitized.nickname,
        jerseyNumber: sanitized.jerseyNumber,
        position: sanitized.position,
        playstyle: sanitized.playstyle,
        primaryColor: sanitized.primaryColor,
        secondaryColor: sanitized.secondaryColor,
      };
    }

    if (!isNonNegInt(c.bonusPermanentPts) || c.bonusPermanentPts > 1_000_000) return null;
    const bonusPermanentPts = c.bonusPermanentPts;
    if (
      c.prestigeLevel !== undefined &&
      (!isNonNegInt(c.prestigeLevel) || c.prestigeLevel > 10_000)
    ) {
      return null;
    }
    const prestigeLevel = c.prestigeLevel ?? 0;
    if (
      c.runBonusPts !== undefined &&
      (!isNonNegInt(c.runBonusPts) || c.runBonusPts > bonusPermanentPts)
    ) {
      return null;
    }
    const runBonusPts = c.runBonusPts ?? 0;

    const serialMax = REFRACTORS[c.refractor].serialMax;
    let serialNumber: number | undefined;
    if (serialMax && c.serialNumber !== undefined) {
      const sn = clampInt(c.serialNumber, 1, serialMax, -1);
      if (sn > 0) serialNumber = sn;
    }

    seenUids.add(uid);
    cleanDeck.push({
      uid,
      templateId: cleanCustomMeta ? cleanCustomMeta.id : templateId,
      refractor: c.refractor,
      ...(serialNumber !== undefined ? { serialNumber } : {}),
      bonusPermanentPts,
      ...(prestigeLevel > 0 ? { prestigeLevel } : {}),
      ...(runBonusPts > 0 ? { runBonusPts } : {}),
      ...(cleanCustomMeta ? { customMeta: cleanCustomMeta } : {}),
    });
  }

  if (!Array.isArray(r.slabIds) || r.slabIds.length > MAX_SLABS) return null;
  const seenSlabs = new Set<string>();
  const cleanSlabIds: string[] = [];
  for (const id of r.slabIds) {
    if (
      typeof id !== 'string' ||
      !Object.prototype.hasOwnProperty.call(SLAB_BY_ID, id) ||
      seenSlabs.has(id)
    ) {
      return null;
    }
    seenSlabs.add(id);
    cleanSlabIds.push(id);
  }

  let quarterPayout: QuarterPayout | null = null;
  if (r.quarterPayout !== null && r.quarterPayout !== undefined) {
    quarterPayout = validateQuarterPayout(r.quarterPayout);
    if (!quarterPayout) return null;
  }
  if ((r.phase === 'quarter_clear' || r.phase === 'victory') && !quarterPayout) {
    return null;
  }

  const drawUids = Array.isArray(r.drawUids)
    ? r.drawUids.filter((u): u is string => typeof u === 'string')
    : [];
  const handUids = Array.isArray(r.handUids)
    ? r.handUids.filter((u): u is string => typeof u === 'string')
    : [];
  const discardUids = Array.isArray(r.discardUids)
    ? r.discardUids.filter((u): u is string => typeof u === 'string')
    : [];

  if (r.phase === 'game') {
    if (r.possessionsLeft <= 0 || handUids.length === 0) return null;
    const partition = [...handUids, ...drawUids, ...discardUids];
    if (partition.length !== seenUids.size) return null;
    const partSet = new Set(partition);
    if (partSet.size !== seenUids.size) return null;
    for (const u of partSet) {
      if (!seenUids.has(u)) return null;
    }
  }

  const cleanComboLevels: ComboLevels = {};
  if (r.comboLevels && typeof r.comboLevels === 'object' && !Array.isArray(r.comboLevels)) {
    for (const [k, v] of Object.entries(r.comboLevels as Record<string, unknown>)) {
      if (!Object.prototype.hasOwnProperty.call(COMBO_BY_ID, k)) continue;
      const lvl = clampInt(v, 1, 999, 0);
      if (lvl >= 1) cleanComboLevels[k] = lvl;
    }
  }

  const cleanComboCounts: Record<string, number> = {};
  if (r.comboPlayCounts && typeof r.comboPlayCounts === 'object' && !Array.isArray(r.comboPlayCounts)) {
    for (const [k, v] of Object.entries(r.comboPlayCounts as Record<string, unknown>)) {
      if (!Object.prototype.hasOwnProperty.call(COMBO_BY_ID, k)) continue;
      const cnt = clampInt(v, 0, 99_999, -1);
      if (cnt > 0) cleanComboCounts[k] = cnt;
    }
  }

  const lastComboId =
    typeof r.lastComboId === 'string' &&
    Object.prototype.hasOwnProperty.call(COMBO_BY_ID, r.lastComboId)
      ? r.lastComboId
      : null;

  const cleanShopSlabIds = Array.from(
    new Set(
      (Array.isArray(r.shopSlabIds) ? r.shopSlabIds : []).filter(
        (id): id is string =>
          typeof id === 'string' &&
          Object.prototype.hasOwnProperty.call(SLAB_BY_ID, id) &&
          !seenSlabs.has(id)
      )
    )
  ).slice(0, 3);

  const cleanShopDrills = Array.from(
    new Set(
      (Array.isArray(r.shopDrills) ? r.shopDrills : []).filter(
        (id): id is string =>
          typeof id === 'string' &&
          id !== 'team_play' &&
          Object.prototype.hasOwnProperty.call(COMBO_BY_ID, id)
      )
    )
  ).slice(0, 3);

  const cleanQuarterCombos = Array.from(
    new Set(
      (Array.isArray(r.quarterPlayedComboIds) ? r.quarterPlayedComboIds : []).filter(
        (id): id is string =>
          typeof id === 'string' && Object.prototype.hasOwnProperty.call(COMBO_BY_ID, id)
      )
    )
  );

  return {
    version: 1,
    savedAt: Math.floor(savedAt),
    phase: r.phase,
    mode: r.mode,
    dynastyRank: r.dynastyRank,
    deck: cleanDeck,
    slabIds: cleanSlabIds,
    comboLevels: cleanComboLevels,
    comboPlayCounts: cleanComboCounts,
    packsRippedRun: r.packsRippedRun,
    upgradesBoughtRun: r.upgradesBoughtRun,
    cash: r.cash,
    roundIdx: r.roundIdx,
    quarter: r.quarter,
    quarterScore: r.quarterScore,
    bestPlayThisRun: r.bestPlayThisRun,
    shopSlabIds: cleanShopSlabIds,
    shopDrills: cleanShopDrills,
    quarterPayout,
    drawUids,
    handUids,
    discardUids,
    possessionsLeft: r.possessionsLeft,
    possessionsUsed: r.possessionsUsed,
    subsLeft: r.subsLeft,
    subsUsed: r.subsUsed,
    lastComboId,
    quarterPlayedComboIds: cleanQuarterCombos,
  };
}

export function deserializeSavedRun(
  raw: unknown,
  binder: CollectionBinder,
  savedRookies: CustomRookieConfig[]
): HydratedSavedRun | null {
  const valid = validateSavedRunRaw(raw);
  if (!valid) return null;

  const rookiePhotoById = new Map<string, string>();
  for (const rc of savedRookies) {
    if (rc.id && rc.photoDataUrl) rookiePhotoById.set(rc.id, rc.photoDataUrl);
  }

  const deck: CardInstance[] = [];
  const cardByUid = new Map<string, CardInstance>();

  for (let i = 0; i < valid.deck.length; i += 1) {
    const sc = valid.deck[i];
    let card: CardInstance;
    if (isValidPlayerId(sc.templateId)) {
      const tpl = PLAYER_BY_ID[sc.templateId];
      card = applyVaultToCard(
        {
          uid: sc.uid,
          templateId: sc.templateId,
          template: tpl,
          refractor: sc.refractor,
          serialNumber: sc.serialNumber,
          bonusPermanentPts: sc.bonusPermanentPts,
          prestigeLevel: sc.prestigeLevel ?? 0,
          runBonusPts: sc.runBonusPts ?? 0,
        },
        binder
      );
    } else if (sc.customMeta) {
      const photoDataUrl = rookiePhotoById.get(sc.customMeta.id);
      const tpl = buildCustomRookieTemplate(
        {
          ...sc.customMeta,
          ...(photoDataUrl ? { photoDataUrl } : {}),
        },
        i
      );
      card = applyRookieVaultToCard(
        {
          uid: sc.uid,
          templateId: sc.customMeta.id,
          template: tpl,
          refractor: sc.refractor,
          serialNumber: sc.serialNumber,
          bonusPermanentPts: sc.bonusPermanentPts,
          prestigeLevel: sc.prestigeLevel ?? 0,
          runBonusPts: sc.runBonusPts ?? 0,
        },
        savedRookies
      );
    } else {
      return null;
    }
    deck.push(card);
    cardByUid.set(card.uid, card);
  }

  const mapUids = (uids: string[]) =>
    uids.map((u) => cardByUid.get(u)).filter((c): c is CardInstance => Boolean(c));

  return {
    raw: valid,
    phase: valid.phase,
    mode: valid.mode,
    dynastyRank: valid.dynastyRank,
    deck,
    slabs: valid.slabIds.map((id) => SLAB_BY_ID[id]).filter(Boolean),
    comboLevels: valid.comboLevels,
    comboPlayCounts: valid.comboPlayCounts,
    packsRippedRun: valid.packsRippedRun,
    upgradesBoughtRun: valid.upgradesBoughtRun,
    cash: valid.cash,
    roundIdx: valid.roundIdx,
    quarter: valid.quarter,
    quarterScore: valid.quarterScore,
    bestPlayThisRun: valid.bestPlayThisRun,
    shopSlabs: valid.shopSlabIds.map((id) => SLAB_BY_ID[id]).filter(Boolean),
    shopDrills: valid.shopDrills,
    quarterPayout: valid.quarterPayout,
    drawPile: mapUids(valid.drawUids),
    hand: mapUids(valid.handUids),
    discardPile: mapUids(valid.discardUids),
    possessionsLeft: valid.possessionsLeft,
    possessionsUsed: valid.possessionsUsed,
    subsLeft: valid.subsLeft,
    subsUsed: valid.subsUsed,
    lastComboId: valid.lastComboId,
    quarterPlayedComboIds: valid.quarterPlayedComboIds,
  };
}

export function loadActiveRunRaw(): SavedRunState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_RUN_STORAGE_KEY);
    if (!raw) return null;
    const valid = validateSavedRunRaw(JSON.parse(raw));
    if (!valid) {
      localStorage.removeItem(ACTIVE_RUN_STORAGE_KEY);
      return null;
    }
    return valid;
  } catch {
    try {
      localStorage.removeItem(ACTIVE_RUN_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function saveActiveRun(run: SavedRunState, mirrorToIdb: boolean): number {
  const epoch = bumpActiveRunWriteEpoch();
  try {
    localStorage.setItem(ACTIVE_RUN_STORAGE_KEY, JSON.stringify(run));
  } catch {
    // Quota error — still mirror to IDB if available
  }
  if (mirrorToIdb) {
    mirrorActiveRunToIdb(run, epoch);
  }
  return epoch;
}

export function clearActiveRunStorage(): number {
  const epoch = bumpActiveRunWriteEpoch();
  try {
    localStorage.removeItem(ACTIVE_RUN_STORAGE_KEY);
  } catch {
    // ignore
  }
  deleteActiveRunFromIdb(epoch);
  return epoch;
}

export { freshDefaultHof };
