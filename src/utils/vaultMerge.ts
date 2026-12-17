import { PLAYER_BY_ID } from '../data/players';
import { REFRACTORS } from '../data/refractors';
import { MAX_DYNASTY_RANK } from '../data/rivals';
import {
  CollectionBinder,
  CustomRookieConfig,
  HallOfFame,
  Playstyle,
  Position,
  RefractorTier,
} from '../types/game';

export const MAX_SAVED_ROOKIES = 4;
const MAX_BONUS_PTS = 1_000_000;
const MAX_PRESTIGE_LEVEL = 10_000;
const MAX_PHOTO_DATA_URL_LEN = 150_000;

const VALID_POSITIONS = new Set<Position>(['PG', 'SG', 'SF', 'PF', 'C']);
const VALID_PLAYSTYLES = new Set<Playstyle>([
  'Sharpshooter',
  'Slasher',
  'Rim Protector',
  'Playmaker',
  'Unicorn',
]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_PHOTO_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isReservedObjectKey(value: string): boolean {
  return RESERVED_KEYS.has(value);
}

export function isValidRefractor(value: unknown): value is RefractorTier {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(REFRACTORS, value)
  );
}

export function isValidPlayerId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(PLAYER_BY_ID, value)
  );
}

export function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export function slugifyRookieName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  return slug || 'rookie';
}

export function freshDefaultHof(): HallOfFame {
  return {
    highScoreSinglePlay: 0,
    highScoreQuarter: 0,
    championshipsWon: 0,
    bestOvertimeRound: 0,
    highestDynastyUnlocked: 1,
    bestDynastyWon: 0,
    franchiseStarId: null,
    gamesPlayed: 0,
    packsRipped: 0,
    superfractorsPulled: [],
    savedRookies: [],
  };
}

export function sanitizePhotoDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_PHOTO_DATA_URL_LEN) {
    return undefined;
  }
  return SAFE_PHOTO_RE.test(raw) ? raw : undefined;
}

export function sanitizeCustomRookie(
  raw: unknown,
  fallbackIdx: number
): CustomRookieConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 28) : '';
  if (!name) return null;
  const nickname =
    typeof r.nickname === 'string' && r.nickname.trim()
      ? r.nickname.trim().slice(0, 24)
      : 'The Phenom';
  const jerseyNumber =
    typeof r.jerseyNumber === 'string' && r.jerseyNumber.trim()
      ? r.jerseyNumber.replace(/[^0-9]/g, '').slice(0, 2) || '1'
      : '1';
  const position: Position = VALID_POSITIONS.has(r.position as Position)
    ? (r.position as Position)
    : 'PG';
  const playstyle: Playstyle = VALID_PLAYSTYLES.has(r.playstyle as Playstyle)
    ? (r.playstyle as Playstyle)
    : 'Unicorn';
  const primaryColor =
    typeof r.primaryColor === 'string' && HEX_COLOR_RE.test(r.primaryColor)
      ? r.primaryColor
      : '#0284c7';
  const secondaryColor =
    typeof r.secondaryColor === 'string' && HEX_COLOR_RE.test(r.secondaryColor)
      ? r.secondaryColor
      : '#f59e0b';
  const rawId = typeof r.id === 'string' ? r.id.trim().slice(0, 64) : '';
  const safeCustomId =
    rawId && !isValidPlayerId(rawId) && !isReservedObjectKey(rawId) ? rawId : '';
  const id = safeCustomId || `custom_legacy_${fallbackIdx}_${slugifyRookieName(name)}`;
  const bestRefractor: RefractorTier = isValidRefractor(r.bestRefractor)
    ? r.bestRefractor
    : 'prism';
  const bestBonusPts = clampInt(r.bestBonusPts, 0, MAX_BONUS_PTS, 0);
  const bestPrestigeLevel = clampInt(r.bestPrestigeLevel, 0, MAX_PRESTIGE_LEVEL, 0);
  const photoDataUrl = sanitizePhotoDataUrl(r.photoDataUrl);

  return {
    id,
    name,
    nickname,
    jerseyNumber,
    position,
    playstyle,
    primaryColor,
    secondaryColor,
    ...(photoDataUrl ? { photoDataUrl } : {}),
    bestRefractor,
    bestBonusPts,
    bestPrestigeLevel,
  };
}

