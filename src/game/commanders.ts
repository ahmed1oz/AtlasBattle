import { FactionId } from './types';
import { ASSET_URLS, PortraitKey } from './assets';
import { FACTIONS } from './factions';

export interface CommanderProfile {
  factionId: FactionId;
  name: string;
  rank: string;
  trait: string;
  traitBonus: string;
  portraitKey: PortraitKey;
  portraitUrl: string;
  motto: string;
  quips: {
    engage: string;
    prep: string;
    ambush: string;
    ied: string;
    moraleBreak: string;
    victory: string;
    retreat: string;
  };
}

const GUERRILLA_QUIPS = {
  engage: 'Hold your fire. Let them walk into the narrow streets.',
  prep: 'Plant the charges on the crossroads. Link the tunnels before dawn.',
  ambush: 'Now! Strike from the rooftops — hit the lead armor first!',
  ied: 'Charge detonated! Watch their convoy scatter!',
  moraleBreak: 'Their nerve is breaking! Press the volley, then melt away!',
  victory: 'We bled them dry and vanished into the rubble.',
  retreat: 'Into the tunnels! We fight again on ground of our choosing.',
};

const HYBRID_QUIPS = {
  engage: 'Rocket teams locked. Drones aloft. Wait for my word.',
  prep: 'Conceal the ATGM cells behind concrete. Keep our exits open.',
  ambush: 'Ambush sprung — punish every vehicle on the avenue!',
  ied: 'Direct hit! Armor disabled in the choke point!',
  moraleBreak: 'They are wavering! Keep the rockets coming!',
  victory: 'The sector holds. Their column paid the price.',
  retreat: 'Disengage clean. Preserve the cells for the next push.',
};

const CONVENTIONAL_QUIPS = {
  engage: 'Maintain spacing. Suppress every window before advancing.',
  prep: 'Check sectors of fire. Watch the intersections for buried charges.',
  ambush: 'Contact! Return heavy fire and flank the rooftops!',
  ied: 'IED blast! Check casualties and secure the street!',
  moraleBreak: 'Hostile resistance collapsing — push through the objective!',
  victory: 'Sector cleared and secured. Consolidate positions.',
  retreat: 'We are taking too much fire — fall back and regroup!',
};

function makeCommander(
  factionId: FactionId,
  name: string,
  rank: string,
  trait: string,
  traitBonus: string,
  portraitKey: PortraitKey,
  motto: string,
  style: 'guerrilla' | 'hybrid' | 'conventional'
): CommanderProfile {
  return {
    factionId,
    name,
    rank,
    trait,
    traitBonus,
    portraitKey,
    portraitUrl: ASSET_URLS[portraitKey],
    motto,
    quips:
      style === 'guerrilla'
        ? GUERRILLA_QUIPS
        : style === 'hybrid'
          ? HYBRID_QUIPS
          : CONVENTIONAL_QUIPS,
  };
}

