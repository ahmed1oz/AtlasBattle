import { FactionId } from './types';
import { FACTIONS } from './factions';

export type BattleDoctrine =
  | 'conventional_air'
  | 'drone_regional'
  | 'resistance_guerrilla'
  | 'hybrid_proxy';

export type SupportActionId =
  | 'smoke'
  | 'tire_smoke'
  | 'airstrike'
  | 'drone_strike'
  | 'ied_ambush'
  | 'artillery'
  | 'rocket_salvo'
  | 'mortar_salvo'
  | 'backup_qrf'
  | 'backup_tunnel'
  | 'backup_proxy';

export interface SupportOption {
  id: SupportActionId;
  slot: 'smoke' | 'strike' | 'salvo' | 'backup';
  label: string;
  shortDesc: string;
  targeted: boolean;
  cooldownSec: number;
  radius: number;
  accent: string;
}

export function getFactionDoctrine(factionId: FactionId): BattleDoctrine {
  const f = FACTIONS[factionId];
  if (!f) return 'conventional_air';
  if (factionId === 'hmas' || factionId === 'jnim' || factionId === 'isis' || factionId === 'hts' || factionId === 'rsf') {
    return 'resistance_guerrilla';
  }
  if (factionId === 'hzb' || factionId === 'hth' || factionId === 'dpr') {
    return 'hybrid_proxy';
  }
  if (factionId === 'ukr' || factionId === 'irn' || factionId === 'aze' || factionId === 'twn') {
    return 'drone_regional';
  }
  if (f.isNonState) return 'resistance_guerrilla';
  return 'conventional_air';
}

export function getDoctrineSupportOptions(factionId: FactionId): SupportOption[] {
  const doc = getFactionDoctrine(factionId);

  switch (doc) {
    case 'resistance_guerrilla':
      // NO jets, NO airstrikes — authentic subterranean urban guerrilla toolkit!
      return [
        {
          id: 'tire_smoke',
          slot: 'smoke',
          label: 'Smoke Pots',
          shortDesc: 'Burning smoke cover blocks enemy sightlines',
          targeted: true,
          cooldownSec: 9,
          radius: 72,
          accent: '#CBD6D0',
        },
        {
          id: 'ied_ambush',
          slot: 'strike',
          label: 'IED Ambush',
          shortDesc: 'Detonate buried shaped charge — wrecks armor & walls',
          targeted: true,
          cooldownSec: 12,
          radius: 70,
          accent: '#FF9E44',
        },
        {
          id: 'mortar_salvo',
          slot: 'salvo',
          label: 'Rocket / Mortar',
          shortDesc: 'High-arc improvised rocket & mortar volley',
          targeted: true,
          cooldownSec: 11,
          radius: 90,
          accent: '#FF7D55',
        },
        {
          id: 'backup_tunnel',
          slot: 'backup',
          label: 'Tunnel Cell',
          shortDesc: 'Emerge fresh guerrilla squad near the front',
          targeted: false,
          cooldownSec: 14,
          radius: 0,
          accent: '#C4A86E',
        },
      ];

    case 'hybrid_proxy':
      // Hezbollah / Houthis / DPR — kamikaze drones, rocket barrages & militia cells (no jet airforce!)
      return [
        {
          id: 'smoke',
          slot: 'smoke',
          label: 'Smoke Screen',
          shortDesc: 'Dense tactical smoke blocks optics & fire',
          targeted: true,
          cooldownSec: 10,
          radius: 68,
          accent: '#CBD6D0',
        },
        {
          id: 'drone_strike',
          slot: 'strike',
          label: 'Kamikaze Drone',
          shortDesc: 'Loitering munition precision strike (anti-armor)',
          targeted: true,
          cooldownSec: 11,
          radius: 56,
          accent: '#F5C45E',
        },
        {
          id: 'rocket_salvo',
          slot: 'salvo',
          label: 'Grad Salvo',
          shortDesc: 'Unleashes heavy truck-launched rocket barrage',
          targeted: true,
          cooldownSec: 13,
          radius: 96,
          accent: '#FF8243',
        },
        {
          id: 'backup_proxy',
          slot: 'backup',
          label: 'ATGM Cell',
          shortDesc: 'Deploy ambush militia squad on flank',
          targeted: false,
          cooldownSec: 16,
          radius: 0,
          accent: '#D6B86C',
        },
      ];

    case 'drone_regional':
      // Ukraine / Iran / Azerbaijan / Taiwan — FPV drone swarms + MLRS precision fires
      return [
        {
          id: 'smoke',
          slot: 'smoke',
          label: 'Smoke Screen',
          shortDesc: 'Conceals crossing squads behind opaque smoke',
          targeted: true,
          cooldownSec: 10,
          radius: 68,
          accent: '#CBD6D0',
        },
        {
          id: 'drone_strike',
          slot: 'strike',
          label: 'FPV Swarm',
          shortDesc: 'Fast precision kamikaze drone pair on target',
          targeted: true,
          cooldownSec: 9,
          radius: 58,
          accent: '#FFE08E',
        },
        {
          id: 'rocket_salvo',
          slot: 'salvo',
          label: 'MLRS Salvo',
          shortDesc: 'Guided rocket strike saturates intersection',
          targeted: true,
          cooldownSec: 12,
          radius: 92,
          accent: '#FF8C59',
        },
        {
          id: 'backup_qrf',
          slot: 'backup',
          label: 'Reserve Squad',
          shortDesc: 'Fresh rifle team arrives from friendly edge',
          targeted: false,
          cooldownSec: 16,
          radius: 0,
          accent: '#6FB8F0',
        },
      ];

    case 'conventional_air':
    default:
      // USA / Israel / France / UK / Russia / China / Turkey / Egypt / Saudi etc.
      return [
        {
          id: 'smoke',
          slot: 'smoke',
          label: 'Smoke Screen',
          shortDesc: 'Deploys smoke canisters blocking LOS',
          targeted: true,
          cooldownSec: 10,
          radius: 68,
          accent: '#CBD6D0',
        },
        {
          id: 'airstrike',
          slot: 'strike',
          label: 'CAS Airstrike',
          shortDesc: 'Jet flyby dropping precision bunker-busters',
          targeted: true,
          cooldownSec: 16,
          radius: 76,
          accent: '#FFE08E',
        },
        {
          id: 'artillery',
          slot: 'salvo',
          label: '155mm Barrage',
          shortDesc: 'Heavy off-map howitzer barrage breaches walls',
          targeted: true,
          cooldownSec: 12,
          radius: 92,
          accent: '#FF8C59',
        },
        {
          id: 'backup_qrf',
          slot: 'backup',
          label: 'QRF Squad',
          shortDesc: 'Rapid reaction rifle squad enters battle',
          targeted: false,
          cooldownSec: 17,
          radius: 0,
          accent: '#6FB8F0',
        },
      ];
  }
}

export function getDoctrineBadgeLabel(doc: BattleDoctrine): string {
  switch (doc) {
    case 'resistance_guerrilla':
      return 'ARMED GROUP · GUERRILLA TACTICS';
    case 'hybrid_proxy':
      return 'HYBRID FORCE · ROCKETS & DRONES';
    case 'drone_regional':
      return 'REGIONAL ARMY · DRONE & MLRS';
    default:
      return 'STATE ARMY · COMBINED ARMS & AIR';
  }
}
