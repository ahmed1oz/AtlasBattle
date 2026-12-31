import {
  CouncilSeat,
  EspionageAction,
  FactionId,
  GameState,
  GuanxiEdge,
  Officer,
  OfficerMood,
  RollCheckResult,
} from './types';
import { ASSET_URLS } from './assets';
import { FACTIONS } from './factions';
import { getCommander } from './commanders';
import { rollLuckyCheck } from './tacticsEngine';
import { formatDateLabel } from './scenarios';

export function computeOfficerMood(loyalty: number, battlesWon: number, battlesLost: number): OfficerMood {
  if (loyalty < 36) return 'disloyal';
  if (battlesWon >= 2 && loyalty >= 72) return 'fury';
  if (loyalty < 58 || battlesLost > battlesWon + 1) return 'strained';
  return 'resolute';
}

export function getSecondaryPortraitForFaction(factionId: FactionId, idx: number): string {
  const f = FACTIONS[factionId];
  const isNonState = Boolean(f?.isNonState);
  const pool = isNonState
    ? [ASSET_URLS.off_guerrilla, ASSET_URLS.off_hybrid, ASSET_URLS.off_mideast_army, ASSET_URLS.cmdr_hybrid]
    : factionId === 'chn' || factionId === 'twn'
      ? [ASSET_URLS.off_pacific, ASSET_URLS.off_eastern, ASSET_URLS.off_western, ASSET_URLS.cmdr_pacific]
      : factionId === 'rus' || factionId === 'ukr' || factionId === 'dpr' || factionId === 'aze'
        ? [ASSET_URLS.off_eastern, ASSET_URLS.off_western, ASSET_URLS.off_hybrid, ASSET_URLS.cmdr_eastern]
        : factionId === 'usa' || factionId === 'gbr' || factionId === 'fra' || factionId === 'col' || factionId === 'guy'
          ? [ASSET_URLS.off_western, ASSET_URLS.off_eastern, ASSET_URLS.off_mideast_army, ASSET_URLS.cmdr_western]
          : [ASSET_URLS.off_mideast_army, ASSET_URLS.off_hybrid, ASSET_URLS.off_guerrilla, ASSET_URLS.cmdr_mideast_army];
  return pool[idx % pool.length];
}

const DEPUTY_NAMES: Record<'west' | 'east' | 'mideast' | 'guerrilla' | 'pacific', string[]> = {
  west: ['Col. Elena Vance', 'Maj. Thomas Reed', 'Col. Claire Dubois', 'Capt. Owen Mercer'],
  east: ['Col. Iryna Koval', 'Maj. Pavel Morozov', 'Col. Dmytro Bondar', 'Capt. Anton Levin'],
  mideast: ['Col. Rami Haddad', 'Maj. Yousef Nasser', 'Col. Nadia Mansour', 'Capt. Karim Farhat'],
  guerrilla: ['Abu Zayd', 'Umm Khalid', 'Abu Yusuf', 'Bilal Al-Qassam'],
  pacific: ['Col. Lin Mei-Hua', 'Maj. Huang Kai', 'Col. Zhang Wei', 'Capt. Wu Shen'],
};

function regionBucket(factionId: FactionId): keyof typeof DEPUTY_NAMES {
  if (FACTIONS[factionId]?.isNonState) return 'guerrilla';
  if (factionId === 'chn' || factionId === 'twn') return 'pacific';
  if (factionId === 'rus' || factionId === 'ukr' || factionId === 'dpr' || factionId === 'aze') return 'east';
  if (factionId === 'usa' || factionId === 'gbr' || factionId === 'fra' || factionId === 'col' || factionId === 'guy') return 'west';
  return 'mideast';
}

