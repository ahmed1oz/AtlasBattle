import {
  FactionId,
  FactorMod,
  GameState,
  RollCheckResult,
  TheaterId,
  Unit,
  VisualEffect,
} from './types';
import { FACTIONS, FACTION_LIST } from './factions';
import { THEATERS } from './theaters';
import { formatDateLabel, pairKey } from './scenarios';
import { areAtWar, getRelation, recomputeSupply } from './engine';
import { rollLuckyCheck } from './tacticsEngine';

export type AllyRequestId =
  | 'air_strike'
  | 'resupply_drop'
  | 'cash_aid'
  | 'reinforcements'
  | 'joint_push';

export interface AllyRequestSpec {
  id: AllyRequestId;
  label: string;
  desc: string;
  baseChance: number;
}

export const ALLY_REQUESTS: AllyRequestSpec[] = [
  {
    id: 'air_strike',
    label: 'Request Air / Missile Strike',
    desc: 'Ask this ally to launch precision strikes on enemies in your active conflict.',
    baseChance: 52,
  },
  {
    id: 'resupply_drop',
    label: 'Emergency Ammo & Fuel Drop',
    desc: 'Airlift +90 ammo, +80 fuel & refresh combat units.',
    baseChance: 68,
  },
  {
    id: 'cash_aid',
    label: 'Request War Funding ($85M)',
    desc: 'Secure emergency military credit from your partner.',
    baseChance: 60,
  },
  {
    id: 'reinforcements',
    label: 'Request Allied Volunteer Squad',
    desc: 'Deploy a friendly unit directly into your active theater.',
    baseChance: 44,
  },
  {
    id: 'joint_push',
    label: 'Coordinate Joint Offensive',
    desc: 'Boost friendly morale (+15%) and pin enemy formations across the front.',
    baseChance: 56,
  },
];

export function getAllyCandidates(state: GameState, playerId: FactionId): Array<{
  id: FactionId;
  name: string;
  shortName: string;
  status: string;
  score: number;
  color: string;
}> {
  return FACTION_LIST.filter((f) => f.id !== playerId)
    .map((f) => {
      const rel = getRelation(state, playerId, f.id);
      return {
        id: f.id,
        name: f.name,
        shortName: f.shortName,
        status: rel.status,
        score: rel.score,
        color: f.color,
      };
    })
    .filter((x) => x.status !== 'war' && x.score >= -10)
    .sort((a, b) => {
      const w = (s: string) => (s === 'allied' ? 3 : s === 'partner' ? 2 : 1);
      return (w(b.status) - w(a.status)) || (b.score - a.score);
    })
    .slice(0, 10);
}

export function estimateAllyChance(
  state: GameState,
  allyId: FactionId,
  reqId: AllyRequestId
): { chance: number; factors: FactorMod[] } {
  const spec = ALLY_REQUESTS.find((r) => r.id === reqId)!;
  const rel = getRelation(state, state.playerFactionId, allyId);
  const allyState = state.factions[allyId];
  const factors: FactorMod[] = [{ label: 'Base Willingness', value: spec.baseChance, tone: 'neutral' }];
  let chance = spec.baseChance;

  if (rel.status === 'allied') {
    chance += 22;
    factors.push({ label: 'Formal Alliance', value: 22, tone: 'good' });
  } else if (rel.status === 'partner') {
    chance += 12;
    factors.push({ label: 'Strategic Partner', value: 12, tone: 'good' });
  }
  if (rel.score >= 50) {
    chance += 10;
    factors.push({ label: 'High Trust', value: 10, tone: 'good' });
  } else if (rel.score < 10) {
    chance -= 18;
    factors.push({ label: 'Cool Relations', value: -18, tone: 'bad' });
  }
  if (allyState.treasury > 300) {
    chance += 8;
    factors.push({ label: 'Strong Reserves', value: 8, tone: 'good' });
  }
  if (allyState.warExhaustion > 45) {
    chance -= 15;
    factors.push({ label: 'Ally War Fatigue', value: -15, tone: 'bad' });
  }

  return { chance: Math.max(10, Math.min(95, chance)), factors };
}

