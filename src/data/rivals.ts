import { GameMode, RivalTeam } from '../types/game';
import { NBA_TEAMS } from './teams';

export const PLAYOFF_RIVALS: RivalTeam[] = [
  {
    id: 'timberwolves',
    round: 1,
    roundTitle: 'ROUND 1 • WEST SEMIFINALS',
    name: NBA_TEAMS.MIN.teamName,
    city: 'MINNESOTA',
    logoUrl: NBA_TEAMS.MIN.teamLogoUrl,
    primaryColor: NBA_TEAMS.MIN.primaryColor,
    secondaryColor: NBA_TEAMS.MIN.secondaryColor,
    quarterTargets: [6200, 9500, 14000, 19500],
    bossModifier: {
      id: 'paint_pack',
      name: 'Timberwolves Paint Wall',
      description:
        'Q4 Boss: Slasher & Big (PF/C) abilities are locked unless you space the floor with 2+ Sharpshooters, Joel Embiid, or Lockdown Shield!',
    },
    mascotEmoji: '🐺',
  },
  {
    id: 'thunder',
    round: 2,
    roundTitle: 'ROUND 2 • WEST FINALS',
    name: NBA_TEAMS.OKC.teamName,
    city: 'OKLAHOMA CITY',
    logoUrl: NBA_TEAMS.OKC.teamLogoUrl,
    primaryColor: NBA_TEAMS.OKC.primaryColor,
    secondaryColor: NBA_TEAMS.OKC.secondaryColor,
    quarterTargets: [26000, 36000, 48000, 64000],
    bossModifier: {
      id: 'perimeter_lock',
      name: 'OKC Full-Court Press',
      description:
        'Q4 Boss: Subs cut to 1 AND repeating the same Play Combo twice in a row suffers ×0.65 Mult (counter with Lockdown Shield or Joel Embiid)!',
    },
    mascotEmoji: '⚡',
  },
  {
    id: 'celtics',
    round: 3,
    roundTitle: 'ROUND 3 • NBA FINALS',
    name: NBA_TEAMS.BOS.teamName,
    city: 'BOSTON',
    logoUrl: NBA_TEAMS.BOS.teamLogoUrl,
    primaryColor: NBA_TEAMS.BOS.primaryColor,
    secondaryColor: NBA_TEAMS.BOS.secondaryColor,
    quarterTargets: [80000, 102000, 130000, 165000],
    bossModifier: {
      id: 'chrome_championship',
      name: 'Celtics Finals Lock',
      description:
        'Q4 Boss: Base Chrome cards score 0 PTS/Mult AND your 1st possession faces ×0.75 Finals Pressure (counter with Refractors, Joel Embiid, or Lockdown Shield)!',
    },
    mascotEmoji: '☘️',
  },
];

export const QUICK_GAME_RIVAL: RivalTeam = {
  id: 'lakers',
  round: 1,
  roundTitle: 'EXHIBITION • 4-QUARTER SHOWCASE',
  name: NBA_TEAMS.LAL.teamName,
  city: 'LOS ANGELES',
  logoUrl: NBA_TEAMS.LAL.teamLogoUrl,
  primaryColor: NBA_TEAMS.LAL.primaryColor,
  secondaryColor: NBA_TEAMS.LAL.secondaryColor,
  quarterTargets: [6200, 10800, 17500, 26500],
  bossModifier: {
    id: 'zone_defense',
    name: 'Lakers 2-3 Zone',
    description:
      'Q4 Boss: Slashers & Rim Protectors lose 40% PTS unless you play at least 1 Sharpshooter to space the floor!',
  },
  mascotEmoji: '👑',
};

export const ENDLESS_RIVAL_ROTATION: RivalTeam[] = [
  PLAYOFF_RIVALS[0],
  PLAYOFF_RIVALS[1],
  PLAYOFF_RIVALS[2],
  QUICK_GAME_RIVAL,
];

export const MAX_ENDLESS_TARGET = 999_000_000_000;
export const MAX_DYNASTY_RANK = 999;

export function clampDynastyRank(dynastyRank = 1): number {
  if (!Number.isFinite(dynastyRank)) return 1;
  return Math.max(1, Math.min(MAX_DYNASTY_RANK, Math.floor(dynastyRank)));
}

export function getDynastyScale(dynastyRank = 1): number {
  const safeRank = clampDynastyRank(dynastyRank);
  if (safeRank === 1) return 1;
  const raw = Math.pow(1.55, safeRank - 1);
  return !Number.isFinite(raw) || raw >= MAX_ENDLESS_TARGET ? MAX_ENDLESS_TARGET : raw;
}