export function seedOfficersForFaction(state: GameState, factionId: FactionId): void {
  if (!state.officers) state.officers = [];
  if (!state.guanxiEdges) state.guanxiEdges = [];
  if (!state.espionageReports) state.espionageReports = [];

  if (state.officers.some((o) => o.factionId === factionId && !o.isSleeper)) return;

  const cmdr = getCommander(factionId);
  const f = FACTIONS[factionId];
  const isNonState = Boolean(f?.isNonState);
  const names = DEPUTY_NAMES[regionBucket(factionId)];

  const baseId = `off_${factionId}`;
  const leader: Officer = {
    id: `${baseId}_0`,
    factionId,
    trueFactionId: factionId,
    name: cmdr.name,
    rank: cmdr.rank,
    archetype: isNonState ? 'guerrilla' : 'vanguard',
    portraitUrl: cmdr.portraitUrl,
    level: 3,
    xp: 45,
    loyalty: 86,
    salary: isNonState ? 6 : 18,
    ambition: 62,
    trait: cmdr.trait,
    traitBonus: cmdr.traitBonus,
    councilSeat: 'commander',
    mood: 'resolute',
    battlesWon: 1,
    battlesLost: 0,
    suspicion: 0,
    isSleeper: false,
  };

  const deputyRoles: Array<{
    rank: string;
    archetype: Officer['archetype'];
    seat: CouncilSeat;
    trait: string;
    bonus: string;
    loyalty: number;
    ambition: number;
  }> = isNonState
    ? [
        { rank: 'Tunnel Chief', archetype: 'guerrilla', seat: 'chief_of_staff', trait: 'Ghost Network', bonus: '+18% ambush crit & IED lethality', loyalty: 79, ambition: 48 },
        { rank: 'Quartermaster', archetype: 'logistician', seat: 'logistics_chief', trait: 'Smuggler Routes', bonus: '+22% supply resilience', loyalty: 66, ambition: 56 },
        { rank: 'Counter-Intel', archetype: 'spymaster', seat: 'intel_director', trait: 'Silent Cell', bonus: '+15% sleeper success chance', loyalty: 74, ambition: 68 },
        { rank: 'Strike Leader', archetype: 'vanguard', seat: 'field_marshal', trait: 'Night Stalker', bonus: '+14% morale under artillery', loyalty: 52, ambition: 80 },
      ]
    : [
        { rank: 'Chief of Staff', archetype: 'strategist', seat: 'chief_of_staff', trait: 'Go-Code Sync', bonus: '+10% hit chance & planning', loyalty: 78, ambition: 64 },
        { rank: 'Logistics Chief', archetype: 'logistician', seat: 'logistics_chief', trait: 'Convoy Master', bonus: '+25% fuel & depot reach', loyalty: 71, ambition: 52 },
        { rank: 'Intel Director', archetype: 'spymaster', seat: 'intel_director', trait: 'SIGINT Hawk', bonus: '+16% recon & spy defense', loyalty: 63, ambition: 74 },
        { rank: 'Field Marshal', archetype: 'vanguard', seat: 'field_marshal', trait: 'Iron Fist', bonus: '+12% armor morale & shock', loyalty: 49, ambition: 82 },
      ];

  const created: Officer[] = [leader];
  deputyRoles.forEach((d, idx) => {
    const loyal = d.loyalty;
    created.push({
      id: `${baseId}_${idx + 1}`,
      factionId,
      trueFactionId: factionId,
      name: names[idx % names.length],
      rank: d.rank,
      archetype: d.archetype,
      portraitUrl: getSecondaryPortraitForFaction(factionId, idx),
      level: 1 + (idx === 0 ? 1 : 0),
      xp: idx * 20,
      loyalty: loyal,
      salary: isNonState ? 4 + idx : 10 + idx * 2,
      ambition: d.ambition,
      trait: d.trait,
      traitBonus: d.bonus,
      councilSeat: d.seat,
      mood: computeOfficerMood(loyal, 0, 0),
      battlesWon: 0,
      battlesLost: 0,
      suspicion: 0,
      isSleeper: false,
    });
  });

  state.officers.push(...created);

  // Seed evocative Guanxi relationships!
  const edges: GuanxiEdge[] = [
    {
      id: `gx_${factionId}_1`,
      aId: created[0].id,
      bId: created[1].id,
      kind: 'comrade',
      strength: 72,
      note: 'Fought side-by-side in the opening siege.',
    },
    {
      id: `gx_${factionId}_2`,
      aId: created[0].id,
      bId: created[2].id,
      kind: 'mentor',
      strength: 54,
      note: 'Trusted supply partner from early campaigns.',
    },
    {
      id: `gx_${factionId}_3`,
      aId: created[1].id,
      bId: created[4].id,
      kind: 'rival',
      strength: -34,
      note: 'Clashes over aggressive offensives vs caution.',
    },
    {
      id: `gx_${factionId}_4`,
      aId: created[3].id,
      bId: created[4].id,
      kind: 'grudge',
      strength: -48,
      note: 'Blames the other for a leaked ambush convoy.',
    },
  ];
  state.guanxiEdges.push(...edges);
}