const ALLY_COOLDOWN: Record<AllyRequestId, number> = {
  air_strike: 3,
  resupply_drop: 2,
  cash_aid: 4,
  reinforcements: 5,
  joint_push: 3,
};

/** Turns remaining before this ally will entertain the same request again (0 = available). */
export function getAllyCooldown(state: GameState, allyId: FactionId, reqId: AllyRequestId): number {
  const until = state.allyCooldowns?.[`${allyId}:${reqId}`] ?? 0;
  return Math.max(0, until - state.turn);
}

export function sendAllyRequest(
  state: GameState,
  allyId: FactionId,
  reqId: AllyRequestId,
  theaterId: TheaterId
): { state: GameState; ok: boolean; rollCheck: RollCheckResult; fx: VisualEffect[] } {
  const spec = ALLY_REQUESTS.find((r) => r.id === reqId)!;
  const allyDef = FACTIONS[allyId];
  const pState = state.factions[state.playerFactionId];
  const th = THEATERS[theaterId];
  const { chance, factors } = estimateAllyChance(state, allyId, reqId);
  const { roll, tier, tierLabel } = rollLuckyCheck(chance);
  // Every ask spends goodwill and locks the request for a few turns (no more free airstrike spam)
  state.allyCooldowns = { ...(state.allyCooldowns ?? {}), [`${allyId}:${reqId}`]: state.turn + (ALLY_COOLDOWN[reqId] ?? 3) };
  const relKey = pairKey(state.playerFactionId, allyId);
  const rel0 = state.relations[relKey];
  if (rel0) state.relations[relKey] = { ...rel0, score: Math.max(-100, rel0.score - 4) };
  const accepted = tier === 'critical_success' || tier === 'success';
  const now = performance.now();
  const fx: VisualEffect[] = [];
  let outcomeText = '';

  const enemies = state.units.filter(
    (u) => u.theaterId === theaterId && areAtWar(state, state.playerFactionId, u.factionId) && u.strength > 0
  );
  const friendlies = state.units.filter(
    (u) => u.theaterId === theaterId && u.factionId === state.playerFactionId && u.strength > 0
  );

  if (accepted) {
    const crit = tier === 'critical_success';
    switch (reqId) {
      case 'air_strike': {
        const hitTargets = enemies.slice(0, crit ? 2 : 1);
        if (hitTargets.length > 0) {
          for (const e of hitTargets) {
            const dmg = crit ? 28 : 18;
            e.strength = Math.max(5, e.strength - dmg);
            e.suppression = Math.min(100, (e.suppression ?? 0) + 42);
            e.morale = Math.max(15, e.morale - 18);
            const elon = e.lon ?? th.centerLon;
            const elat = e.lat ?? th.centerLat;
            fx.push({
              id: `fx_ally_air_${now}_${Math.random()}`,
              kind: 'airstrike',
              theaterId,
              fromLon: th.minLon + 0.05,
              fromLat: th.maxLat - 0.05,
              toLon: elon,
              toLat: elat,
              color: '#73C2FB',
              startedAt: now,
              durationMs: 950,
              label: `${allyDef.shortName} -${dmg}%`,
            });
          }
          outcomeText = `${allyDef.shortName} jets struck ${hitTargets.length} enemy target(s) in ${th.shortName}!`;
        } else {
          outcomeText = `${allyDef.shortName} confirmed air cover ready — no active targets in theater.`;
        }
        break;
      }
      case 'resupply_drop': {
        const aGain = crit ? 130 : 90;
        const fGain = crit ? 120 : 80;
        pState.munitions += aGain;
        pState.fuel += fGain;
        for (const u of friendlies) {
          u.ammo = Math.min(100, u.ammo + 35);
          u.fuel = Math.min(100, u.fuel + 35);
          u.supply = Math.min(100, u.supply + 30);
        }
        outcomeText = `${allyDef.shortName} airlifted +${aGain} ammo, +${fGain} fuel to your forces!`;
        break;
      }
      case 'cash_aid': {
        const cash = crit ? 125 : 85;
        pState.treasury += cash;
        outcomeText = `${allyDef.shortName} transferred $${cash}M in emergency defense funding.`;
        break;
      }
      case 'reinforcements': {
        const wid = FACTIONS[state.playerFactionId].signatureWeapons[0] ?? 'atgm_team';
        const anchor = friendlies[0];
        const lon = anchor?.lon ?? th.centerLon;
        const lat = anchor?.lat ?? th.centerLat;
        const squad: Unit = {
          id: `ally_reinf_${now}_${Math.floor(Math.random() * 999)}`,
          name: `${allyDef.shortName} Volunteer Unit`,
          factionId: state.playerFactionId,
          weaponId: wid,
          theaterId,
          q: anchor?.q ?? 0,
          r: anchor?.r ?? 0,
          lon: Math.max(th.minLon + 0.04, Math.min(th.maxLon - 0.04, lon + (Math.random() - 0.5) * 0.06)),
          lat: Math.max(th.minLat + 0.04, Math.min(th.maxLat - 0.04, lat + (Math.random() - 0.5) * 0.06)),
          heading: 0,
          strength: 100,
          morale: 92,
          supply: 90,
          entrenchment: 0,
          moveLeft: 3,
          maxMove: 3,
          ammo: 100,
          fuel: 100,
          hasAttacked: false,
          experience: 70,
          suppression: 0,
          isVolunteerOrProxy: true,
          proxyTag: `${allyDef.shortName} Aid`,
        };
        state.units.push(squad);
        recomputeSupply(state);
        outcomeText = `${allyDef.shortName} deployed a fresh volunteer formation into ${th.shortName}!`;
        break;
      }
      case 'joint_push': {
        for (const u of friendlies) {
          u.morale = Math.min(100, u.morale + 15);
          u.suppression = Math.max(0, (u.suppression ?? 0) - 25);
        }
        for (const e of enemies) {
          e.suppression = Math.min(100, (e.suppression ?? 0) + (crit ? 36 : 22));
        }
        outcomeText = `${allyDef.shortName} coordinated fire support — friendly morale up, enemy pinned!`;
        break;
      }
    }
  } else if (tier === 'partial') {
    pState.munitions += 30;
    outcomeText = `${allyDef.shortName} declined full deployment but sent a small +30 ammo shipment.`;
  } else {
    outcomeText = `${allyDef.shortName} command refused request citing regional escalation risks.`;
  }

  const rollCheck: RollCheckResult = {
    id: `ally_${now}_${Math.random()}`,
    title: `Comms → ${allyDef.shortName}`,
    subtitle: spec.label,
    chance,
    critThreshold: Math.max(5, Math.round(chance * 0.24)),
    backfireThreshold: Math.min(98, Math.max(82, chance + Math.round((100 - chance) * 0.6))),
    roll,
    tier,
    tierLabel: accepted ? (tier === 'critical_success' ? 'FULL SUPPORT!' : 'APPROVED') : tier === 'partial' ? 'PARTIAL AID' : 'DECLINED',
    outcomeText,
    factors,
    timestamp: now,
  };

  state.logs.unshift({
    id: `comms_${now}_${Math.random()}`,
    turn: state.turn,
    dateLabel: formatDateLabel(state.currentYear, state.currentMonth, state.currentDay),
    category: 'diplomacy',
    theaterId,
    factionId: state.playerFactionId,
    title: `[${roll}/${chance}%] Ally Request to ${allyDef.shortName}: ${spec.label}`,
    detail: outcomeText,
  });

  return { state: { ...state }, ok: accepted, rollCheck, fx };
}