export function getDynastyStartingCash(dynastyRank = 1): number {
  const safeRank = clampDynastyRank(dynastyRank);
  return 8 + Math.min(8, (safeRank - 1) * 2);
}

export function getDynastyQuarterCashBonus(dynastyRank = 1): number {
  const safeRank = clampDynastyRank(dynastyRank);
  return Math.min(6, Math.floor((safeRank - 1) / 2));
}

export function roundTargetNicely(raw: number): number {
  if (raw === Infinity || raw >= MAX_ENDLESS_TARGET) return MAX_ENDLESS_TARGET;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const step =
    raw < 25_000
      ? 500
      : raw < 100_000
        ? 1_000
        : raw < 1_000_000
          ? 5_000
          : raw < 10_000_000
            ? 50_000
            : raw < 100_000_000
              ? 100_000
              : raw < 1_000_000_000
                ? 1_000_000
                : 10_000_000;
  return Math.min(MAX_ENDLESS_TARGET, Math.round(raw / step) * step);
}

export function computeEndlessQuarterTargets(
  otRound: number,
  dynastyRank = 1
): [number, number, number, number] {
  const safeOt = Number.isFinite(otRound) ? Math.max(1, Math.floor(otRound)) : 1;
  const safeRank = clampDynastyRank(dynastyRank);
  const baseFinalsQ4 = PLAYOFF_RIVALS[PLAYOFF_RIVALS.length - 1].quarterTargets[3];
  let prev =
    safeRank === 1
      ? baseFinalsQ4
      : roundTargetNicely(baseFinalsQ4 * getDynastyScale(safeRank));

  for (let r = 1; r <= safeOt; r += 1) {
    if (prev >= MAX_ENDLESS_TARGET) {
      return [
        MAX_ENDLESS_TARGET,
        MAX_ENDLESS_TARGET,
        MAX_ENDLESS_TARGET,
        MAX_ENDLESS_TARGET,
      ];
    }
    const factor = 1.24 + Math.min(0.46, (r - 1) * 0.05);
    const q1 = roundTargetNicely(prev * factor);
    const q2 = roundTargetNicely(q1 * factor);
    const q3 = roundTargetNicely(q2 * factor);
    const q4 = roundTargetNicely(q3 * factor);
    prev = q4;
    if (r === safeOt) {
      return [q1, q2, q3, q4];
    }
  }
  return [
    MAX_ENDLESS_TARGET,
    MAX_ENDLESS_TARGET,
    MAX_ENDLESS_TARGET,
    MAX_ENDLESS_TARGET,
  ];
}

export function getOvertimeRound(mode: GameMode, roundIdx: number): number {
  if (mode !== 'playoffs' || !Number.isFinite(roundIdx)) return 0;
  const safeIdx = Math.floor(roundIdx);
  return safeIdx >= PLAYOFF_RIVALS.length ? safeIdx - PLAYOFF_RIVALS.length + 1 : 0;
}

export function getRivalForRound(
  mode: GameMode,
  roundIdx: number,
  dynastyRank = 1
): RivalTeam {
  if (mode === 'quick') return QUICK_GAME_RIVAL;
  const safeIdx = Number.isFinite(roundIdx) ? Math.max(0, Math.floor(roundIdx)) : 0;
  const safeRank = clampDynastyRank(dynastyRank);

  if (safeIdx < PLAYOFF_RIVALS.length) {
    const base = PLAYOFF_RIVALS[safeIdx];
    if (safeRank === 1) return base;
    const scale = getDynastyScale(safeRank);
    return {
      ...base,
      roundTitle: `D${safeRank} • ${base.roundTitle}`,
      quarterTargets: base.quarterTargets.map((t) => roundTargetNicely(t * scale)) as [
        number,
        number,
        number,
        number,
      ],
    };
  }

  const otRound = safeIdx - PLAYOFF_RIVALS.length + 1;
  const template = ENDLESS_RIVAL_ROTATION[(otRound - 1) % ENDLESS_RIVAL_ROTATION.length];
  return {
    ...template,
    round: safeIdx + 1,
    roundTitle: `${safeRank > 1 ? `D${safeRank} • ` : ''}OVERTIME ${otRound} • ENDLESS`,
    quarterTargets: computeEndlessQuarterTargets(otRound, safeRank),
  };
}