export function ensureAllActiveOfficers(state: GameState): void {
  seedOfficersForFaction(state, state.playerFactionId);
  // Seed primary rivals in active theater so espionage always has authentic targets!
  for (const c of state.activeConflicts) {
    [...c.belligerentsA, ...c.belligerentsB].slice(0, 4).forEach((fid) => {
      seedOfficersForFaction(state, fid);
    });
  }
}

export function getCouncilBonuses(state: GameState, factionId: FactionId): {
  hitBonus: number;
  moraleBonus: number;
  supplyBonus: number;
  spyBonus: number;
  lowLoyaltyRisk: boolean;
} {
  const offs = (state.officers ?? []).filter((o) => o.factionId === factionId && !o.isSleeper);
  let hitBonus = 0;
  let moraleBonus = 0;
  let supplyBonus = 0;
  let spyBonus = 0;
  let lowLoyaltyRisk = false;

  for (const o of offs) {
    if (o.loyalty < 36) lowLoyaltyRisk = true;
    const mult = o.loyalty >= 70 ? 1.2 : o.loyalty < 40 ? 0.5 : 1.0;
    if (o.councilSeat === 'commander') moraleBonus += Math.round(6 * mult);
    if (o.councilSeat === 'chief_of_staff') hitBonus += Math.round(6 * mult);
    if (o.councilSeat === 'logistics_chief') supplyBonus += Math.round(12 * mult);
    if (o.councilSeat === 'intel_director') spyBonus += Math.round(10 * mult);
    if (o.councilSeat === 'field_marshal') moraleBonus += Math.round(8 * mult);
  }

  return { hitBonus, moraleBonus, supplyBonus, spyBonus, lowLoyaltyRisk };
}

export function assignCouncilSeat(
  state: GameState,
  officerId: string,
  seat: CouncilSeat
): { ok: boolean; message: string } {
  const officers = state.officers ?? [];
  const off = officers.find((o) => o.id === officerId && o.factionId === state.playerFactionId);
  if (!off) return { ok: false, message: 'Officer not found.' };

  // Remove previous holder from seat (slight loyalty hit for demotion!)
  if (seat !== 'none') {
    for (const other of officers) {
      if (other.id !== off.id && other.factionId === off.factionId && other.councilSeat === seat) {
        other.councilSeat = 'none';
        other.loyalty = Math.max(5, other.loyalty - 12);
        other.mood = computeOfficerMood(other.loyalty, other.battlesWon, other.battlesLost);
      }
    }
  }

  const wasEmpty = off.councilSeat === 'none';
  off.councilSeat = seat;
  if (seat !== 'none' && wasEmpty) {
    off.loyalty = Math.min(100, off.loyalty + 14);
  } else if (seat === 'none') {
    off.loyalty = Math.max(5, off.loyalty - 14);
  }
  off.mood = computeOfficerMood(off.loyalty, off.battlesWon, off.battlesLost);
  return { ok: true, message: `${off.name} assigned to ${seat.replace(/_/g, ' ').toUpperCase()}.` };
}

