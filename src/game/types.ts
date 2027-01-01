export type FactionId =
  | 'usa'
  | 'rus'
  | 'chn'
  | 'ukr'
  | 'isr'
  | 'irn'
  | 'tur'
  | 'fra'
  | 'gbr'
  | 'sau'
  | 'egy'
  | 'syr'
  | 'irq'
  | 'ven'
  | 'col'
  | 'guy'
  | 'mli'
  | 'ner'
  | 'bfa'
  | 'sdn'
  | 'aze'
  | 'twn'
  | 'hmas'
  | 'hzb'
  | 'hth'
  | 'jnim'
  | 'isis'
  | 'rsf'
  | 'hts'
  | 'dpr';

export type FactionCategory = 'major' | 'regional' | 'armed_group';
export type Affiliation = 'blue' | 'red' | 'amber' | 'neutral';

export type WeaponCategory =
  | 'infantry'
  | 'armor'
  | 'ifv'
  | 'artillery'
  | 'missile'
  | 'air_defense'
  | 'air'
  | 'helicopter'
  | 'drone'
  | 'naval'
  | 'sof'
  | 'ew';

export type NatoSymbolType =
  | 'infantry'
  | 'mechanized'
  | 'armor'
  | 'artillery'
  | 'mlrs'
  | 'air_defense'
  | 'air'
  | 'helicopter'
  | 'drone'
  | 'naval'
  | 'sof'
  | 'ew'
  | 'insurgent'
  | 'missile';

export interface WeaponSpec {
  id: string;
  name: string;
  shortName: string;
  category: WeaponCategory;
  natoSymbol: NatoSymbolType;
  introYear: number;
  cost: number; // in $M equivalent treasury
  manpowerCost: number;
  munitionsUse: number;
  fuelUse: number;
  softAttack: number;
  hardAttack: number;
  defense: number;
  airAttack: number;
  airDefense: number;
  range: number; // hex range (1 = adjacent melee/direct)
  move: number; // movement points per turn
  ewRating: number; // electronic warfare / jam resistance 0-100
  indirect: boolean; // true = stand-off fire, no direct retaliation
  armored: boolean; // true = hard target
  naval?: boolean;
  airborne?: boolean;
  realSpec: string;
  origin: string;
  echelonLabel: string; // e.g., 'BDE', 'BN', 'SQN', 'BTY', 'CELL', 'CSG'
  factions?: FactionId[]; // if undefined, broad market based on affiliation
}

export interface FactionDef {
  id: FactionId;
  name: string;
  shortName: string;
  category: FactionCategory;
  affiliation: Affiliation;
  isoNumeric?: string; // matches world-atlas/countries-50m.json feature.id
  color: string;
  accentColor: string;
  capital: { name: string; lon: number; lat: number };
  baseTreasury: number; // $B scale abstracted to game credits ($10M units or M)
  baseIncome: number; // per turn
  baseOilOutput: number; // per turn
  baseManpower: number; // thousands
  baseMunitions: number;
  baseFuel: number;
  stability: number; // 0-100
  doctrine: string;
  description: string;
  signatureWeapons: string[];
  homeTheaters: TheaterId[];
  isNonState: boolean;
}

export interface FactionState {
  id: FactionId;
  treasury: number;
  incomePerTurn: number;
  oilOutput: number;
  manpower: number;
  munitions: number;
  fuel: number;
  stability: number;
  warExhaustion: number; // 0-100
  sanctionedBy: FactionId[];
  mobilizationLevel: number; // 1 = peacetime, 2 = partial, 3 = total war
  proxyFundingReceived: number;
  aiStrategy: 'offensive' | 'defensive' | 'asymmetric' | 'deterrence';
  equipmentStockpile: Record<string, number>;
  score: number;
  casualtiesTaken: number;
  casualtiesInflicted: number;
  hexesCaptured: number;
  hexesLost: number;
}

export type TerrainType =
  | 'plains'
  | 'urban'
  | 'forest'
  | 'mountain'
  | 'desert'
  | 'marsh'
  | 'coastal'
  | 'water'
  | 'steppe';

export type TheaterId =
  | 'gaza'
  | 'ukraine'
  | 'levant'
  | 'iran_gulf'
  | 'sahel'
  | 'venezuela'
  | 'syria_iraq'
  | 'red_sea_sudan'
  | 'taiwan'
  | 'caucasus';

