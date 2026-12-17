export const MAX_SLABS = 5;
export const CUT_COST = 4;
export const REROLL_COST = 3;
export const DRILL_COST = 5;
export const MIN_DECK_SIZE = 8;
export const FOIL_LAB_PTS_BONUS = 10;
export const PRESTIGE_PTS_BONUS = 15;
export const PRESTIGE_BASE_COST = 10;
export const PRESTIGE_COST_STEP = 4;

export function getPrestigeCost(prestigeLevel = 0): number {
  const safeLevel = Number.isFinite(prestigeLevel) ? Math.max(0, Math.floor(prestigeLevel)) : 0;
  return PRESTIGE_BASE_COST + safeLevel * PRESTIGE_COST_STEP;
}