export function rewardOfficer(
  state: GameState,
  officerId: string,
  kind: 'stipend' | 'promote'
): { ok: boolean; message: string } {
  const off = (state.officers ?? []).find((o) => o.id === officerId && o.factionId === state.playerFactionId);
  if (!off) return { ok: false, message: 'Officer not found.' };
  const f = state.factions[state.playerFactionId];

  if (kind === 'stipend') {
    if (f.treasury < 25) return { ok: false, message: 'Requires $25M treasury.' };
    f.treasury -= 25;
    off.loyalty = Math.min(100, off.loyalty + 16);
    off.suspicion = Math.max(0, off.suspicion - 10);
    off.mood = computeOfficerMood(off.loyalty, off.battlesWon, off.battlesLost);
    return { ok: true, message: `${off.name} loyalty rose to ${off.loyalty}%.` };
  }

  const cost = 40 + off.level * 15;
  if (f.treasury < cost) return { ok: false, message: `Requires $${cost}M for promotion.` };
  f.treasury -= cost;
  off.level += 1;
  off.loyalty = Math.min(100, off.loyalty + 20);
  off.salary += 3;
  off.xp = 0;
  off.mood = computeOfficerMood(off.loyalty, off.battlesWon, off.battlesLost);
  return { ok: true, message: `${off.name} promoted to Level ${off.level} (+loyalty & command)!` };
}

export function dispatchEspionageMission(
  state: GameState,
  officerId: string,
  targetFactionId: FactionId,
  action: EspionageAction
): { ok: boolean; rollCheck?: RollCheckResult; message: string } {
  const off = (state.officers ?? []).find((o) => o.id === officerId && o.factionId === state.playerFactionId);
  if (!off) return { ok: false, message: 'Select an officer to run the operation.' };
  const f = state.factions[state.playerFactionId];
  const cost = action === 'flip_officer' ? 55 : action === 'sabotage_depot' ? 35 : 25;
  if (f.treasury < cost) return { ok: false, message: `Requires $${cost}M covert budget.` };
  f.treasury -= cost;

  const bonuses = getCouncilBonuses(state, state.playerFactionId);
  const base =
    action === 'steal_intel' ? 68 : action === 'sabotage_depot' ? 54 : action === 'sow_disloyalty' ? 58 : 38;
  const chance = Math.max(12, Math.min(92, base + bonuses.spyBonus + (off.archetype === 'spymaster' ? 14 : 0) - Math.round(off.suspicion * 0.35)));
  const res = rollLuckyCheck(chance, 15, 88);
  const ok = res.tier === 'critical_success' || res.tier === 'success';
  const targetName = FACTIONS[targetFactionId]?.shortName ?? targetFactionId;

  let summary = '';
  if (ok) {
    off.xp += 35;
    if (action === 'steal_intel') {
      state.units
        .filter((u) => u.factionId === targetFactionId && u.theaterId === state.activeTheaterId)
        .forEach((u) => {
          u.spotted = true;
          u.concealed = false;
        });
      summary = `${off.name} compromised ${targetName} comms — enemy units revealed!`;
    } else if (action === 'sabotage_depot') {
      const hub = (state.supplyHubs ?? []).find((h) => h.controller === targetFactionId && !h.disrupted);
      if (hub) {
        hub.disrupted = true;
        hub.stockpile = Math.max(15, hub.stockpile - 45);
        summary = `${off.name} sabotaged ${hub.name} fuel depot (-45% stockpile)!`;
      } else {
        state.factions[targetFactionId].fuel = Math.max(0, state.factions[targetFactionId].fuel - 30);
        summary = `${off.name} hit ${targetName} fuel convoys (-30 fuel)!`;
      }
    } else if (action === 'sow_disloyalty') {
      seedOfficersForFaction(state, targetFactionId);
      const targets = (state.officers ?? []).filter((o) => o.factionId === targetFactionId && o.councilSeat !== 'commander');
      if (targets.length > 0) {
        const victim = targets[Math.floor(Math.random() * targets.length)];
        victim.loyalty = Math.max(5, victim.loyalty - 24);
        victim.mood = computeOfficerMood(victim.loyalty, victim.battlesWon, victim.battlesLost);
        summary = `${victim.name} (${targetName}) swayed by blackmail — loyalty dropped to ${victim.loyalty}%!`;
      } else {
        summary = `Planted dissent across ${targetName} command staff.`;
      }
    } else {
      seedOfficersForFaction(state, targetFactionId);
      const vulnerable = (state.officers ?? []).filter((o) => o.factionId === targetFactionId && o.councilSeat !== 'commander');
      const flip = vulnerable.sort((a, b) => a.loyalty - b.loyalty)[0];
      if (flip) {
        flip.factionId = state.playerFactionId;
        flip.loyalty = 64;
        flip.councilSeat = 'none';
        flip.mood = 'strained';
        summary = `${flip.name} defected from ${targetName} to join your Command Staff!`;
      } else {
        summary = `No susceptible officer found — gained intel instead.`;
      }
    }
    off.suspicion = Math.min(100, off.suspicion + 14);
  } else {
    off.suspicion = Math.min(100, off.suspicion + 26);
    off.loyalty = Math.max(10, off.loyalty - 6);
    off.mood = computeOfficerMood(off.loyalty, off.battlesWon, off.battlesLost);
    summary =
      res.tier === 'backfire'
        ? `${off.name}'s ring was blown in ${targetName}! High suspicion & loyalty strain.`
        : `Operation in ${targetName} stalled — agents slipped away.`;
  }

  if (!state.espionageReports) state.espionageReports = [];
  state.espionageReports.unshift({
    id: `esp_${Date.now()}`,
    turn: state.turn,
    officerName: off.name,
    targetFactionId,
    action,
    success: ok,
    summary,
  });
  state.espionageReports = state.espionageReports.slice(0, 12);

  state.logs.unshift({
    id: `log_esp_${Date.now()}`,
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: 'diplomacy',
    factionId: state.playerFactionId,
    title: `Covert Op (${targetName}): ${ok ? 'SUCCESS' : 'FAILED'}`,
    detail: summary,
  });

  const rollCheck: RollCheckResult = {
    id: `esp_${Date.now()}_${Math.random()}`,
    title: `Espionage: ${action.replace(/_/g, ' ').toUpperCase()}`,
    subtitle: `${off.name} → ${targetName}`,
    chance,
    critThreshold: 15,
    backfireThreshold: 88,
    roll: res.roll,
    tier: res.tier,
    tierLabel: res.tierLabel,
    outcomeText: summary,
    factors: [
      { label: 'Officer Skill', value: off.archetype === 'spymaster' ? 14 : 4, tone: 'good' },
      { label: 'Intel Council', value: bonuses.spyBonus, tone: bonuses.spyBonus > 0 ? 'good' : 'neutral' },
      { label: 'Heat / Suspicion', value: -Math.round(off.suspicion * 0.35), tone: off.suspicion > 15 ? 'bad' : 'neutral' },
    ],
    timestamp: performance.now(),
  };

  return { ok, rollCheck, message: summary };
}