export type HexFacility =
  | 'capital'
  | 'city'
  | 'airbase'
  | 'supply_hub'
  | 'port'
  | 'refinery'
  | 'nuclear'
  | 'chokepoint'
  | 'fortress';

export interface HexCell {
  id: string; // `${theaterId}:${q},${r}`
  theaterId: TheaterId;
  q: number;
  r: number;
  lon: number;
  lat: number;
  terrain: TerrainType;
  elevation: number; // 0..1
  owner: FactionId | null;
  controller: FactionId | null;
  originalCountry?: string;
  label?: string;
  facility?: HexFacility;
  fortification: number; // 0..3
  integrity: number; // 0..100 infrastructure health
  supplyLevel: number; // 0..100 computed each turn
  vp: number; // strategic value
}

export interface Unit {
  id: string;
  name: string;
  factionId: FactionId;
  weaponId: string;
  theaterId: TheaterId;
  q: number;
  r: number;
  lon?: number;
  lat?: number;
  heading?: number; // radians, 0 = east
  strength: number; // 0..100
  morale: number; // 0..100
  supply: number; // 0..100
  entrenchment: number; // 0..3
  moveLeft: number;
  maxMove: number;
  ammo: number; // 0..100
  fuel: number; // 0..100
  hasAttacked: boolean;
  experience: number; // 0..100
  suppression?: number; // 0..100 (pinning/shock reducing return fire & accuracy)
  concealed?: boolean; // hidden inside urban rubble/mountains/forests
  spotted?: boolean; // revealed by recon/drones or recent firing
  jammedTurns?: number; // radar/APS/drone disrupted by EW/cyber
  isVolunteerOrProxy?: boolean;
  proxyTag?: string; // e.g., 'Africa Corps'
}

export interface FactorMod {
  label: string;
  value: number; // signed percentage modifier e.g. +18 or -22
  tone: 'good' | 'bad' | 'neutral';
}

export type RollOutcomeTier =
  | 'critical_success'
  | 'success'
  | 'partial'
  | 'failure'
  | 'backfire';

export interface RollCheckResult {
  id: string;
  title: string;
  subtitle: string;
  chance: number; // 5..96 (roll <= chance succeeds)
  critThreshold: number; // roll <= critThreshold is critical success
  backfireThreshold: number; // roll >= backfireThreshold is backfire
  roll: number; // 1..100 lucky number
  tier: RollOutcomeTier;
  tierLabel: string;
  outcomeText: string;
  factors: FactorMod[];
  timestamp: number;
}

export interface TacticalCombatAnalysis {
  attackerId: string;
  defenderId: string;
  hitChance: number; // 6..96
  critThreshold: number;
  backfireThreshold: number;
  apsInterceptChance: number; // 0..60
  terrain: TerrainType;
  isAmbush: boolean;
  isFlank: boolean;
  isRear: boolean;
  isCrossfire: boolean;
  hasCombinedArms: boolean;
  armorOvermatch: boolean;
  urbanArmorPenalty: boolean;
  defenderDamageMin: number;
  defenderDamageMax: number;
  attackerDamageMin: number;
  attackerDamageMax: number;
  suppressionInflicted: number;
  moraleDamage: number;
  factors: FactorMod[];
  verdict: 'Ambush!' | 'Decisive' | 'Favorable' | 'Contested' | 'Risky' | 'Suicidal' | 'Stand-off';
  tacticTag: string;
}

export type OperationId =
  | 'isr_recon'
  | 'ew_jamming'
  | 'sabotage_raid'
  | 'bunker_buster'
  | 'tunnel_ambush'
  | 'decoy_spoof'
  | 'psyops_mobilize';

export interface TacticalOperationSpec {
  id: OperationId;
  name: string;
  shortDesc: string;
  costCash: number;
  costAmmo: number;
  factionScope: 'both' | 'state' | 'group';
  baseChance: number;
  riskNote: string;
}

export type TreatyStatus = 'war' | 'ceasefire' | 'neutral' | 'partner' | 'allied';

export interface DiplomacyRelation {
  status: TreatyStatus;
  score: number; // -100..+100
  sanctions: boolean;
  aidActive: boolean;
  proxyFunded: boolean;
  embargo: boolean;
}