export const COMMANDERS: Record<FactionId, CommanderProfile> = {
  usa: makeCommander('usa', 'Gen. Marcus Hale', 'Joint Task Force Cmdr', 'Combined Arms', 'Air & precision artillery', 'cmdr_western', 'Speed, mass, overmatch.', 'conventional'),
  gbr: makeCommander('gbr', 'Brig. Arthur Bennett', 'Field Group Cmdr', 'Disciplined Fire', 'Steady morale under fire', 'cmdr_western', 'Who dares, wins.', 'conventional'),
  fra: makeCommander('fra', 'Gen. Laurent Moreau', 'Expeditionary Cmdr', 'Rapid Maneuver', 'Fast urban flanking', 'cmdr_western', 'Strike before they dig in.', 'conventional'),
  ukr: makeCommander('ukr', 'Gen. Oleksandr Savchenko', 'Theater Cmdr', 'Drone Tactician', 'FPV & MLRS synergy', 'cmdr_eastern', 'Every street has eyes in the sky.', 'conventional'),
  rus: makeCommander('rus', 'Gen. Viktor Orlov', 'Army Group Cmdr', 'Deep Barrage', 'Heavy artillery shock', 'cmdr_eastern', 'Break the wall with steel.', 'conventional'),
  dpr: makeCommander('dpr', 'Cmdr. Sergei Volkov', 'Militia Corps Cmdr', 'Shock Assault', 'Stubborn close-quarters grit', 'cmdr_eastern', 'Hold the line to the last block.', 'hybrid'),
  chn: makeCommander('chn', 'Gen. Wei Zhen', 'Strategic Theater Cmdr', 'Systems Warfare', 'EW & missile coordination', 'cmdr_pacific', 'Win before the first shot.', 'conventional'),
  twn: makeCommander('twn', 'Gen. Chen Po-Han', 'Island Defense Cmdr', 'Porcupine Defense', 'Anti-armor coastal ambush', 'cmdr_pacific', 'Make every crossing costly.', 'conventional'),
  isr: makeCommander('isr', 'Col. Avi Mizrahi', 'Brigade Cmdr', 'Breach & Armor', 'High armor durability & CAS', 'cmdr_mideast_army', 'Armor moves with eyes aloft.', 'conventional'),
  irn: makeCommander('irn', 'Gen. Reza Karimi', 'Operations Cmdr', 'Asymmetric Volley', 'Drone & rocket saturation', 'cmdr_hybrid', 'Endurance outlasts superior metal.', 'hybrid'),
  tur: makeCommander('tur', 'Gen. Kemal Demir', 'Corps Cmdr', 'UAV Overhaul', 'Tactical drone recon', 'cmdr_mideast_army', 'See first, strike sharp.', 'conventional'),
  sau: makeCommander('sau', 'Gen. Faisal Al-Harbi', 'Coalition Cmdr', 'Air Supremacy', 'Heavy air support', 'cmdr_mideast_army', 'Command the skies above the dune.', 'conventional'),
  egy: makeCommander('egy', 'Gen. Tarek Mansour', 'Field Army Cmdr', 'Heavy Line', 'Strong defensive cohesion', 'cmdr_mideast_army', 'Iron discipline holds the crossing.', 'conventional'),
  syr: makeCommander('syr', 'Col. Bassam Haddad', 'Division Cmdr', 'Urban Attrition', 'Tough ruined-city defense', 'cmdr_mideast_army', 'Every courtyard is a fortress.', 'conventional'),
  irq: makeCommander('irq', 'Gen. Haidar Al-Jubouri', 'Counter-Terror Cmdr', 'House-to-House', 'CQB clearing veterans', 'cmdr_mideast_army', 'Block by block, street by street.', 'conventional'),
  aze: makeCommander('aze', 'Gen. Ilham Rzayev', 'Operational Cmdr', 'Precision Strike', 'Loitering munition mastery', 'cmdr_eastern', 'High ground belongs to drones.', 'conventional'),
  ven: makeCommander('ven', 'Gen. Carlos Mendoza', 'Regional Cmdr', 'Jungle Shield', 'Defensive terrain bonus', 'cmdr_mideast_army', 'Defend every pass and valley.', 'conventional'),
  col: makeCommander('col', 'Gen. Mateo Vargas', 'Strike Force Cmdr', 'Mobile Counter', 'Fast helicopter mobility', 'cmdr_western', 'Hunt fast, hold high.', 'conventional'),
  guy: makeCommander('guy', 'Col. David Persaud', 'Border Cmdr', 'Interior Lines', 'Rapid ambush redeployment', 'cmdr_western', 'Know every river and bend.', 'conventional'),
  mli: makeCommander('mli', 'Col. Amadou Traore', 'Sector Cmdr', 'Desert Patrol', 'Sahel convoy escort', 'cmdr_mideast_army', 'Endure the heat and dust.', 'conventional'),
  ner: makeCommander('ner', 'Col. Moussa Issaka', 'Field Cmdr', 'Garrison Guard', 'Hardened checkpoints', 'cmdr_mideast_army', 'Hold the supply crossroads.', 'conventional'),
  bfa: makeCommander('bfa', 'Capt. Ibrahim Ouedraogo', 'Strike Cmdr', 'Aggressive Raid', 'Bold counter-attacks', 'cmdr_hybrid', 'Never wait behind the wire.', 'hybrid'),
  sdn: makeCommander('sdn', 'Gen. Yasser Al-Amin', 'Joint Cmdr', 'Heavy Fire', 'Artillery & armor focus', 'cmdr_mideast_army', 'Break their bridgehead.', 'conventional'),
  hmas: makeCommander('hmas', 'Abu Tariq', 'Urban Cell Cmdr', 'Tunnel Ghost', 'Stealth houses, IEDs & tunnels', 'cmdr_guerrilla', 'Strike from below, vanish before dawn.', 'guerrilla'),
  hzb: makeCommander('hzb', 'Hajj Rami', 'Sector Resistance Cmdr', 'ATGM Ambush', 'Hidden rockets & tank hunters', 'cmdr_hybrid', 'Every ridge hides a launch tube.', 'hybrid'),
  hth: makeCommander('hth', 'Abu Nasser', 'Highland Field Cmdr', 'Mountain Raider', 'Ambush & kamikaze drones', 'cmdr_hybrid', 'Stone walls defeat iron columns.', 'hybrid'),
  jnim: makeCommander('jnim', 'Abu Salih', 'Mobile Emir', 'Hit & Fade', 'Road IEDs & fast technicals', 'cmdr_guerrilla', 'Bleed the convoy, leave the sand.', 'guerrilla'),
  isis: makeCommander('isis', 'Abu Bakr Al-Najdi', 'Cell Leader', 'Fanatic Resolve', 'Brutal ambush & IED traps', 'cmdr_guerrilla', 'Hold nothing; break their will.', 'guerrilla'),
  rsf: makeCommander('rsf', 'Cmdr. Khalid Dagalo', 'Flying Column Cmdr', 'Technical Swarm', 'Fast flanking pickup trucks', 'cmdr_hybrid', 'Speed turns flanks into traps.', 'hybrid'),
  hts: makeCommander('hts', 'Abu Omar Al-Idlibi', 'Shock Cmdr', 'Urban Sappers', 'House infiltration & tunnels', 'cmdr_guerrilla', 'Turn their own streets against them.', 'guerrilla'),
};

export function getCommander(factionId: FactionId): CommanderProfile {
  return COMMANDERS[factionId] ?? makeCommander(
    factionId,
    FACTIONS[factionId]?.shortName ?? 'Field Commander',
    'Commander',
    'Tactician',
    'Balanced tactics',
    FACTIONS[factionId]?.isNonState ? 'cmdr_guerrilla' : 'cmdr_western',
    'Hold the line.',
    FACTIONS[factionId]?.isNonState ? 'guerrilla' : 'conventional'
  );
}