export function sanitizeBinder(raw: unknown): CollectionBinder {
  const binder: CollectionBinder = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return binder;
  const now = Date.now();
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidPlayerId(id)) continue;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const e = entry as Record<string, unknown>;
    const count = clampInt(e.count, 1, 999_999, 1);
    const bestRefractor: RefractorTier = isValidRefractor(e.bestRefractor)
      ? e.bestRefractor
      : 'base';
    const bestBonusPts = clampInt(e.bestBonusPts, 0, MAX_BONUS_PTS, 0);
    const bestPrestigeLevel = clampInt(e.bestPrestigeLevel, 0, MAX_PRESTIGE_LEVEL, 0);
    const rawFirst = Number(e.firstPulledAt);
    const firstPulledAt =
      Number.isFinite(rawFirst) && rawFirst > 0 ? Math.floor(rawFirst) : now;
    binder[id] = {
      count,
      bestRefractor,
      bestBonusPts,
      bestPrestigeLevel,
      firstPulledAt,
    };
  }
  return binder;
}

export function sanitizeHof(rawStats: unknown, rawRookies?: unknown): HallOfFame {
  const base = freshDefaultHof();
  const parsed =
    rawStats && typeof rawStats === 'object' && !Array.isArray(rawStats)
      ? (rawStats as Record<string, unknown>)
      : null;

  if (parsed) {
    base.highScoreSinglePlay = clampInt(parsed.highScoreSinglePlay, 0, Number.MAX_SAFE_INTEGER, 0);
    base.highScoreQuarter = clampInt(parsed.highScoreQuarter, 0, Number.MAX_SAFE_INTEGER, 0);
    base.championshipsWon = clampInt(parsed.championshipsWon, 0, 999_999, 0);
    base.bestOvertimeRound = clampInt(parsed.bestOvertimeRound, 0, 999, 0);
    base.bestDynastyWon = clampInt(parsed.bestDynastyWon, 0, MAX_DYNASTY_RANK, 0);
    const rawUnlocked = clampInt(parsed.highestDynastyUnlocked, 1, MAX_DYNASTY_RANK, 1);
    const minUnlockedFromWins =
      base.bestDynastyWon > 0
        ? Math.min(MAX_DYNASTY_RANK, base.bestDynastyWon + 1)
        : 1;
    base.highestDynastyUnlocked = Math.min(
      MAX_DYNASTY_RANK,
      Math.max(1, rawUnlocked, minUnlockedFromWins)
    );
    base.franchiseStarId = isValidPlayerId(parsed.franchiseStarId)
      ? parsed.franchiseStarId
      : null;
    base.gamesPlayed = clampInt(parsed.gamesPlayed, 0, 999_999, 0);
    base.packsRipped = clampInt(parsed.packsRipped, 0, 999_999, 0);

    if (Array.isArray(parsed.superfractorsPulled)) {
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const item of parsed.superfractorsPulled) {
        if (typeof item !== 'string') continue;
        const trimmed = item.trim().slice(0, 60);
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        cleaned.push(trimmed);
        if (cleaned.length >= 500) break;
      }
      base.superfractorsPulled = cleaned;
    }
  }

  const rookieSource = Array.isArray(rawRookies)
    ? rawRookies
    : parsed && Array.isArray(parsed.savedRookies)
      ? parsed.savedRookies
      : [];

  const seenIds = new Set<string>();
  const sanitizedRookies: CustomRookieConfig[] = [];
  for (let i = 0; i < rookieSource.length; i += 1) {
    const clean = sanitizeCustomRookie(rookieSource[i], i);
    if (!clean || !clean.id || seenIds.has(clean.id)) continue;
    seenIds.add(clean.id);
    sanitizedRookies.push(clean);
    if (sanitizedRookies.length >= MAX_SAVED_ROOKIES) break;
  }
  base.savedRookies = sanitizedRookies;

  return base;
}

export function mergeBinders(
  existing: CollectionBinder,
  incoming: CollectionBinder
): CollectionBinder {
  const next: CollectionBinder = { ...existing };
  for (const [id, inc] of Object.entries(incoming)) {
    if (!isValidPlayerId(id)) continue;
    const cur = next[id];
    if (!cur) {
      next[id] = {
        count: Math.max(1, inc.count),
        bestRefractor: inc.bestRefractor,
        bestBonusPts: inc.bestBonusPts ?? 0,
        bestPrestigeLevel: inc.bestPrestigeLevel ?? 0,
        firstPulledAt: inc.firstPulledAt,
      };
    } else {
      const curTier = REFRACTORS[cur.bestRefractor].tierIndex;
      const incTier = REFRACTORS[inc.bestRefractor].tierIndex;
      next[id] = {
        count: Math.max(cur.count, inc.count),
        bestRefractor: incTier > curTier ? inc.bestRefractor : cur.bestRefractor,
        bestBonusPts: Math.max(cur.bestBonusPts ?? 0, inc.bestBonusPts ?? 0),
        bestPrestigeLevel: Math.max(cur.bestPrestigeLevel ?? 0, inc.bestPrestigeLevel ?? 0),
        firstPulledAt: Math.min(cur.firstPulledAt, inc.firstPulledAt),
      };
    }
  }
  return next;
}