export interface ChokepointState {
  id: string;
  name: string;
  lon: number;
  lat: number;
  theaterId: TheaterId;
  controller: FactionId;
  disrupted: boolean;
  oilImpact: number; // $/bbl impact when disrupted
}

export interface CombatPreview {
  attackerId: string;
  defenderId: string | null;
  targetHexId: string;
  isIndirect: boolean;
  isInfraStrike: boolean;
  attackerDamageMin: number;
  attackerDamageMax: number;
  defenderDamageMin: number;
  defenderDamageMax: number;
  expectedTerrainBonus: number;
  supplyMod: number;
  oddsRatio: number;
  verdict: 'Decisive' | 'Favorable' | 'Contested' | 'Risky' | 'Suicidal' | 'Stand-off';
  notes: string[];
}

export interface VisualEffect {
  id: string;
  kind: 'tracer' | 'missile' | 'drone' | 'airstrike' | 'explosion' | 'capture' | 'text';
  theaterId: TheaterId;
  fromLon: number;
  fromLat: number;
  toLon: number;
  toLat: number;
  color: string;
  startedAt: number;
  durationMs: number;
  label?: string;
}

export interface LogEntry {
  id: string;
  turn: number;
  dateLabel: string;
  category: 'combat' | 'strike' | 'diplomacy' | 'economy' | 'sanctions' | 'event';
  theaterId?: TheaterId;
  factionId?: FactionId;
  title: string;
  detail: string;
}

export interface TurnSummary {
  turn: number;
  dateLabel: string;
  hexesCaptured: number;
  hexesLost: number;
  enemyCasualties: number;
  ownCasualties: number;
  strikesConducted: number;
  treasuryDelta: number;
  oilPrice: number;
  keyEvents: LogEntry[];
}

export type MapLayer = 'political' | 'topo' | 'supply' | 'coverage' | 'sanctions';

export interface ActiveConflictInfo {
  id: string;
  name: string;
  theaterId: TheaterId;
  phaseLabel: string;
  summary: string;
  belligerentsA: FactionId[];
  belligerentsB: FactionId[];
}

export interface YearBookmark {
  year: number;
  headline: string;
  summary: string;
  oilPriceBase: number;
  conflicts: ActiveConflictInfo[];
}

export type AppScreen = 'TITLE' | 'SETUP' | 'PLAYING' | 'GAME_OVER';
export type TurnCadence = 'daily_rt' | 'weekly' | 'biweekly' | 'monthly';
export type HudPreset = 'war_room_dock' | 'total_war_deck' | 'tactical_tablet';
export type WeatherState = 'clear' | 'rain_mud' | 'dust_fog';
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

export interface RoadEdge {
  id: string;
  theaterId: TheaterId;
  fromName: string;
  toName: string;
  fromLon: number;
  fromLat: number;
  toLon: number;
  toLat: number;
  kind: 'highway' | 'secondary' | 'bridge';
  status: 'intact' | 'damaged' | 'destroyed';
  integrity: number; // 0..100
}

export interface SupplyHub {
  id: string;
  theaterId: TheaterId;
  name: string;
  lon: number;
  lat: number;
  controller: FactionId;
  kind: 'depot' | 'fuel_depot' | 'rail_hub' | 'tunnel_cache';
  motorization: number; // 0..3 (extends convoy radius)
  stockpile: number; // 0..100
  disrupted: boolean;
}

export type CouncilSeat =
  | 'commander'
  | 'chief_of_staff'
  | 'logistics_chief'
  | 'intel_director'
  | 'field_marshal'
  | 'none';

export type OfficerMood = 'resolute' | 'strained' | 'disloyal' | 'fury';

export type GuanxiKind = 'comrade' | 'mentor' | 'rival' | 'grudge';

export interface Officer {
  id: string;
  factionId: FactionId;
  trueFactionId: FactionId; // differs when sleeper agent / double-agent
  name: string;
  rank: string;
  archetype: 'vanguard' | 'strategist' | 'logistician' | 'spymaster' | 'guerrilla';
  portraitUrl: string;
  level: number;
  xp: number;
  loyalty: number; // 0..100 Satisfaction
  salary: number; // M per turn
  ambition: number; // 0..100
  trait: string;
  traitBonus: string;
  councilSeat: CouncilSeat;
  mood: OfficerMood;
  battlesWon: number;
  battlesLost: number;
  suspicion: number; // 0..100 (enemy counter-intel heat for spies)
  isSleeper: boolean;
  coverFactionId?: FactionId;
}

