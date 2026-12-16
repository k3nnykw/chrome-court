import { REFRACTORS } from '../data/refractors';
import {
  CardInstance,
  CollectionBinder,
  CustomRookieConfig,
  HallOfFame,
  RefractorTier,
} from '../types/game';

const STATS_STORAGE_KEY = 'chrome_court_hof_v1';
const ROOKIES_STORAGE_KEY = 'chrome_court_rookies_v1';
const BINDER_STORAGE_KEY = 'chrome_court_binder_v1';
export const MAX_SAVED_ROOKIES = 4;

function freshDefaultHof(): HallOfFame {
  return {
    highScoreSinglePlay: 0,
    highScoreQuarter: 0,
    championshipsWon: 0,
    gamesPlayed: 0,
    packsRipped: 0,
    superfractorsPulled: [],
    savedRookies: [],
  };
}

export function loadHallOfFame(): HallOfFame {
  const base = freshDefaultHof();
  try {
    const rawStats = localStorage.getItem(STATS_STORAGE_KEY);
    if (rawStats) {
      const parsed = JSON.parse(rawStats) as Partial<HallOfFame>;
      base.highScoreSinglePlay = Number(parsed.highScoreSinglePlay) || 0;
      base.highScoreQuarter = Number(parsed.highScoreQuarter) || 0;
      base.championshipsWon = Number(parsed.championshipsWon) || 0;
      base.gamesPlayed = Number(parsed.gamesPlayed) || 0;
      base.packsRipped = Number(parsed.packsRipped) || 0;
      base.superfractorsPulled = Array.isArray(parsed.superfractorsPulled)
        ? [...parsed.superfractorsPulled]
        : [];
      // Legacy migration if rookies were stored in the old combined key
      if (Array.isArray(parsed.savedRookies) && parsed.savedRookies.length > 0) {
        base.savedRookies = parsed.savedRookies.slice(-MAX_SAVED_ROOKIES);
      }
    }
  } catch {
    // Corrupted stats JSON — keep fresh defaults
  }

  try {
    const rawRookies = localStorage.getItem(ROOKIES_STORAGE_KEY);
    if (rawRookies) {
      const parsedRookies = JSON.parse(rawRookies);
      if (Array.isArray(parsedRookies)) {
        base.savedRookies = parsedRookies.slice(-MAX_SAVED_ROOKIES);
      }
    }
  } catch {
    // Corrupted rookies JSON — preserve valid stats
  }

  return base;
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
      JSON.stringify(data.savedRookies.slice(-MAX_SAVED_ROOKIES))
    );
    rookiesSaved = true;
  } catch {
    // Fallback: strip photoDataUrl if quota exceeded so the custom rookie metadata still persists
    try {
      const stripped = data.savedRookies
        .slice(-MAX_SAVED_ROOKIES)
        .map(({ photoDataUrl: _drop, ...rest }) => rest);
      localStorage.setItem(ROOKIES_STORAGE_KEY, JSON.stringify(stripped));
      rookiesSaved = false;
    } catch {
      rookiesSaved = false;
    }
  }

  return statsSaved && rookiesSaved;
}

export function addSavedRookie(
  current: HallOfFame,
  rookie: CustomRookieConfig
): { next: HallOfFame; savedFull: boolean } {
  const next: HallOfFame = {
    ...current,
    savedRookies: [...current.savedRookies, rookie].slice(-MAX_SAVED_ROOKIES),
  };
  const savedFull = saveHallOfFame(next);
  return { next, savedFull };
}

export function removeSavedRookie(current: HallOfFame, index: number): HallOfFame {
  const next: HallOfFame = {
    ...current,
    savedRookies: current.savedRookies.filter((_, i) => i !== index),
  };
  saveHallOfFame(next);
  return next;
}

const VALID_REFRACTORS = new Set<string>(Object.keys(REFRACTORS));

export function loadCollectionBinder(): CollectionBinder {
  const binder: CollectionBinder = {};
  try {
    const raw = localStorage.getItem(BINDER_STORAGE_KEY);
    if (!raw) return binder;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return binder;
    for (const [id, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const count = Math.max(1, Number(e.count) || 1);
      const bestRef =
        typeof e.bestRefractor === 'string' && VALID_REFRACTORS.has(e.bestRefractor)
          ? (e.bestRefractor as RefractorTier)
          : 'base';
      const firstPulledAt = Number(e.firstPulledAt) || Date.now();
      binder[id] = { count, bestRefractor: bestRef, firstPulledAt };
    }
  } catch {
    // Corrupted binder JSON — return empty binder without touching Hall of Fame
  }
  return binder;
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
    if (card.template.isCustom) continue;
    const id = card.templateId;
    const existing = next[id];
    const incomingTier = REFRACTORS[card.refractor].tierIndex;
    if (!existing) {
      next[id] = {
        count: 1,
        bestRefractor: card.refractor,
        firstPulledAt: now,
      };
      changed = true;
    } else {
      const existingTier = REFRACTORS[existing.bestRefractor].tierIndex;
      next[id] = {
        count: existing.count + 1,
        bestRefractor: incomingTier > existingTier ? card.refractor : existing.bestRefractor,
        firstPulledAt: existing.firstPulledAt,
      };
      changed = true;
    }
  }

  return changed ? next : current;
}