export function applyPostBattleOfficerProgression(state: GameState, won: boolean): void {
  const offs = (state.officers ?? []).filter((o) => o.factionId === state.playerFactionId);
  for (const o of offs) {
    if (o.councilSeat === 'commander' || o.councilSeat === 'field_marshal' || o.councilSeat === 'chief_of_staff') {
      o.xp += won ? 40 : 18;
      if (won) {
        o.battlesWon += 1;
        o.loyalty = Math.min(100, o.loyalty + 6);
      } else {
        o.battlesLost += 1;
        o.loyalty = Math.max(8, o.loyalty - 5);
      }
      if (o.xp >= 100) {
        o.level += 1;
        o.xp -= 100;
      }
      o.mood = computeOfficerMood(o.loyalty, o.battlesWon, o.battlesLost);
    }
  }
}

export function tickOfficerLoyaltyTurn(state: GameState): void {
  const offs = (state.officers ?? []).filter((o) => o.factionId === state.playerFactionId);
  const f = state.factions[state.playerFactionId];
  let upkeep = 0;
  for (const o of offs) {
    upkeep += o.salary;
    if (o.councilSeat === 'none' && o.ambition > 65) {
      o.loyalty = Math.max(5, o.loyalty - 2);
    }
    o.suspicion = Math.max(0, o.suspicion - 5);
    o.mood = computeOfficerMood(o.loyalty, o.battlesWon, o.battlesLost);
  }
  f.treasury = Math.max(0, f.treasury - Math.min(f.treasury, Math.round(upkeep * 0.4)));
}