export interface GuanxiEdge {
  id: string;
  aId: string;
  bId: string;
  kind: GuanxiKind;
  strength: number; // -100..+100
  note: string;
}

export type EspionageAction =
  | 'steal_intel'
  | 'sabotage_depot'
  | 'sow_disloyalty'
  | 'flip_officer';

export interface EspionageReport {
  id: string;
  turn: number;
  officerName: string;
  targetFactionId: FactionId;
  action: EspionageAction;
  success: boolean;
  summary: string;
}

/** Telegraphed enemy plan for the coming turn (Into-the-Breach style). Only intents of player-visible units are shown. */
export interface AiIntent {
  unitId: string;
  factionId: FactionId;
  theaterId: TheaterId;
  kind: 'move' | 'attack' | 'strike' | 'capture' | 'retreat';
  fromLon: number;
  fromLat: number;
  toLon: number;
  toLat: number;
  targetUnitId?: string;
  targetLabel?: string;
}

/** Enemy strategic operation counting down (XCOM Dark-Event style). */
export interface PendingThreat {
  id: string;
  factionId: FactionId;
  theaterId: TheaterId;
  name: string;
  description: string;
  turnsLeft: number;
  counterCost: number; // $M to preempt
  effect: 'offensive' | 'strike_wave' | 'cyber' | 'blockade' | 'sabotage' | 'propaganda';
  targetLabel?: string;
}

export interface TheaterObjective {
  theaterId: TheaterId;
  label: string;
  lon: number;
  lat: number;
  vp: number;
  controller: FactionId | null;
}

export interface GameState {
  version: number;
  saveSlotName?: string;
  startYear: number;
  currentYear: number;
  currentMonth: number; // 1..12
  currentDay: number; // 1..30
  turn: number;
  cadence: TurnCadence;
  playerFactionId: FactionId;
  factions: Record<FactionId, FactionState>;
  hexes: Record<string, HexCell>;
  units: Unit[];
  relations: Record<string, DiplomacyRelation>; // key sorted `a|b` or directed for sanctions/aid
  chokepoints: ChokepointState[];
  oilPrice: number; // USD per barrel
  globalTension: number; // 0..100
  activeConflicts: ActiveConflictInfo[];
  logs: LogEntry[];
  lastTurnSummary: TurnSummary | null;
  victoryState: {
    ended: boolean;
    outcome: 'victory' | 'stalemate' | 'defeat';
    title: string;
    reason: string;
  } | null;
  selectedUnitId: string | null;
  selectedHexId: string | null;
  activeTheaterId: TheaterId | null;
  difficulty: 'standard' | 'hard' | 'realism';
  // Expansion fields (optional for backwards compatibility with older localStorage saves)
  simTimeHours?: number; // 0..24 continuous clock driving day/night
  weather?: WeatherState;
  weatherHoursLeft?: number;
  roads?: RoadEdge[];
  supplyHubs?: SupplyHub[];
  districtStability?: Record<string, number>; // `${theaterId}:${name}` -> 0..100
  officers?: Officer[];
  guanxiEdges?: GuanxiEdge[];
  espionageReports?: EspionageReport[];
  // Overhaul fields
  aiIntents?: AiIntent[];
  pendingThreats?: PendingThreat[];
  warSupport?: Record<string, number>; // factionId -> 0..100 national will to fight
  holdTurns?: number; // consecutive turns player held victory threshold
  maxTurns?: number;
  allyCooldowns?: Record<string, number>; // `${allyId}:${reqId}` -> turn available again
  turnStats?: { ownLost: number; enemyLost: number; captured: number; lost: number; ownDamage: number; enemyDamage: number };
  pendingEvents?: CampaignEvent[];
  fallenOfficers?: { name: string; rank: string; factionId: FactionId; turn: number; battlesWon: number; portraitUrl: string }[];
}

export interface CampaignEventChoice {
  id: string;
  label: string;
  detail: string; // visible consequences
}

export interface CampaignEvent {
  id: string;
  kind: string;
  title: string;
  body: string;
  portraitUrl?: string;
  officerId?: string;
  choices: CampaignEventChoice[];
}

export interface SaveSlotMeta {
  slotId: string;
  name: string;
  playerFactionId: FactionId;
  year: number;
  dateLabel: string;
  turn: number;
  updatedAt: number;
}
