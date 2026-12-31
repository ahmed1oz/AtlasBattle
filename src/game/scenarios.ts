import {
  ActiveConflictInfo,
  ChokepointState,
  DiplomacyRelation,
  FactionId,
  FactionState,
  GameState,
  HexCell,
  LogEntry,
  TreatyStatus,
  TurnCadence,
  Unit,
  YearBookmark,
  TheaterId,
} from './types';
import { FACTIONS, FACTION_LIST } from './factions';
import { WEAPONS } from './weapons';
import { buildBaseTheaterHexes, hexId, lonLatToAxial, THEATERS } from './theaters';

export function pairKey(a: FactionId, b: FactionId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function getYearBookmark(year: number): YearBookmark {
  const conflicts: ActiveConflictInfo[] = [];
  let headline = '';
  let summary = '';
  let oilPriceBase = 76;

  // Russia - Ukraine phase
  if (year === 2014) {
    headline = 'Crimea Annexation, Donbas War & ISIS Surge';
    summary = 'Russian forces seize Crimea while separatists carve out Donetsk and Luhansk. Simultaneously, ISIS sweeps Mosul and Raqqa, Israel launches Operation Protective Edge in Gaza, and France operates Barkhane in Mali.';
    oilPriceBase = 93;
    conflicts.push({
      id: 'ukr_2014',
      name: 'Donbas ATO & Crimea',
      theaterId: 'ukraine',
      phaseLabel: '2014 · Annexation & Separatist War',
      summary: 'Crimea under Russian control. Ukrainian forces contest DPR/LPR pockets across Donetsk and Luhansk.',
      belligerentsA: ['ukr'],
      belligerentsB: ['dpr', 'rus'],
    });
  } else if (year >= 2015 && year <= 2021) {
    headline = year === 2020 ? 'Karabakh War, Sahel Surge & Global Standoff' : `Minsk Line, Syria War & Regional Realignment (${year})`;
    summary = year === 2020
      ? 'Azerbaijan launches drone-led offensive in Nagorno-Karabakh. The Minsk line stays frozen in Ukraine while Yemen, Syria, and Mali remain locked in multi-sided wars.'
      : 'Static trench war along the Minsk contact line in Donbas while high-intensity campaigns rage in Syria, Iraq, Yemen, and the Sahel.';
    oilPriceBase = year === 2015 ? 52 : year === 2016 ? 44 : year === 2018 ? 71 : year === 2020 ? 42 : 70;
    conflicts.push({
      id: `ukr_${year}`,
      name: 'Donbas Contact Line',
      theaterId: 'ukraine',
      phaseLabel: `${year} · Minsk Trench Stalemate`,
      summary: 'Heavy positional artillery duels along the Donbas contact line. Crimea garrisoned by Russia.',
      belligerentsA: ['ukr'],
      belligerentsB: ['dpr', 'rus'],
    });
  } else if (year === 2022) {
    headline = 'Full-Scale Ukraine Invasion & Global Shockwaves';
    summary = 'Russia opens a multi-axis invasion of Ukraine spanning Kyiv, Kharkiv, Donbas, and Kherson. Western arms and HIMARS arrive while Mali pivots away from France toward Russian contractors.';
    oilPriceBase = 99;
    conflicts.push({
      id: 'ukr_2022',
      name: 'Russia–Ukraine War',
      theaterId: 'ukraine',
      phaseLabel: '2022 · Invasion & Counteroffensives',
      summary: 'High-maneuver warfare across northern, eastern, and southern Ukraine. Mariupol, Melitopol, and Kherson contested.',
      belligerentsA: ['ukr'],
      belligerentsB: ['rus', 'dpr'],
    });
  } else if (year === 2023) {
    headline = 'Attrition in Ukraine, Oct 7 Gaza War & Sudan Erupts';
    summary = 'Ukraine faces fortified Russian lines after Bakhmut while Hamas attacks spark full-scale war in Gaza. Sudan collapses into SAF vs RSF warfare and Venezuela intensifies the Essequibo dispute.';
    oilPriceBase = 82;
    conflicts.push({
      id: 'ukr_2023',
      name: 'Russia–Ukraine War',
      theaterId: 'ukraine',
      phaseLabel: '2023 · Bakhmut & Zaporizhzhia Line',
      summary: 'Russian Surovikin fortifications span Zaporizhzhia and Donbas as Ukraine probes southern axes and defends Kupiansk.',
      belligerentsA: ['ukr'],
      belligerentsB: ['rus'],
    });
  } else if (year === 2024) {
    headline = 'Kursk Salient, Lebanon War & Assad Falls';
    summary = 'Russia pushes past Avdiivka while Ukraine crosses into Kursk. Israel expands from Gaza into southern Lebanon against Hezbollah, HTS marches on Aleppo and Damascus, and the Sahel forms AES.';
    oilPriceBase = 80;
    conflicts.push({
      id: 'ukr_2024',
      name: 'Russia–Ukraine War',
      theaterId: 'ukraine',
      phaseLabel: '2024 · Avdiivka & Kursk Incursion',
      summary: 'Drone-saturated attrition in Donetsk paired with Ukrainian cross-border operations inside Russia’s Kursk Oblast.',
      belligerentsA: ['ukr'],
      belligerentsB: ['rus'],
    });
  } else if (year === 2025) {
    headline = 'Donbas Grinding Attrition & Twelve-Day Iran War';
    summary = 'Russian forces grind forward in Donetsk while drone warfare dominates. In June 2025, Israel and Iran clash in the Twelve-Day War; the Sahel expands AES operations and US pressure builds on Caracas.';
    oilPriceBase = 88;
    conflicts.push({
      id: 'ukr_2025',
      name: 'Russia–Ukraine War',
      theaterId: 'ukraine',
      phaseLabel: '2025 · Pokrovsk & Attrition Phase',
      summary: 'Slow, costly Russian momentum in eastern Donetsk countered by fortified belts, FPV swarms, and long-range refinery strikes.',
      belligerentsA: ['ukr'],
      belligerentsB: ['rus'],
    });
  } else {
    headline = '2026 Iran War, Hormuz Crisis & Ukraine Stalemate';
    summary = 'Direct US–Israeli strikes ignite the 2026 Iran War and disrupt the Strait of Hormuz. In Ukraine, Russian advance stalls along the Fortress Belt as deep-strike drone campaigns escalate. US naval forces pressure Venezuela.';
    oilPriceBase = 114;
    conflicts.push({
      id: 'ukr_2026',
      name: 'Russia–Ukraine War',
      theaterId: 'ukraine',
      phaseLabel: '2026 · Stalemate & Deep Strikes',
      summary: 'Dynamic stalemate along a 1,000km drone kill-zone. Ukrainian local counter-ops reclaim pockets while both sides target energy grids.',
      belligerentsA: ['ukr'],
      belligerentsB: ['rus'],
    });
  }

  // Dedicated Gaza Strip theater (Israel vs Hamas ONLY)
  if (year === 2014 || year >= 2023) {
    conflicts.push({
      id: `gaza_${year}`,
      name: 'Gaza Strip War',
      theaterId: 'gaza',
      phaseLabel:
        year === 2014
          ? '2014 · Protective Edge'
          : year === 2023
            ? '2023 · Oct 7 & Gaza Campaign'
            : year === 2024
              ? '2024 · Rafah & Northern Siege'
              : year === 2025
                ? '2025 · Attritional Stalemate'
                : '2026 · Contested Enclave',
      summary: 'Focused urban warfare across Beit Hanoun, Jabalia, Gaza City, Khan Younis, and Rafah between Israeli and Hamas forces.',
      belligerentsA: ['isr'],
      belligerentsB: ['hmas'],
    });
  }

  // Lebanon & Northern Levant
  if (year >= 2024) {
    conflicts.push({
      id: `levant_${year}`,
      name: 'Lebanon / Litani Front',
      theaterId: 'levant',
      phaseLabel: year === 2024 ? '2024 · Litani Incursion' : `${year} · Northern Escalation`,
      summary: 'Israeli and Hezbollah forces exchange precision strikes, rockets, and ground maneuvers across southern Lebanon.',
      belligerentsA: ['isr'],
      belligerentsB: ['hzb'],
    });
  }

  // Iran / Persian Gulf
  if (year >= 2024) {
    conflicts.push({
      id: `iran_${year}`,
      name: year === 2024 ? 'Iran–Israel Shadow & Missile War' : year === 2025 ? 'Twelve-Day War (Iran–Israel)' : '2026 Iran War & Hormuz Crisis',
      theaterId: 'iran_gulf',
      phaseLabel:
        year === 2024
          ? '2024 · Direct Salvo Exchanges'
          : year === 2025
            ? '2025 · June Twelve-Day War'
            : '2026 · Joint Air Campaign & Blockade',
      summary:
        year === 2026
          ? 'Full-scale US–Israel–Iran conflict across Persian Gulf airbases, nuclear sites, and the disrupted Strait of Hormuz.'
          : 'Long-range ballistic missile, cruise missile, and air defense duel spanning Iran, Iraq, and Israel.',
      belligerentsA: year === 2026 ? ['usa', 'isr', 'sau'] : ['isr', 'usa'],
      belligerentsB: ['irn', 'hth'],
    });
  } else if (year >= 2019) {
    conflicts.push({
      id: `gulf_${year}`,
      name: 'Persian Gulf Tanker Tensions',
      theaterId: 'iran_gulf',
      phaseLabel: `${year} · Maritime Gray-Zone`,
      summary: 'IRGC fast attack craft and air defenses face US 5th Fleet and Gulf airbases along the Strait of Hormuz.',
      belligerentsA: ['usa', 'sau'],
      belligerentsB: ['irn'],
    });
  }

  // Sahel / Mali
  conflicts.push({
    id: `sahel_${year}`,
    name: 'Sahel & Mali Insurgency',
    theaterId: 'sahel',
    phaseLabel:
      year <= 2021
        ? `${year} · Operation Barkhane`
        : year <= 2023
          ? `${year} · Junta Pivot & Withdrawal`
          : `${year} · AES & Africa Corps vs JNIM`,
    summary:
      year <= 2021
        ? 'French Barkhane forces support Mali, Niger, and Burkina Faso against expanding jihadist raids.'
        : 'Alliance of Sahel States coordinates with Russian Africa Corps against JNIM and ISGS insurgents across the Liptako tri-border.',
    belligerentsA: year <= 2021 ? ['fra', 'mli', 'ner', 'bfa'] : ['mli', 'ner', 'bfa', 'rus'],
    belligerentsB: ['jnim', 'isis'],
  });

  // Venezuela & Caribbean
  if (year >= 2019) {
    conflicts.push({
      id: `ven_${year}`,
      name: year >= 2025 ? 'Venezuela Naval Standoff' : year >= 2023 ? 'Essequibo & Caracas Crisis' : 'Venezuela Frontier Standoff',
      theaterId: 'venezuela',
      phaseLabel:
        year >= 2025
          ? `${year} · Caribbean Interdiction & Pressure`
          : year >= 2023
            ? `${year} · Essequibo Mobilization`
            : `${year} · Border Deterrence`,
      summary:
        year >= 2025
          ? 'US carrier and destroyer deployments pressure Caracas in the southern Caribbean while Guyana guards offshore oil.'
          : 'Military buildup along the Guyana–Essequibo and Colombia borders amid sanctions and regional oil stakes.',
      belligerentsA: year >= 2025 ? ['usa', 'guy', 'col'] : ['guy', 'col'],
      belligerentsB: ['ven'],
    });
  }

  // Syria / Iraq
  if (year <= 2018 || year >= 2024) {
    conflicts.push({
      id: `syria_${year}`,
      name: year <= 2018 ? 'Syria & ISIS Campaign' : 'Syrian Transition Offensive',
      theaterId: 'syria_iraq',
      phaseLabel: year <= 2018 ? `${year} · Anti-ISIS & Aleppo` : `${year} · HTS Offensive & Collapse`,
      summary:
        year <= 2018
          ? 'Coalition, Iraq, Syria, and Russia converge on ISIS strongholds across Mosul, Raqqa, and Deir ez-Zor.'
          : 'Opposition forces sweep south from Idlib toward Aleppo, Homs, and Damascus as regional powers reposition.',
      belligerentsA: year <= 2018 ? ['irq', 'usa', 'syr', 'rus'] : ['hts', 'tur'],
      belligerentsB: year <= 2018 ? ['isis', 'hts'] : ['syr', 'irn'],
    });
  }

  // Sudan / Yemen / Red Sea
  conflicts.push({
    id: `redsea_${year}`,
    name: year >= 2023 ? 'Sudan Civil War & Red Sea Crisis' : 'Yemen & Red Sea Conflict',
    theaterId: 'red_sea_sudan',
    phaseLabel: year >= 2023 ? `${year} · SAF–RSF & Bab al-Mandeb` : `${year} · Yemen Coalition War`,
    summary:
      year >= 2023
        ? 'SAF and RSF battle across Khartoum and Darfur while Houthi anti-ship strikes contest Bab al-Mandeb transit.'
        : 'Saudi-led air and ground operations confront Houthi forces across Yemen and the Red Sea coast.',
    belligerentsA: year >= 2023 ? ['sdn', 'usa', 'gbr'] : ['sau', 'usa'],
    belligerentsB: year >= 2023 ? ['rsf', 'hth'] : ['hth'],
  });

  // Caucasus 2020 & 2023
  if (year === 2020 || year === 2023) {
    conflicts.push({
      id: `caucasus_${year}`,
      name: 'Nagorno-Karabakh Flashpoint',
      theaterId: 'caucasus',
      phaseLabel: year === 2020 ? '2020 · 44-Day Drone War' : '2023 · Final Offensive',
      summary: 'Azerbaijan leverages Bayraktar TB2s and loitering munitions across mountainous Karabakh lines.',
      belligerentsA: ['aze'],
      belligerentsB: ['rus'],
    });
  }

  // Taiwan Strait deterrence
  if (year >= 2022) {
    conflicts.push({
      id: `taiwan_${year}`,
      name: 'Taiwan Strait Deterrence',
      theaterId: 'taiwan',
      phaseLabel: `${year} · Air-Sea ADIZ Pressure`,
      summary: 'PLA naval and air exercises test Taiwan coastal defenses and US carrier deterrence across the First Island Chain.',
      belligerentsA: ['twn', 'usa'],
      belligerentsB: ['chn'],
    });
  }

  return {
    year,
    headline,
    summary,
    oilPriceBase,
    conflicts,
  };
}

function setAreaController(
  hexes: Record<string, HexCell>,
  theaterId: TheaterId,
  predicate: (h: HexCell) => boolean,
  controller: FactionId
): void {
  for (const key in hexes) {
    const h = hexes[key];
    if (h.theaterId !== theaterId || h.terrain === 'water') continue;
    if (predicate(h)) {
      h.controller = controller;
    }
  }
}

function spawnUnit(
  units: Unit[],
  hexes: Record<string, HexCell>,
  theaterId: TheaterId,
  lon: number,
  lat: number,
  factionId: FactionId,
  weaponId: string,
  name: string,
  opts?: { strength?: number; entrenchment?: number; morale?: number; proxyTag?: string }
): void {
  const theater = THEATERS[theaterId];
  const weapon = WEAPONS[weaponId];
  if (!theater || !weapon) return;
  const [aq, ar] = lonLatToAxial(theater, lon, lat);
  let targetHex: HexCell | undefined = hexes[hexId(theaterId, aq, ar)];

  const isValidTerrain = (h: HexCell) => {
    if (weapon.naval) return h.terrain === 'water';
    if (weapon.airborne) return true;
    return h.terrain !== 'water';
  };

  if (!targetHex || !isValidTerrain(targetHex) || units.some((u) => u.theaterId === theaterId && u.q === targetHex!.q && u.r === targetHex!.r)) {
    // find closest free compatible hex
    let best: HexCell | undefined;
    let bestDist = Infinity;
    for (const k in hexes) {
      const h = hexes[k];
      if (h.theaterId !== theaterId) continue;
      if (!isValidTerrain(h)) continue;
      if (units.some((u) => u.theaterId === theaterId && u.q === h.q && u.r === h.r)) continue;
      const d = Math.hypot(h.lon - lon, h.lat - lat);
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    targetHex = best;
  }

  if (!targetHex) return;
  // Sync hex controller if land unit spawns on non-allied hex inside its scenario line
  if (!weapon.naval && !weapon.airborne && targetHex.terrain !== 'water' && !targetHex.controller) {
    targetHex.controller = factionId;
  }

  units.push({
    id: `${factionId}_${theaterId}_${weaponId}_${units.length + 1}`,
    name,
    factionId,
    weaponId,
    theaterId,
    q: targetHex.q,
    r: targetHex.r,
    lon,
    lat,
    heading: factionId === 'isr' || factionId === 'rus' || factionId === 'chn' ? Math.PI : 0,
    strength: opts?.strength ?? 100,
    morale: opts?.morale ?? 88,
    supply: 92,
    entrenchment: opts?.entrenchment ?? 0,
    moveLeft: weapon.move,
    maxMove: weapon.move,
    ammo: 100,
    fuel: 100,
    hasAttacked: false,
    experience: 65,
    isVolunteerOrProxy: Boolean(opts?.proxyTag),
    proxyTag: opts?.proxyTag,
  });
}

function setRelation(
  relations: Record<string, DiplomacyRelation>,
  a: FactionId,
  b: FactionId,
  status: TreatyStatus,
  score: number,
  sanctions = false,
  aidActive = false,
  proxyFunded = false
): void {
  relations[pairKey(a, b)] = {
    status,
    score,
    sanctions,
    aidActive,
    proxyFunded,
    embargo: sanctions,
  };
}

export function createInitialGameState(
  startYear: number,
  playerFactionId: FactionId,
  cadence: TurnCadence = 'biweekly',
  difficulty: 'standard' | 'hard' | 'realism' = 'standard'
): GameState {
  const year = Math.max(2014, Math.min(2026, Math.round(startYear)));
  const bookmark = getYearBookmark(year);
  const hexes = buildBaseTheaterHexes();
  const units: Unit[] = [];

  // =========================================================================
  // 1. APPLY HISTORICAL FRONT-LINE HEX CONTROL BY YEAR (2014–2026)
  // =========================================================================

  // --- UKRAINE ---
  if (year === 2014 || (year >= 2015 && year <= 2021)) {
    // Crimea under Russia
    setAreaController(hexes, 'ukraine', (h) => h.lat < 46.1 && h.lon > 32.3 && h.lon < 36.8, 'rus');
    // Donbas separatist pocket
    setAreaController(
      hexes,
      'ukraine',
      (h) => h.lon > 37.65 && h.lon < 40.1 && h.lat > 47.0 && h.lat < 48.78 && h.originalCountry === 'Ukraine',
      'dpr'
    );
  } else if (year === 2022) {
    // Peak/late-2022 line: Crimea + Azov coast + Kherson south + Donbas + parts of Kharkiv/North border
    setAreaController(
      hexes,
      'ukraine',
      (h) =>
        (h.originalCountry === 'Ukraine' && h.lon > 37.55) ||
        (h.originalCountry === 'Ukraine' && h.lat < 46.85 && h.lon > 32.4) ||
        (h.originalCountry === 'Ukraine' && h.lat < 47.35 && h.lon > 34.4) ||
        (h.originalCountry === 'Ukraine' && h.lat > 50.85 && h.lon < 31.8),
      'rus'
    );
    setAreaController(hexes, 'ukraine', (h) => h.originalCountry === 'Ukraine' && h.lon > 37.75 && h.lat > 47.8 && h.lat < 48.65, 'dpr');
  } else if (year === 2023) {
    // Post-Kharkiv/Kherson counteroffensive: Surovikin line east of Dnipro + Donbas + Crimea
    setAreaController(
      hexes,
      'ukraine',
      (h) =>
        (h.originalCountry === 'Ukraine' && h.lat < 46.1 && h.lon > 32.3) ||
        (h.originalCountry === 'Ukraine' && h.lon > 37.75 && h.lat < 49.4) ||
        (h.originalCountry === 'Ukraine' && h.lat < 47.35 && h.lon > 34.6) ||
        (h.originalCountry === 'Ukraine' && h.lat < 46.8 && h.lon > 32.7),
      'rus'
    );
  } else if (year === 2024) {
    // Russian Donetsk push (Avdiivka/Selydove) + Ukrainian Kursk incursion!
    setAreaController(
      hexes,
      'ukraine',
      (h) =>
        (h.originalCountry === 'Ukraine' && h.lat < 46.1 && h.lon > 32.3) ||
        (h.originalCountry === 'Ukraine' && h.lon > 37.45 && h.lat < 49.45) ||
        (h.originalCountry === 'Ukraine' && h.lat < 47.4 && h.lon > 34.6) ||
        (h.originalCountry === 'Ukraine' && h.lat < 46.8 && h.lon > 32.7),
      'rus'
    );
    setAreaController(
      hexes,
      'ukraine',
      (h) => h.originalCountry === 'Russia' && h.lon > 34.8 && h.lon < 36.0 && h.lat > 51.05 && h.lat < 51.65,
      'ukr'
    );
  } else if (year === 2025) {
    // 2025: Russian gains near Pokrovsk/Vuhledar; smaller Kursk remnant
    setAreaController(
      hexes,
      'ukraine',
      (h) =>
        (h.originalCountry === 'Ukraine' && h.lat < 46.1 && h.lon > 32.3) ||
        (h.originalCountry === 'Ukraine' && h.lon > 37.15 && h.lat < 49.5) ||
        (h.originalCountry === 'Ukraine' && h.lat < 47.48 && h.lon > 34.6) ||
        (h.originalCountry === 'Ukraine' && h.lat < 46.8 && h.lon > 32.7),
      'rus'
    );
  } else {
    // 2026: Fortress Belt holds firm, localized Ukrainian gains south/east
    setAreaController(
      hexes,
      'ukraine',
      (h) =>
        (h.originalCountry === 'Ukraine' && h.lat < 46.1 && h.lon > 32.3) ||
        (h.originalCountry === 'Ukraine' && h.lon > 37.35 && h.lat < 49.35) ||
        (h.originalCountry === 'Ukraine' && h.lat < 47.4 && h.lon > 34.8) ||
        (h.originalCountry === 'Ukraine' && h.lat < 46.8 && h.lon > 32.9),
      'rus'
    );
  }

  // --- LEVANT (Gaza & Lebanon) ---
  setAreaController(hexes, 'levant', (h) => h.lat >= 31.2 && h.lat <= 31.65 && h.lon >= 34.15 && h.lon <= 34.58, 'hmas');
  setAreaController(hexes, 'levant', (h) => h.originalCountry === 'Lebanon' && h.lat < 34.2, 'hzb');
  if (year === 2024 || year === 2026) {
    // Southern Lebanon Litani incursion zone
    setAreaController(hexes, 'levant', (h) => h.originalCountry === 'Lebanon' && h.lat < 33.28 && h.lon > 35.1 && h.lon < 35.7, 'isr');
  }
  if (year >= 2024) {
    setAreaController(hexes, 'levant', (h) => h.label === 'Rafah' || h.label === 'Khan Younis', 'isr');
  }

  // --- DEDICATED GAZA STRIP THEATER (ONLY ISR vs HMAS) ---
  spawnUnit(units, hexes, 'gaza', 34.472, 31.505, 'hmas', 'guerrilla_cell', 'Gaza City Brig', { entrenchment: 3 });
  spawnUnit(units, hexes, 'gaza', 34.492, 31.531, 'hmas', 'atgm_team', 'Jabalia ATGM Cell', { entrenchment: 3 });
  spawnUnit(units, hexes, 'gaza', 34.534, 31.538, 'hmas', 'guerrilla_cell', 'Beit Hanoun Squad', { entrenchment: 2 });
  spawnUnit(units, hexes, 'gaza', 34.396, 31.452, 'hmas', 'qassam_rocket', 'Nuseirat Rocket Unit', { entrenchment: 2 });
  spawnUnit(units, hexes, 'gaza', 34.355, 31.418, 'hmas', 'guerrilla_cell', 'Central Camps Brig', { entrenchment: 2 });
  spawnUnit(units, hexes, 'gaza', 34.308, 31.348, 'hmas', 'atgm_team', 'Khan Younis Brig', { entrenchment: 3 });
  spawnUnit(units, hexes, 'gaza', 34.258, 31.292, 'hmas', 'guerrilla_cell', 'Rafah Brigade', { entrenchment: 2 });
  if (year >= 2023) {
    spawnUnit(units, hexes, 'gaza', 34.426, 31.482, 'hmas', 'fpv_swarm', 'Tactical Drone Cell');
  }

  spawnUnit(units, hexes, 'gaza', 34.585, 31.560, 'isr', 'merkava4', '162nd Armor (North)');
  spawnUnit(units, hexes, 'gaza', 34.602, 31.520, 'isr', 'namer', 'Givati Mech Bde');
  spawnUnit(units, hexes, 'gaza', 34.572, 31.430, 'isr', 'm109_doher', 'Southern Arty Bty');
  spawnUnit(units, hexes, 'gaza', 34.530, 31.385, 'isr', 'merkava4', '36th Armor Div');
  spawnUnit(units, hexes, 'gaza', 34.455, 31.318, 'isr', 'namer', '98th Paratroop TF');
  spawnUnit(units, hexes, 'gaza', 34.335, 31.235, 'isr', 'sof_unit', 'Philadelphi SOF');
  spawnUnit(units, hexes, 'gaza', 34.578, 31.652, 'isr', 'iron_dome', 'Ashkelon Iron Dome');
  spawnUnit(units, hexes, 'gaza', 34.660, 31.495, 'isr', 'apache', 'AH-64 Apache Flt');
  if (year >= 2018) {
    spawnUnit(units, hexes, 'gaza', 34.640, 31.610, 'isr', 'f35i', 'F-35I Air Support');
  }

  // --- SAHEL / MALI ---
  setAreaController(hexes, 'sahel', (h) => h.lon > 0.2 && h.lon < 3.6 && h.lat > 17.1 && h.lat < 19.6, 'jnim');
  setAreaController(hexes, 'sahel', (h) => h.lon > 1.0 && h.lon < 3.4 && h.lat > 14.3 && h.lat < 16.4, 'isis');
  setAreaController(hexes, 'sahel', (h) => h.lon > -2.3 && h.lon < 0.2 && h.lat > 13.7 && h.lat < 15.1, 'jnim');

  // --- SYRIA / IRAQ ---
  if (year <= 2017) {
    // Peak ISIS Caliphate across Raqqa, Deir ez-Zor, Palmyra, Mosul
    setAreaController(hexes, 'syria_iraq', (h) => h.lon > 37.8 && h.lon < 43.4 && h.lat > 33.8 && h.lat < 36.8, 'isis');
    setAreaController(hexes, 'syria_iraq', (h) => h.lon > 35.8 && h.lon < 37.1 && h.lat > 35.4 && h.lat < 36.3, 'hts');
  } else if (year <= 2023) {
    setAreaController(hexes, 'syria_iraq', (h) => h.lon > 36.1 && h.lon < 37.1 && h.lat > 35.5 && h.lat < 36.35, 'hts');
    setAreaController(hexes, 'syria_iraq', (h) => h.lon > 39.2 && h.lon < 41.2 && h.lat > 34.4 && h.lat < 35.3, 'isis');
  } else {
    // 2024–2026: HTS sweep over Aleppo, Homs, Damascus
    setAreaController(hexes, 'syria_iraq', (h) => h.originalCountry === 'Syria' && h.lon > 35.9 && h.lon < 38.0, 'hts');
    setAreaController(hexes, 'syria_iraq', (h) => h.lon > 39.6 && h.lon < 41.2 && h.lat > 34.5 && h.lat < 35.2, 'isis');
  }

  // --- SUDAN / RED SEA ---
  if (year >= 2023) {
    setAreaController(hexes, 'red_sea_sudan', (h) => h.originalCountry === 'Sudan' && h.lon < 33.9 && h.lat < 16.0, 'rsf');
    setAreaController(hexes, 'red_sea_sudan', (h) => h.originalCountry === 'Sudan' && h.lon >= 34.0, 'sdn');
  }
  setAreaController(hexes, 'red_sea_sudan', (h) => h.originalCountry === 'Yemen' && h.lon < 45.1 && h.lat > 13.4, 'hth');
  setAreaController(hexes, 'red_sea_sudan', (h) => h.originalCountry === 'Yemen' && h.lon >= 45.1, 'sau');

  // --- CAUCASUS ---
  if (year <= 2022) {
    setAreaController(hexes, 'caucasus', (h) => h.lon > 46.2 && h.lon < 47.0 && h.lat > 39.4 && h.lat < 40.15, 'rus');
  } else {
    setAreaController(hexes, 'caucasus', (h) => h.lon > 46.2 && h.lon < 47.5 && h.lat > 39.1 && h.lat < 40.3, 'aze');
  }

  // =========================================================================
  // 2. SPAWN REAL-WORLD ORDERS OF BATTLE PER THEATER & YEAR
  // =========================================================================

  // --- UKRAINE ---
  const rusArmor = year >= 2018 ? 't90m' : 't72b3';
  const ukrArmor = year >= 2023 ? 'leopard2a6' : 't64bv';
  spawnUnit(units, hexes, 'ukraine', 30.52, 50.45, 'ukr', year >= 2023 ? 'patriot_pac3' : 'infantry_reg', 'Kyiv Air Shield / 96th');
  spawnUnit(units, hexes, 'ukraine', 36.23, 49.99, 'ukr', 'm2_bradley', '92nd Assault Bde', { entrenchment: 2 });
  spawnUnit(units, hexes, 'ukraine', 37.56, 48.74, 'ukr', ukrArmor, '1st Tank / Fortress', { entrenchment: 3 });
  spawnUnit(units, hexes, 'ukraine', 37.18, 48.28, 'ukr', year >= 2022 ? 'fpv_swarm' : 'infantry_reg', '414th Drone Regt', { entrenchment: 2 });
  spawnUnit(units, hexes, 'ukraine', 35.14, 47.84, 'ukr', year >= 2022 ? 'himars' : 'msta_s', '27th Rocket Bde');
  spawnUnit(units, hexes, 'ukraine', 32.61, 46.63, 'ukr', 'infantry_reg', '35th Marine Bde', { entrenchment: 1 });
  spawnUnit(units, hexes, 'ukraine', 30.72, 46.48, 'ukr', year >= 2024 ? 'f16_am' : 'infantry_reg', 'Odesa Defense Wing');
  if (year >= 2023) {
    spawnUnit(units, hexes, 'ukraine', 34.4, 49.55, 'ukr', 'long_drone', 'GUR Deep-Strike UAV');
  }
  if (year === 2024) {
    spawnUnit(units, hexes, 'ukraine', 35.3, 51.35, 'ukr', 'm2_bradley', '82nd Air Assault (Kursk)');
  }

  // Russian & DPR forces
  if (year <= 2021) {
    spawnUnit(units, hexes, 'ukraine', 37.8, 48.02, 'dpr', 't64bv', '1st Corps (Donetsk)', { entrenchment: 2 });
    spawnUnit(units, hexes, 'ukraine', 39.31, 48.57, 'dpr', 'msta_s', '2nd Corps Arty (Luhansk)', { entrenchment: 2 });
    spawnUnit(units, hexes, 'ukraine', 33.52, 44.61, 'rus', 's400', '31st AD Div (Crimea)', { entrenchment: 2 });
    spawnUnit(units, hexes, 'ukraine', 39.7, 47.23, 'rus', 't72b3', '8th Combined Arms Army');
  } else {
    spawnUnit(units, hexes, 'ukraine', 37.8, 48.02, 'rus', rusArmor, '1st Guards Tank', { entrenchment: 2 });
    spawnUnit(units, hexes, 'ukraine', 38.4, 48.75, 'rus', 'msta_s', '2nd Arty Div', { entrenchment: 2 });
    spawnUnit(units, hexes, 'ukraine', 37.54, 47.09, 'rus', 'bmp3', '8th Guards Army', { entrenchment: 2 });
    spawnUnit(units, hexes, 'ukraine', 35.36, 46.85, 'rus', 'ka52', '58th Army Heli Rgt', { entrenchment: 2 });
    spawnUnit(units, hexes, 'ukraine', 36.59, 50.6, 'rus', 'iskander_m', '448th Iskander Bde');
    spawnUnit(units, hexes, 'ukraine', 33.52, 44.61, 'rus', 's400', 'Sevastopol S-400');
    spawnUnit(units, hexes, 'ukraine', 41.0, 50.1, 'rus', 'shahed_136', 'Geran-2 Launch Wing');
    spawnUnit(units, hexes, 'ukraine', 39.1, 49.1, 'rus', 'krasukha4', 'EW Task Group');
    if (year >= 2022) {
      spawnUnit(units, hexes, 'ukraine', 39.7, 47.23, 'rus', 'su35s', '4th Air Army Wing');
    }
  }

  // --- LEVANT ---
  spawnUnit(units, hexes, 'levant', 34.47, 31.51, 'hmas', 'guerrilla_cell', 'Gaza Brigade', { entrenchment: 3 });
  spawnUnit(units, hexes, 'levant', 34.34, 31.38, 'hmas', 'qassam_rocket', 'Rocket Battalion', { entrenchment: 2 });
  spawnUnit(units, hexes, 'levant', 34.78, 32.08, 'isr', 'iron_dome', 'Iron Dome Bty Central', { entrenchment: 1 });
  spawnUnit(units, hexes, 'levant', 34.99, 32.8, 'isr', year >= 2018 ? 'f35i' : 'f16_am', '116th Adir Sq');
  spawnUnit(units, hexes, 'levant', 34.7, 31.65, 'isr', 'merkava4', '162nd Armored Div');
  spawnUnit(units, hexes, 'levant', 34.9, 31.38, 'isr', 'namer', '36th Mech Div');
  spawnUnit(units, hexes, 'levant', 35.3, 33.0, 'isr', 'm109_doher', 'Northern Arty Bty');
  spawnUnit(units, hexes, 'levant', 35.2, 33.27, 'hzb', 'atgm_team', 'Radwan ATGM Force', { entrenchment: 2 });
  spawnUnit(units, hexes, 'levant', 35.5, 33.89, 'hzb', 'fajr5', 'Southern Rocket Cmd', { entrenchment: 2 });
  spawnUnit(units, hexes, 'levant', 36.21, 34.01, 'hzb', year >= 2022 ? 'shahed_136' : 'guerrilla_cell', 'Bekaa UAV Wing');
  spawnUnit(units, hexes, 'levant', 36.29, 33.51, 'syr', 'pantsir_s1', 'Damascus AD Sector');

  // --- IRAN / PERSIAN GULF ---
  spawnUnit(units, hexes, 'iran_gulf', 51.39, 35.69, 'irn', year >= 2019 ? 'bavar373' : 's400', 'Tehran AD Ring', { entrenchment: 2 });
  spawnUnit(units, hexes, 'iran_gulf', 51.73, 33.72, 'irn', year >= 2023 ? 'fattah1' : 'kheibar', 'IRGC Aerospace Bde', { entrenchment: 3 });
  spawnUnit(units, hexes, 'iran_gulf', 51.67, 32.65, 'irn', 'shahed_136', 'Isfahan Drone Wing');
  spawnUnit(units, hexes, 'iran_gulf', 48.28, 30.35, 'irn', 'karrar', '92nd Armored Div');
  spawnUnit(units, hexes, 'iran_gulf', 56.27, 27.18, 'irn', 'hormuz_fac', 'IRGCN Hormuz Swarm');
  spawnUnit(units, hexes, 'iran_gulf', 50.84, 28.92, 'irn', 'infantry_reg', 'Bushehr Coastal Guard', { entrenchment: 2 });
  spawnUnit(units, hexes, 'iran_gulf', 51.31, 25.12, 'usa', year >= 2018 ? 'f35a' : 'f16_am', 'CENTCOM Air Wing');
  spawnUnit(units, hexes, 'iran_gulf', 54.55, 24.25, 'usa', 'patriot_pac3', 'Gulf Patriot Shield');
  spawnUnit(units, hexes, 'iran_gulf', 55.6, 26.2, 'usa', 'arleigh_burke', '5th Fleet CSG');
  spawnUnit(units, hexes, 'iran_gulf', 46.72, 24.71, 'sau', 'typhoon', 'RSAF Interceptor Wg');
  spawnUnit(units, hexes, 'iran_gulf', 49.68, 25.94, 'sau', 'patriot_pac3', 'Abqaiq AD Bty');
  if (year >= 2025) {
    spawnUnit(units, hexes, 'iran_gulf', 45.2, 32.5, 'isr', 'f35i', 'Long-Range Strike Grp');
  }

  // --- SAHEL / MALI ---
  spawnUnit(units, hexes, 'sahel', -8.0, 12.64, 'mli', 'infantry_reg', 'FAMa 1st Garrison');
  spawnUnit(units, hexes, 'sahel', -0.04, 16.27, 'mli', year >= 2022 ? 'bayraktar_tb2' : 'technical', 'Gao Forward Base');
  if (year <= 2021) {
    spawnUnit(units, hexes, 'sahel', -3.01, 16.77, 'fra', 'vbci', 'Barkhane Task Force');
    spawnUnit(units, hexes, 'sahel', 1.2, 14.0, 'fra', 'mq9_reaper', 'Niamey ISR Det.');
  } else {
    spawnUnit(units, hexes, 'sahel', -0.2, 16.4, 'rus', 'bmp3', 'Africa Corps Det.', { proxyTag: 'Africa Corps' });
    spawnUnit(units, hexes, 'sahel', -3.01, 16.77, 'mli', 'ka52', 'Mali Air Det.');
  }
  spawnUnit(units, hexes, 'sahel', 2.12, 13.51, 'ner', 'infantry_reg', 'FAN Niamey Brig');
  spawnUnit(units, hexes, 'sahel', -1.52, 12.37, 'bfa', year >= 2022 ? 'bayraktar_tb2' : 'infantry_reg', 'Burkina Task Force');
  spawnUnit(units, hexes, 'sahel', 1.41, 18.44, 'jnim', 'guerrilla_cell', 'Adrar Group', { entrenchment: 2 });
  spawnUnit(units, hexes, 'sahel', -1.63, 14.1, 'jnim', 'technical', 'Macina Katiba');
  spawnUnit(units, hexes, 'sahel', 2.4, 15.92, 'isis', 'technical', 'ISGS Liptako Column');

  // --- VENEZUELA / CARIBBEAN / ESSEQUIBO ---
  spawnUnit(units, hexes, 'venezuela', -66.9, 10.48, 'ven', 's400', 'Caracas AD Shield', { entrenchment: 2 });
  spawnUnit(units, hexes, 'venezuela', -71.64, 10.64, 'ven', 'su35s', 'Su-30/35 Interceptor Wg');
  spawnUnit(units, hexes, 'venezuela', -63.55, 8.12, 'ven', 't72b3', 'Orinoco Armor Bde');
  spawnUnit(units, hexes, 'venezuela', -68.01, 10.47, 'ven', 'hormuz_fac', 'Coastal Patrol Sq');
  spawnUnit(units, hexes, 'venezuela', -58.16, 6.8, 'guy', 'infantry_reg', 'GDF Georgetown Bn', { entrenchment: 1 });
  spawnUnit(units, hexes, 'venezuela', -58.51, 7.26, 'guy', 'sof_unit', 'Essequibo Jungle Coy');
  spawnUnit(units, hexes, 'venezuela', -72.5, 7.89, 'col', 'apache', 'Andean Border Wing');
  spawnUnit(units, hexes, 'venezuela', -74.07, 4.71, 'col', 'infantry_reg', '2nd Frontier Div');
  if (year >= 2024) {
    spawnUnit(units, hexes, 'venezuela', -67.5, 12.8, 'usa', 'arleigh_burke', 'SOUTHCOM Carrier Group');
    spawnUnit(units, hexes, 'venezuela', -62.5, 12.1, 'usa', 'mq9_reaper', 'Caribbean ISR Flt');
  }

  // --- SYRIA / IRAQ ---
  if (year <= 2017) {
    spawnUnit(units, hexes, 'syria_iraq', 39.01, 35.95, 'isis', 'technical', 'Raqqa Shock Force', { entrenchment: 2 });
    spawnUnit(units, hexes, 'syria_iraq', 43.13, 36.34, 'isis', 'guerrilla_cell', 'Mosul Garrison', { entrenchment: 3 });
    spawnUnit(units, hexes, 'syria_iraq', 40.14, 35.33, 'isis', 't72b3', 'Euphrates Armor');
  } else {
    spawnUnit(units, hexes, 'syria_iraq', 40.14, 35.33, 'isis', 'technical', 'Badia Desert Cell');
  }
  spawnUnit(units, hexes, 'syria_iraq', 36.63, 35.93, 'hts', year >= 2023 ? 'fpv_swarm' : 'infantry_reg', 'Idlib Assault Bde');
  spawnUnit(units, hexes, 'syria_iraq', 35.79, 35.53, 'rus', 'su35s', 'Hmeimim Air Group');
  spawnUnit(units, hexes, 'syria_iraq', 36.29, 33.51, 'syr', 't72b3', '4th Armored Div');
  spawnUnit(units, hexes, 'syria_iraq', 44.36, 33.31, 'irq', 'm1a2_abrams', '9th Armor Div');
  spawnUnit(units, hexes, 'syria_iraq', 44.01, 36.19, 'tur', 'bayraktar_tb2', 'Border UCAV Flt');
  spawnUnit(units, hexes, 'syria_iraq', 38.67, 33.51, 'usa', 'himars', 'Al-Tanf Detachment');

  // --- RED SEA & SUDAN ---
  spawnUnit(units, hexes, 'red_sea_sudan', 37.22, 19.61, 'sdn', 'infantry_reg', 'SAF Red Sea HQ', { entrenchment: 2 });
  spawnUnit(units, hexes, 'red_sea_sudan', 34.4, 15.2, 'sdn', 't72b3', 'SAF Armored Column');
  spawnUnit(units, hexes, 'red_sea_sudan', 32.56, 15.5, 'rsf', 'technical', 'RSF Khartoum Force', { entrenchment: 2 });
  spawnUnit(units, hexes, 'red_sea_sudan', 30.22, 13.18, 'rsf', 'atgm_team', 'Darfur Raid Column');
  spawnUnit(units, hexes, 'red_sea_sudan', 44.21, 15.35, 'hth', 'burkan_missile', 'Sanaa Missile Command', { entrenchment: 3 });
  spawnUnit(units, hexes, 'red_sea_sudan', 42.95, 14.8, 'hth', 'hormuz_fac', 'Hodeidah USV Wing');
  spawnUnit(units, hexes, 'red_sea_sudan', 43.35, 12.58, 'usa', 'arleigh_burke', 'Red Sea Task Force');
  spawnUnit(units, hexes, 'red_sea_sudan', 42.1, 14.2, 'gbr', 'type45_ddg', 'HMS Diamond DDG');
  spawnUnit(units, hexes, 'red_sea_sudan', 39.19, 21.48, 'sau', 'm1a2_abrams', 'Southern Shield Bde');

  // --- TAIWAN STRAIT ---
  spawnUnit(units, hexes, 'taiwan', 121.56, 25.03, 'twn', 'patriot_pac3', 'Taipei Air Shield', { entrenchment: 3 });
  spawnUnit(units, hexes, 'taiwan', 120.67, 24.15, 'twn', 'f16_am', '427th Tactical Wing');
  spawnUnit(units, hexes, 'taiwan', 120.3, 22.62, 'twn', 'm1a2_abrams', 'Southern Armor Bde', { entrenchment: 2 });
  spawnUnit(units, hexes, 'taiwan', 119.57, 23.57, 'twn', 'hormuz_fac', 'Penghu Coastal Missiles');
  spawnUnit(units, hexes, 'taiwan', 118.09, 24.48, 'chn', 'phl16', '73rd Rocket Brigade');
  spawnUnit(units, hexes, 'taiwan', 119.3, 26.07, 'chn', year >= 2018 ? 'j20' : 'su35s', 'ETC Stealth Air Wg');
  spawnUnit(units, hexes, 'taiwan', 119.2, 23.7, 'chn', year >= 2020 ? 'type055' : 'type45_ddg', 'PLAN Strait TF');
  spawnUnit(units, hexes, 'taiwan', 122.9, 23.2, 'usa', 'arleigh_burke', '7th Fleet CSG');

  // --- CAUCASUS ---
  spawnUnit(units, hexes, 'caucasus', 49.87, 40.41, 'aze', 'bayraktar_tb2', 'TB2 Strike Wing');
  spawnUnit(units, hexes, 'caucasus', 47.4, 40.0, 'aze', 't90m', '2nd Army Corps');
  spawnUnit(units, hexes, 'caucasus', 46.75, 39.81, 'rus', 'infantry_reg', 'Karabakh Garrison', { entrenchment: 2 });

  // =========================================================================
  // 3. DIPLOMACY, ALLIANCES, SANCTIONS & CHOKEPOINTS
  // =========================================================================
  const relations: Record<string, DiplomacyRelation> = {};
  for (let i = 0; i < FACTION_LIST.length; i++) {
    for (let j = i + 1; j < FACTION_LIST.length; j++) {
      const a = FACTION_LIST[i];
      const b = FACTION_LIST[j];
      let status: TreatyStatus = 'neutral';
      let score = 0;
      if (a.affiliation === 'blue' && b.affiliation === 'blue') {
        status = 'partner';
        score = 45;
      } else if (a.affiliation === 'red' && b.affiliation === 'red') {
        status = 'partner';
        score = 38;
      } else if ((a.affiliation === 'blue' && b.affiliation === 'red') || (a.affiliation === 'red' && b.affiliation === 'blue')) {
        status = 'neutral';
        score = -40;
      }
      setRelation(relations, a.id, b.id, status, score);
    }
  }

  // Core alliances
  setRelation(relations, 'usa', 'gbr', 'allied', 95);
  setRelation(relations, 'usa', 'fra', 'allied', 88);
  setRelation(relations, 'usa', 'isr', 'allied', 90, false, true);
  setRelation(relations, 'usa', 'twn', 'partner', 78, false, true);
  setRelation(relations, 'usa', 'ukr', 'partner', year >= 2022 ? 84 : 52, false, year >= 2022);
  setRelation(relations, 'rus', 'irn', 'partner', year >= 2022 ? 75 : 42);
  setRelation(relations, 'rus', 'chn', 'partner', 66);
  setRelation(relations, 'irn', 'hzb', 'allied', 90, false, false, true);
  setRelation(relations, 'irn', 'hmas', 'partner', 75, false, false, true);
  setRelation(relations, 'irn', 'hth', 'allied', 82, false, false, true);
  setRelation(relations, 'mli', 'ner', 'allied', 78);
  setRelation(relations, 'mli', 'bfa', 'allied', 78);
  setRelation(relations, 'ner', 'bfa', 'allied', 78);

  // Active wars & sanctions from bookmark
  const sanctionedByMap: Record<FactionId, Set<FactionId>> = {} as Record<FactionId, Set<FactionId>>;
  for (const f of FACTION_LIST) sanctionedByMap[f.id] = new Set();

  for (const c of bookmark.conflicts) {
    for (const a of c.belligerentsA) {
      for (const b of c.belligerentsB) {
        setRelation(relations, a, b, 'war', -95, true);
        if (!FACTIONS[a].isNonState) sanctionedByMap[b].add(a);
      }
    }
  }
  // Major global sanctions regimes
  if (year >= 2014) {
    sanctionedByMap['rus'].add('usa');
    sanctionedByMap['rus'].add('gbr');
    sanctionedByMap['rus'].add('fra');
    setRelation(relations, 'usa', 'rus', 'neutral', -82, true);
    setRelation(relations, 'usa', 'irn', year >= 2026 ? 'war' : 'neutral', year >= 2026 ? -100 : -85, true);
    sanctionedByMap['irn'].add('usa');
    setRelation(relations, 'usa', 'ven', 'neutral', -75, year >= 2017);
    if (year >= 2017) sanctionedByMap['ven'].add('usa');
  }

  // Chokepoints
  const chokepoints: ChokepointState[] = [
    {
      id: 'hormuz',
      name: 'Strait of Hormuz',
      lon: 56.35,
      lat: 26.55,
      theaterId: 'iran_gulf',
      controller: 'irn',
      disrupted: year >= 2026,
      oilImpact: 24,
    },
    {
      id: 'bab_al_mandeb',
      name: 'Bab al-Mandeb',
      lon: 43.35,
      lat: 12.58,
      theaterId: 'red_sea_sudan',
      controller: 'hth',
      disrupted: year >= 2024,
      oilImpact: 11,
    },
    {
      id: 'black_sea',
      name: 'Black Sea / Kerch',
      lon: 36.5,
      lat: 45.2,
      theaterId: 'ukraine',
      controller: 'rus',
      disrupted: year >= 2022,
      oilImpact: 6,
    },
    {
      id: 'taiwan_strait',
      name: 'Taiwan Strait',
      lon: 119.5,
      lat: 24.5,
      theaterId: 'taiwan',
      controller: 'chn',
      disrupted: false,
      oilImpact: 9,
    },
    {
      id: 'caribbean',
      name: 'Southern Caribbean',
      lon: -67.5,
      lat: 12.8,
      theaterId: 'venezuela',
      controller: 'usa',
      disrupted: year >= 2025,
      oilImpact: 5,
    },
  ];

  // =========================================================================
  // 4. INITIALIZE ALL 30 FACTION STATES
  // =========================================================================
  const factions: Record<FactionId, FactionState> = {} as Record<FactionId, FactionState>;
  for (const f of FACTION_LIST) {
    const scale = year >= 2022 ? 1.1 : 1.0;
    const sanctionsCount = sanctionedByMap[f.id].size;
    factions[f.id] = {
      id: f.id,
      treasury: Math.round(f.baseTreasury * scale),
      incomePerTurn: Math.max(8, Math.round(f.baseIncome * (1 - sanctionsCount * 0.08))),
      oilOutput: f.baseOilOutput,
      manpower: Math.round(f.baseManpower * (f.id === 'ukr' && year >= 2022 ? 1.25 : 1)),
      munitions: f.baseMunitions,
      fuel: f.baseFuel,
      stability: f.stability,
      warExhaustion: year >= 2024 && (f.id === 'ukr' || f.id === 'rus' || f.id === 'hmas') ? 22 : 6,
      sanctionedBy: Array.from(sanctionedByMap[f.id]),
      mobilizationLevel: bookmark.conflicts.some((c) => c.belligerentsA.includes(f.id) || c.belligerentsB.includes(f.id)) ? 2 : 1,
      proxyFundingReceived: f.isNonState ? 15 : 0,
      aiStrategy: f.isNonState ? 'asymmetric' : f.id === 'rus' || f.id === 'aze' || f.id === 'isr' ? 'offensive' : 'defensive',
      equipmentStockpile: {},
      score: 0,
      casualtiesTaken: 0,
      casualtiesInflicted: 0,
      hexesCaptured: 0,
      hexesLost: 0,
    };
  }

  const oilPrice = bookmark.oilPriceBase;
  const startingTheater = FACTIONS[playerFactionId].homeTheaters[0] ?? 'ukraine';

  const initialLogs: LogEntry[] = [
    {
      id: 'init_1',
      turn: 1,
      dateLabel: formatDateLabel(year, 1, 1),
      category: 'event',
      theaterId: startingTheater,
      title: `${year}: ${bookmark.headline}`,
      detail: bookmark.summary,
    },
    ...bookmark.conflicts.slice(0, 4).map((c, idx) => ({
      id: `init_c_${idx}`,
      turn: 1,
      dateLabel: formatDateLabel(year, 1, 1),
      category: 'combat' as const,
      theaterId: c.theaterId,
      title: `${c.name} — ${c.phaseLabel}`,
      detail: c.summary,
    })),
  ];

  return {
    version: 1,
    startYear: year,
    currentYear: year,
    currentMonth: 1,
    currentDay: 1,
    turn: 1,
    cadence,
    playerFactionId,
    factions,
    hexes,
    units,
    relations,
    chokepoints,
    oilPrice,
    globalTension: Math.min(98, 42 + bookmark.conflicts.length * 7),
    activeConflicts: bookmark.conflicts,
    logs: initialLogs,
    lastTurnSummary: null,
    victoryState: null,
    selectedUnitId: null,
    selectedHexId: null,
    activeTheaterId: startingTheater,
    difficulty,
  };
}

export function formatDateLabel(year: number, month: number, day: number): string {
  const names = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const mName = names[Math.max(0, Math.min(11, month - 1))];
  return `${String(day).padStart(2, '0')} ${mName} ${year}`;
}
