import { RivalTeam } from '../types/game';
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