function rookieInvestmentScore(rc: CustomRookieConfig): [number, number, number] {
  const tier: RefractorTier = isValidRefractor(rc.bestRefractor) ? rc.bestRefractor : 'prism';
  return [
    REFRACTORS[tier].tierIndex,
    rc.bestPrestigeLevel ?? 0,
    rc.bestBonusPts ?? 0,
  ];
}

export function mergeSavedRookies(
  existing: CustomRookieConfig[],
  incoming: CustomRookieConfig[]
): CustomRookieConfig[] {
  const byId = new Map<string, CustomRookieConfig>();
  const order: string[] = [];

  const upsert = (rc: CustomRookieConfig, idx: number, isIncoming: boolean) => {
    const clean = sanitizeCustomRookie(rc, idx);
    if (!clean || !clean.id) return;
    const prev = byId.get(clean.id);
    if (!prev) {
      byId.set(clean.id, clean);
      order.push(clean.id);
      return;
    }
    const prevTier: RefractorTier = isValidRefractor(prev.bestRefractor)
      ? prev.bestRefractor
      : 'prism';
    const nextTier: RefractorTier = isValidRefractor(clean.bestRefractor)
      ? clean.bestRefractor
      : 'prism';
    const bestRefractor =
      REFRACTORS[nextTier].tierIndex > REFRACTORS[prevTier].tierIndex ? nextTier : prevTier;
    // Preserve local photoDataUrl if incoming is from a stripped CCV1. text code
    const photoDataUrl = isIncoming
      ? prev.photoDataUrl ?? clean.photoDataUrl
      : clean.photoDataUrl ?? prev.photoDataUrl;

    byId.set(clean.id, {
      ...prev,
      ...(photoDataUrl ? { photoDataUrl } : {}),
      bestRefractor,
      bestBonusPts: Math.max(prev.bestBonusPts ?? 0, clean.bestBonusPts ?? 0),
      bestPrestigeLevel: Math.max(prev.bestPrestigeLevel ?? 0, clean.bestPrestigeLevel ?? 0),
    });
  };

  existing.forEach((rc, i) => upsert(rc, i, false));
  incoming.forEach((rc, i) => upsert(rc, i, true));

  const merged = order.map((id) => byId.get(id)!).filter(Boolean);
  if (merged.length <= MAX_SAVED_ROOKIES) return merged;

  // Keep highest-invested rookies if merged unique rookies exceed MAX_SAVED_ROOKIES
  return [...merged]
    .sort((a, b) => {
      const [aTier, aPres, aPts] = rookieInvestmentScore(a);
      const [bTier, bPres, bPts] = rookieInvestmentScore(b);
      if (bTier !== aTier) return bTier - aTier;
      if (bPres !== aPres) return bPres - aPres;
      return bPts - aPts;
    })
    .slice(0, MAX_SAVED_ROOKIES);
}

export function mergeHofs(existing: HallOfFame, incoming: HallOfFame): HallOfFame {
  const bestDynastyWon = Math.max(existing.bestDynastyWon, incoming.bestDynastyWon);
  const highestDynastyUnlocked = Math.min(
    MAX_DYNASTY_RANK,
    Math.max(
      1,
      existing.highestDynastyUnlocked,
      incoming.highestDynastyUnlocked,
      bestDynastyWon > 0 ? Math.min(MAX_DYNASTY_RANK, bestDynastyWon + 1) : 1
    )
  );
  const supers = Array.from(
    new Set([...existing.superfractorsPulled, ...incoming.superfractorsPulled])
  ).slice(0, 500);

  return {
    highScoreSinglePlay: Math.max(existing.highScoreSinglePlay, incoming.highScoreSinglePlay),
    highScoreQuarter: Math.max(existing.highScoreQuarter, incoming.highScoreQuarter),
    championshipsWon: Math.max(existing.championshipsWon, incoming.championshipsWon),
    bestOvertimeRound: Math.max(existing.bestOvertimeRound, incoming.bestOvertimeRound),
    highestDynastyUnlocked,
    bestDynastyWon,
    franchiseStarId: existing.franchiseStarId ?? incoming.franchiseStarId ?? null,
    gamesPlayed: Math.max(existing.gamesPlayed, incoming.gamesPlayed),
    packsRipped: Math.max(existing.packsRipped, incoming.packsRipped),
    superfractorsPulled: supers,
    savedRookies: mergeSavedRookies(existing.savedRookies, incoming.savedRookies),
  };
}
