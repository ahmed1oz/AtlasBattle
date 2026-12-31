import { FactionId, HexCell, HexFacility, TerrainType, TheaterId } from './types';
import { findCountryAt } from './worldGeo';
import { FACTION_BY_ISO } from './factions';

export interface TheaterLandmark {
  name: string;
  lon: number;
  lat: number;
  facility: HexFacility;
  terrain?: TerrainType;
  vp?: number;
  fortification?: number;
  forceController?: FactionId;
}

export interface TheaterDef {
  id: TheaterId;
  name: string;
  shortName: string;
  regionLabel: string;
  centerLon: number;
  centerLat: number;
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
  hexSpacingDeg: number; // longitude step scale (lat compensated via cos(centerLat))
  defaultZoom: number;
  allowedFactions?: FactionId[];
  landmarks: TheaterLandmark[];
}

// High-precision Gaza Strip border polygon so zoomed-in Gaza looks sharp and authentic
export const GAZA_STRIP_POLYGON: Array<[number, number]> = [
  [34.487, 31.594],
  [34.556, 31.548],
  [34.568, 31.498],
  [34.484, 31.434],
  [34.375, 31.344],
  [34.312, 31.281],
  [34.267, 31.220],
  [34.219, 31.258],
  [34.294, 31.368],
  [34.366, 31.466],
  [34.432, 31.536],
  [34.487, 31.594],
];

export const THEATER_LIST: TheaterDef[] = [
  {
    id: 'gaza',
    name: 'Gaza Strip — Israel & Hamas',
    shortName: 'Gaza',
    regionLabel: 'Eastern Mediterranean',
    centerLon: 34.43,
    centerLat: 31.44,
    minLon: 34.08,
    maxLon: 34.86,
    minLat: 31.14,
    maxLat: 31.76,
    hexSpacingDeg: 0.08,
    defaultZoom: 38,
    allowedFactions: ['isr', 'hmas'],
    landmarks: [
      { name: 'Beit Hanoun', lon: 34.535, lat: 31.538, facility: 'fortress', terrain: 'urban', vp: 2, fortification: 2, forceController: 'hmas' },
      { name: 'Jabalia', lon: 34.483, lat: 31.528, facility: 'city', terrain: 'urban', vp: 3, fortification: 3, forceController: 'hmas' },
      { name: 'Gaza City', lon: 34.466, lat: 31.501, facility: 'capital', terrain: 'urban', vp: 6, fortification: 3, forceController: 'hmas' },
      { name: 'Nuseirat', lon: 34.393, lat: 31.448, facility: 'city', terrain: 'urban', vp: 2, fortification: 2, forceController: 'hmas' },
      { name: 'Deir al-Balah', lon: 34.351, lat: 31.418, facility: 'supply_hub', terrain: 'urban', vp: 3, fortification: 2, forceController: 'hmas' },
      { name: 'Khan Younis', lon: 34.303, lat: 31.346, facility: 'fortress', terrain: 'urban', vp: 4, fortification: 3, forceController: 'hmas' },
      { name: 'Rafah', lon: 34.252, lat: 31.287, facility: 'supply_hub', terrain: 'urban', vp: 4, fortification: 2, forceController: 'hmas' },
      { name: 'Ashkelon', lon: 34.571, lat: 31.668, facility: 'port', terrain: 'coastal', vp: 4, fortification: 1, forceController: 'isr' },
      { name: 'Sderot', lon: 34.596, lat: 31.524, facility: 'supply_hub', terrain: 'urban', vp: 3, fortification: 2, forceController: 'isr' },
      { name: 'Netivot', lon: 34.588, lat: 31.422, facility: 'city', terrain: 'plains', vp: 2, fortification: 1, forceController: 'isr' },
      { name: 'Ofakim', lon: 34.620, lat: 31.314, facility: 'supply_hub', terrain: 'desert', vp: 2, fortification: 1, forceController: 'isr' },
      { name: 'Kerem Shalom', lon: 34.283, lat: 31.226, facility: 'supply_hub', terrain: 'desert', vp: 2, fortification: 1, forceController: 'isr' },
      { name: 'Be’eri / Re’im', lon: 34.488, lat: 31.384, facility: 'fortress', terrain: 'plains', vp: 2, fortification: 2, forceController: 'isr' },
    ],
  },
  {
    id: 'ukraine',
    name: 'Eastern Europe — Ukraine',
    shortName: 'Ukraine',
    regionLabel: 'Black Sea & Donbas',
    centerLon: 34.8,
    centerLat: 48.6,
    minLon: 26.2,
    maxLon: 42.6,
    minLat: 44.1,
    maxLat: 52.8,
    hexSpacingDeg: 0.96,
    defaultZoom: 5.5,
    landmarks: [
      { name: 'Kyiv', lon: 30.52, lat: 50.45, facility: 'capital', terrain: 'urban', vp: 6, fortification: 2 },
      { name: 'Kharkiv', lon: 36.23, lat: 49.99, facility: 'city', terrain: 'urban', vp: 4, fortification: 2 },
      { name: 'Dnipro', lon: 35.04, lat: 48.46, facility: 'supply_hub', terrain: 'urban', vp: 3, fortification: 1 },
      { name: 'Zaporizhzhia', lon: 35.14, lat: 47.84, facility: 'city', terrain: 'urban', vp: 3, fortification: 2 },
      { name: 'Odesa', lon: 30.72, lat: 46.48, facility: 'port', terrain: 'urban', vp: 4, fortification: 1 },
      { name: 'Kherson', lon: 32.61, lat: 46.63, facility: 'city', terrain: 'coastal', vp: 3, fortification: 1 },
      { name: 'Kramatorsk', lon: 37.56, lat: 48.74, facility: 'fortress', terrain: 'urban', vp: 3, fortification: 3 },
      { name: 'Pokrovsk', lon: 37.18, lat: 48.28, facility: 'supply_hub', terrain: 'urban', vp: 3, fortification: 2 },
      { name: 'Bakhmut', lon: 38.0, lat: 48.59, facility: 'fortress', terrain: 'urban', vp: 2, fortification: 2 },
      { name: 'Donetsk', lon: 37.8, lat: 48.02, facility: 'city', terrain: 'urban', vp: 4, fortification: 2 },
      { name: 'Luhansk', lon: 39.31, lat: 48.57, facility: 'supply_hub', terrain: 'urban', vp: 3, fortification: 2 },
      { name: 'Mariupol', lon: 37.54, lat: 47.09, facility: 'port', terrain: 'urban', vp: 3, fortification: 2 },
      { name: 'Melitopol', lon: 35.36, lat: 46.85, facility: 'supply_hub', terrain: 'plains', vp: 2, fortification: 1 },
      { name: 'Sevastopol', lon: 33.52, lat: 44.61, facility: 'port', terrain: 'coastal', vp: 4, fortification: 2 },
      { name: 'Kursk', lon: 36.19, lat: 51.73, facility: 'supply_hub', terrain: 'urban', vp: 3, fortification: 1 },
      { name: 'Belgorod', lon: 36.59, lat: 50.6, facility: 'airbase', terrain: 'urban', vp: 3, fortification: 1 },
      { name: 'Rostov', lon: 39.7, lat: 47.23, facility: 'supply_hub', terrain: 'urban', vp: 4, fortification: 1 },
      { name: 'Engels / Ref.', lon: 41.4, lat: 51.3, facility: 'refinery', terrain: 'steppe', vp: 2, fortification: 0 },
    ],
  },
  {
    id: 'levant',
    name: 'Levant — Gaza, Israel & Lebanon',
    shortName: 'Levant',
    regionLabel: 'Eastern Med',
    centerLon: 35.4,
    centerLat: 32.6,
    minLon: 33.3,
    maxLon: 37.6,
    minLat: 30.6,
    maxLat: 34.7,
    hexSpacingDeg: 0.36,
    defaultZoom: 12.5,
    landmarks: [
      { name: 'Gaza City', lon: 34.47, lat: 31.51, facility: 'city', terrain: 'urban', vp: 4, fortification: 3, forceController: 'hmas' },
      { name: 'Khan Younis', lon: 34.31, lat: 31.34, facility: 'fortress', terrain: 'urban', vp: 2, fortification: 2, forceController: 'hmas' },
      { name: 'Rafah', lon: 34.24, lat: 31.28, facility: 'supply_hub', terrain: 'urban', vp: 2, fortification: 2, forceController: 'hmas' },
      { name: 'Tel Aviv', lon: 34.78, lat: 32.08, facility: 'city', terrain: 'urban', vp: 5, fortification: 1, forceController: 'isr' },
      { name: 'Jerusalem', lon: 35.21, lat: 31.77, facility: 'capital', terrain: 'mountain', vp: 5, fortification: 2, forceController: 'isr' },
      { name: 'Haifa', lon: 34.99, lat: 32.8, facility: 'port', terrain: 'urban', vp: 4, fortification: 1, forceController: 'isr' },
      { name: 'Beersheba', lon: 34.79, lat: 31.25, facility: 'airbase', terrain: 'desert', vp: 3, fortification: 1, forceController: 'isr' },
      { name: 'Tyre / Litani', lon: 35.2, lat: 33.27, facility: 'fortress', terrain: 'coastal', vp: 2, fortification: 2, forceController: 'hzb' },
      { name: 'Nabatieh', lon: 35.48, lat: 33.38, facility: 'supply_hub', terrain: 'mountain', vp: 2, fortification: 2, forceController: 'hzb' },
      { name: 'Beirut', lon: 35.5, lat: 33.89, facility: 'port', terrain: 'urban', vp: 4, fortification: 1, forceController: 'hzb' },
      { name: 'Baalbek', lon: 36.21, lat: 34.01, facility: 'supply_hub', terrain: 'mountain', vp: 3, fortification: 2, forceController: 'hzb' },
      { name: 'Damascus', lon: 36.29, lat: 33.51, facility: 'capital', terrain: 'urban', vp: 4, fortification: 1, forceController: 'syr' },
      { name: 'El-Arish', lon: 33.8, lat: 31.13, facility: 'supply_hub', terrain: 'desert', vp: 2, fortification: 0, forceController: 'egy' },
    ],
  },
  {
    id: 'iran_gulf',
    name: 'Iran & Persian Gulf',
    shortName: 'Iran / Gulf',
    regionLabel: 'Strait of Hormuz',
    centerLon: 52.2,
    centerLat: 29.8,
    minLon: 44.0,
    maxLon: 60.5,
    minLat: 23.8,
    maxLat: 37.2,
    hexSpacingDeg: 1.15,
    defaultZoom: 4.8,
    landmarks: [
      { name: 'Tehran', lon: 51.39, lat: 35.69, facility: 'capital', terrain: 'urban', vp: 6, fortification: 2, forceController: 'irn' },
      { name: 'Natanz', lon: 51.73, lat: 33.72, facility: 'nuclear', terrain: 'mountain', vp: 5, fortification: 3, forceController: 'irn' },
      { name: 'Isfahan', lon: 51.67, lat: 32.65, facility: 'airbase', terrain: 'urban', vp: 4, fortification: 2, forceController: 'irn' },
      { name: 'Tabriz', lon: 46.29, lat: 38.08, facility: 'airbase', terrain: 'mountain', vp: 3, fortification: 1, forceController: 'irn' },
      { name: 'Abadan', lon: 48.28, lat: 30.35, facility: 'refinery', terrain: 'marsh', vp: 4, fortification: 1, forceController: 'irn' },
      { name: 'Bushehr', lon: 50.84, lat: 28.92, facility: 'nuclear', terrain: 'coastal', vp: 4, fortification: 2, forceController: 'irn' },
      { name: 'Bandar Abbas', lon: 56.27, lat: 27.18, facility: 'port', terrain: 'coastal', vp: 5, fortification: 2, forceController: 'irn' },
      { name: 'Strait of Hormuz', lon: 56.35, lat: 26.55, facility: 'chokepoint', terrain: 'water', vp: 5, fortification: 0 },
      { name: 'Basra', lon: 47.82, lat: 30.51, facility: 'port', terrain: 'marsh', vp: 3, fortification: 1, forceController: 'irq' },
      { name: 'Baghdad', lon: 44.36, lat: 33.31, facility: 'capital', terrain: 'urban', vp: 4, fortification: 1, forceController: 'irq' },
      { name: 'Riyadh', lon: 46.72, lat: 24.71, facility: 'capital', terrain: 'desert', vp: 4, fortification: 1, forceController: 'sau' },
      { name: 'Abqaiq Ref.', lon: 49.68, lat: 25.94, facility: 'refinery', terrain: 'desert', vp: 4, fortification: 1, forceController: 'sau' },
      { name: 'Al-Udeid Base', lon: 51.31, lat: 25.12, facility: 'airbase', terrain: 'desert', vp: 4, fortification: 1, forceController: 'usa' },
      { name: 'Al-Dhafra', lon: 54.55, lat: 24.25, facility: 'airbase', terrain: 'desert', vp: 3, fortification: 1, forceController: 'usa' },
      { name: '5th Fleet HQ', lon: 50.6, lat: 26.22, facility: 'port', terrain: 'coastal', vp: 3, fortification: 1, forceController: 'usa' },
      { name: 'Kharg Island', lon: 50.32, lat: 29.24, facility: 'refinery', terrain: 'coastal', vp: 3, fortification: 1, forceController: 'irn' },
    ],
  },
  {
    id: 'sahel',
    name: 'Sahel — Mali, Niger & Burkina',
    shortName: 'Sahel / Mali',
    regionLabel: 'West Africa',
    centerLon: -1.4,
    centerLat: 15.2,
    minLon: -9.8,
    maxLon: 7.4,
    minLat: 10.6,
    maxLat: 20.6,
    hexSpacingDeg: 1.18,
    defaultZoom: 4.5,
    landmarks: [
      { name: 'Bamako', lon: -8.0, lat: 12.64, facility: 'capital', terrain: 'urban', vp: 5, fortification: 1, forceController: 'mli' },
      { name: 'Mopti', lon: -4.19, lat: 14.49, facility: 'supply_hub', terrain: 'plains', vp: 3, fortification: 1, forceController: 'mli' },
      { name: 'Timbuktu', lon: -3.01, lat: 16.77, facility: 'city', terrain: 'desert', vp: 3, fortification: 1, forceController: 'mli' },
      { name: 'Gao', lon: -0.04, lat: 16.27, facility: 'airbase', terrain: 'desert', vp: 4, fortification: 2, forceController: 'mli' },
      { name: 'Kidal', lon: 1.41, lat: 18.44, facility: 'fortress', terrain: 'mountain', vp: 4, fortification: 2 },
      { name: 'Menaka', lon: 2.4, lat: 15.92, facility: 'supply_hub', terrain: 'desert', vp: 2, fortification: 1 },
      { name: 'Niamey', lon: 2.12, lat: 13.51, facility: 'capital', terrain: 'urban', vp: 5, fortification: 1, forceController: 'ner' },
      { name: 'Tillaberi', lon: 1.45, lat: 14.21, facility: 'supply_hub', terrain: 'plains', vp: 2, fortification: 1 },
      { name: 'Agadez', lon: 7.99, lat: 16.97, facility: 'airbase', terrain: 'desert', vp: 3, fortification: 1, forceController: 'ner' },
      { name: 'Ouagadougou', lon: -1.52, lat: 12.37, facility: 'capital', terrain: 'urban', vp: 5, fortification: 1, forceController: 'bfa' },
      { name: 'Djibo', lon: -1.63, lat: 14.1, facility: 'fortress', terrain: 'desert', vp: 2, fortification: 1 },
      { name: 'Dori', lon: -0.03, lat: 14.03, facility: 'supply_hub', terrain: 'plains', vp: 2, fortification: 1 },
    ],
  },
  {
    id: 'venezuela',
    name: 'Venezuela, Caribbean & Essequibo',
    shortName: 'Venezuela',
    regionLabel: 'Southern Caribbean',
    centerLon: -65.5,
    centerLat: 9.2,
    minLon: -74.8,
    maxLon: -56.6,
    minLat: 3.8,
    maxLat: 13.8,
    hexSpacingDeg: 1.18,
    defaultZoom: 4.5,
    landmarks: [
      { name: 'Caracas', lon: -66.9, lat: 10.48, facility: 'capital', terrain: 'urban', vp: 6, fortification: 2, forceController: 'ven' },
      { name: 'Maracaibo', lon: -71.64, lat: 10.64, facility: 'refinery', terrain: 'coastal', vp: 4, fortification: 1, forceController: 'ven' },
      { name: 'Puerto Cabello', lon: -68.01, lat: 10.47, facility: 'port', terrain: 'coastal', vp: 3, fortification: 1, forceController: 'ven' },
      { name: 'Barcelona', lon: -64.69, lat: 10.14, facility: 'refinery', terrain: 'coastal', vp: 3, fortification: 0, forceController: 'ven' },
      { name: 'Ciudad Bolívar', lon: -63.55, lat: 8.12, facility: 'supply_hub', terrain: 'plains', vp: 3, fortification: 1, forceController: 'ven' },
      { name: 'Georgetown', lon: -58.16, lat: 6.8, facility: 'capital', terrain: 'coastal', vp: 5, fortification: 1, forceController: 'guy' },
      { name: 'Anna Regina', lon: -58.51, lat: 7.26, facility: 'supply_hub', terrain: 'forest', vp: 3, fortification: 1, forceController: 'guy' },
      { name: 'Lethem', lon: -59.8, lat: 3.38, facility: 'city', terrain: 'forest', vp: 2, fortification: 0, forceController: 'guy' },
      { name: 'Cúcuta', lon: -72.5, lat: 7.89, facility: 'supply_hub', terrain: 'mountain', vp: 3, fortification: 1, forceController: 'col' },
      { name: 'Bogotá', lon: -74.07, lat: 4.71, facility: 'capital', terrain: 'mountain', vp: 4, fortification: 1, forceController: 'col' },
      { name: 'Caribbean Stn', lon: -67.5, lat: 12.8, facility: 'chokepoint', terrain: 'water', vp: 3, fortification: 0 },
      { name: 'Stabroek Oil', lon: -57.4, lat: 8.2, facility: 'refinery', terrain: 'water', vp: 3, fortification: 0 },
    ],
  },
  {
    id: 'syria_iraq',
    name: 'Syria & Northern Iraq',
    shortName: 'Syria / Iraq',
    regionLabel: 'Fertile Crescent',
    centerLon: 39.8,
    centerLat: 35.1,
    minLon: 35.4,
    maxLon: 45.6,
    minLat: 32.0,
    maxLat: 37.8,
    hexSpacingDeg: 0.72,
    defaultZoom: 6.9,
    landmarks: [
      { name: 'Damascus', lon: 36.29, lat: 33.51, facility: 'capital', terrain: 'urban', vp: 6, fortification: 2 },
      { name: 'Aleppo', lon: 37.13, lat: 36.2, facility: 'city', terrain: 'urban', vp: 5, fortification: 2 },
      { name: 'Idlib', lon: 36.63, lat: 35.93, facility: 'fortress', terrain: 'mountain', vp: 4, fortification: 2 },
      { name: 'Latakia / Hmeimim', lon: 35.79, lat: 35.53, facility: 'airbase', terrain: 'coastal', vp: 4, fortification: 2 },
      { name: 'Homs', lon: 36.71, lat: 34.73, facility: 'supply_hub', terrain: 'plains', vp: 3, fortification: 1 },
      { name: 'Palmyra', lon: 38.28, lat: 34.56, facility: 'city', terrain: 'desert', vp: 2, fortification: 1 },
      { name: 'Raqqa', lon: 39.01, lat: 35.95, facility: 'city', terrain: 'desert', vp: 4, fortification: 1 },
      { name: 'Deir ez-Zor', lon: 40.14, lat: 35.33, facility: 'refinery', terrain: 'desert', vp: 3, fortification: 1 },
      { name: 'Mosul', lon: 43.13, lat: 36.34, facility: 'city', terrain: 'urban', vp: 5, fortification: 2 },
      { name: 'Erbil', lon: 44.01, lat: 36.19, facility: 'airbase', terrain: 'mountain', vp: 3, fortification: 1, forceController: 'irq' },
      { name: 'Baghdad', lon: 44.36, lat: 33.31, facility: 'capital', terrain: 'urban', vp: 5, fortification: 2, forceController: 'irq' },
      { name: 'Al-Tanf', lon: 38.67, lat: 33.51, facility: 'airbase', terrain: 'desert', vp: 2, fortification: 1, forceController: 'usa' },
    ],
  },
  {
    id: 'red_sea_sudan',
    name: 'Sudan, Yemen & Red Sea',
    shortName: 'Red Sea',
    regionLabel: 'Bab al-Mandeb',
    centerLon: 37.8,
    centerLat: 16.0,
    minLon: 28.0,
    maxLon: 47.6,
    minLat: 11.2,
    maxLat: 21.8,
    hexSpacingDeg: 1.25,
    defaultZoom: 4.1,
    landmarks: [
      { name: 'Khartoum', lon: 32.56, lat: 15.5, facility: 'capital', terrain: 'urban', vp: 6, fortification: 2 },
      { name: 'Port Sudan', lon: 37.22, lat: 19.61, facility: 'port', terrain: 'coastal', vp: 5, fortification: 1, forceController: 'sdn' },
      { name: 'Wad Madani', lon: 33.52, lat: 14.4, facility: 'supply_hub', terrain: 'plains', vp: 3, fortification: 1 },
      { name: 'El-Obeid', lon: 30.22, lat: 13.18, facility: 'city', terrain: 'desert', vp: 3, fortification: 1 },
      { name: "Sana'a", lon: 44.21, lat: 15.35, facility: 'capital', terrain: 'mountain', vp: 5, fortification: 3, forceController: 'hth' },
      { name: 'Hodeidah', lon: 42.95, lat: 14.8, facility: 'port', terrain: 'coastal', vp: 4, fortification: 2, forceController: 'hth' },
      { name: 'Aden', lon: 45.03, lat: 12.78, facility: 'port', terrain: 'coastal', vp: 3, fortification: 1, forceController: 'sau' },
      { name: 'Bab al-Mandeb', lon: 43.35, lat: 12.58, facility: 'chokepoint', terrain: 'water', vp: 5, fortification: 0 },
      { name: 'Djibouti Base', lon: 43.14, lat: 11.58, facility: 'airbase', terrain: 'coastal', vp: 3, fortification: 1, forceController: 'usa' },
      { name: 'Jeddah', lon: 39.19, lat: 21.48, facility: 'port', terrain: 'coastal', vp: 4, fortification: 1, forceController: 'sau' },
    ],
  },
  {
    id: 'taiwan',
    name: 'Taiwan Strait & East China Sea',
    shortName: 'Taiwan Strait',
    regionLabel: 'First Island Chain',
    centerLon: 119.8,
    centerLat: 24.4,
    minLon: 115.6,
    maxLon: 124.2,
    minLat: 21.3,
    maxLat: 27.6,
    hexSpacingDeg: 0.68,
    defaultZoom: 7.2,
    landmarks: [
      { name: 'Taipei', lon: 121.56, lat: 25.03, facility: 'capital', terrain: 'urban', vp: 6, fortification: 3, forceController: 'twn' },
      { name: 'Taichung', lon: 120.67, lat: 24.15, facility: 'city', terrain: 'urban', vp: 4, fortification: 2, forceController: 'twn' },
      { name: 'Kaohsiung', lon: 120.3, lat: 22.62, facility: 'port', terrain: 'urban', vp: 5, fortification: 2, forceController: 'twn' },
      { name: 'Hualien', lon: 121.6, lat: 23.98, facility: 'airbase', terrain: 'mountain', vp: 4, fortification: 3, forceController: 'twn' },
      { name: 'Penghu', lon: 119.57, lat: 23.57, facility: 'fortress', terrain: 'coastal', vp: 3, fortification: 2, forceController: 'twn' },
      { name: 'Xiamen', lon: 118.09, lat: 24.48, facility: 'port', terrain: 'urban', vp: 4, fortification: 1, forceController: 'chn' },
      { name: 'Fuzhou', lon: 119.3, lat: 26.07, facility: 'airbase', terrain: 'coastal', vp: 4, fortification: 1, forceController: 'chn' },
      { name: 'Shantou', lon: 116.68, lat: 23.35, facility: 'supply_hub', terrain: 'coastal', vp: 3, fortification: 1, forceController: 'chn' },
      { name: 'Strait Axis', lon: 119.5, lat: 24.5, facility: 'chokepoint', terrain: 'water', vp: 4, fortification: 0 },
    ],
  },
  {
    id: 'caucasus',
    name: 'South Caucasus — Karabakh',
    shortName: 'Caucasus',
    regionLabel: 'Baku & Yerevan',
    centerLon: 46.8,
    centerLat: 40.2,
    minLon: 43.8,
    maxLon: 50.4,
    minLat: 38.4,
    maxLat: 42.1,
    hexSpacingDeg: 0.56,
    defaultZoom: 8.6,
    landmarks: [
      { name: 'Baku', lon: 49.87, lat: 40.41, facility: 'capital', terrain: 'coastal', vp: 5, fortification: 1, forceController: 'aze' },
      { name: 'Ganja', lon: 46.36, lat: 40.68, facility: 'airbase', terrain: 'plains', vp: 3, fortification: 1, forceController: 'aze' },
      { name: 'Stepanakert', lon: 46.75, lat: 39.81, facility: 'fortress', terrain: 'mountain', vp: 4, fortification: 2 },
      { name: 'Shusha', lon: 46.75, lat: 39.76, facility: 'city', terrain: 'mountain', vp: 3, fortification: 2 },
      { name: 'Lachin', lon: 46.55, lat: 39.64, facility: 'supply_hub', terrain: 'mountain', vp: 3, fortification: 1 },
      { name: 'Yerevan', lon: 44.51, lat: 40.18, facility: 'capital', terrain: 'mountain', vp: 4, fortification: 1 },
      { name: 'Sangachal Ref.', lon: 49.45, lat: 40.18, facility: 'refinery', terrain: 'coastal', vp: 3, fortification: 1, forceController: 'aze' },
    ],
  },
];

export const THEATERS: Record<TheaterId, TheaterDef> = Object.fromEntries(
  THEATER_LIST.map((t) => [t.id, t])
) as Record<TheaterId, TheaterDef>;

// Deterministic pseudo-noise for natural elevation & terrain variety
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function inferTerrain(theaterId: TheaterId, lon: number, lat: number, isWater: boolean, elevation: number): TerrainType {
  if (isWater) return 'water';
  if (theaterId === 'sahel') {
    if (lat > 15.2) return elevation > 0.78 ? 'mountain' : 'desert';
    if (elevation > 0.85) return 'mountain';
    return 'plains';
  }
  if (theaterId === 'iran_gulf') {
    if (lat > 32.5 && lon > 45.5 && lon < 52.5 && elevation > 0.56) return 'mountain';
    if (lat < 31.2 && lon > 47.0 && lon < 49.3 && elevation < 0.36) return 'marsh';
    return elevation > 0.76 ? 'mountain' : 'desert';
  }
  if (theaterId === 'levant') {
    if (lat > 33.1 && lon > 35.3) return 'mountain';
    if (lat < 31.25 && lon > 34.4) return 'desert';
    if (lon < 35.0) return 'coastal';
    return elevation > 0.62 ? 'mountain' : 'plains';
  }
  if (theaterId === 'syria_iraq') {
    if (lat > 35.8 && lon > 42.5) return 'mountain';
    if (lat < 35.0 && lon > 37.2 && lon < 43.0) return 'desert';
    return elevation > 0.7 ? 'mountain' : 'plains';
  }
  if (theaterId === 'red_sea_sudan') {
    if (lon > 43.4 && lat > 13.0) return 'mountain';
    return elevation > 0.78 ? 'mountain' : 'desert';
  }
  if (theaterId === 'venezuela') {
    if (lon < -70.5 && lat < 9.5) return 'mountain';
    if (lat < 8.3 && lon > -63.0) return 'forest';
    if (elevation > 0.75) return 'forest';
    return 'plains';
  }
  if (theaterId === 'taiwan') {
    if (lon > 120.7 && lon < 121.6 && lat > 22.8 && lat < 24.8) return 'mountain';
    if (elevation > 0.65) return 'forest';
    return 'plains';
  }
  if (theaterId === 'caucasus') {
    if (elevation > 0.42) return 'mountain';
    return 'plains';
  }
  // ukraine
  if (lat > 50.8 && lon < 33.5) return elevation > 0.5 ? 'forest' : 'marsh';
  if (lat > 49.8 && elevation > 0.62) return 'forest';
  if (lat < 46.8 && lon > 32.0 && lon < 36.5) return 'steppe';
  return 'plains';
}

export function hexId(theaterId: TheaterId, q: number, r: number): string {
  return `${theaterId}:${q},${r}`;
}

export function hexDistance(q1: number, r1: number, q2: number, r2: number): number {
  const s1 = -q1 - r1;
  const s2 = -q2 - r2;
  return Math.max(Math.abs(q1 - q2), Math.abs(r1 - r2), Math.abs(s1 - s2));
}

export const HEX_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

// Convert pointy-top axial (q, r) to real (lon, lat) centered on theater
export function axialToLonLat(theater: TheaterDef, q: number, r: number): [number, number] {
  const cosLat = Math.cos((theater.centerLat * Math.PI) / 180);
  const dx = theater.hexSpacingDeg * (q + r / 2);
  const dy = theater.hexSpacingDeg * (Math.sqrt(3) / 2) * r * cosLat;
  return [theater.centerLon + dx, theater.centerLat + dy];
}

export function lonLatToAxial(theater: TheaterDef, lon: number, lat: number): [number, number] {
  const cosLat = Math.cos((theater.centerLat * Math.PI) / 180);
  const dx = lon - theater.centerLon;
  const dy = (lat - theater.centerLat) / cosLat;
  const size = theater.hexSpacingDeg;
  const r = dy / (size * (Math.sqrt(3) / 2));
  const q = dx / size - r / 2;
  // cube round
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return [rq, rr];
}

// Generate all hex cells across the 9 theaters snapped accurately onto real Natural Earth borders
let cachedBaseHexes: Record<string, HexCell> | null = null;

export function buildBaseTheaterHexes(): Record<string, HexCell> {
  if (cachedBaseHexes) {
    // Deep clone so scenarios mutate cleanly
    const clone: Record<string, HexCell> = {};
    for (const k in cachedBaseHexes) {
      clone[k] = { ...cachedBaseHexes[k] };
    }
    return clone;
  }

  const hexes: Record<string, HexCell> = {};

  for (const theater of THEATER_LIST) {
    const cosLat = Math.cos((theater.centerLat * Math.PI) / 180);
    const maxR = Math.ceil((theater.maxLat - theater.minLat) / (theater.hexSpacingDeg * 0.866 * cosLat) / 2) + 1;
    const maxQ = Math.ceil((theater.maxLon - theater.minLon) / theater.hexSpacingDeg / 2) + 2;

    for (let r = -maxR; r <= maxR; r++) {
      const rOffset = Math.floor(r / 2);
      for (let col = -maxQ; col <= maxQ; col++) {
        const q = col - rOffset;
        const [lon, lat] = axialToLonLat(theater, q, r);
        if (lon < theater.minLon || lon > theater.maxLon || lat < theater.minLat || lat > theater.maxLat) continue;

        const country = findCountryAt(lon, lat);
        const isWater = country === null;
        const elev = Math.min(1, Math.max(0.05, hash2(lon * 0.7, lat * 0.7) * 0.7 + hash2(lon * 1.9, lat * 1.9) * 0.3));
        const terrain = inferTerrain(theater.id, lon, lat, isWater, elev);
        const mappedFaction = country ? (FACTION_BY_ISO[country.id] ?? null) : null;

        const id = hexId(theater.id, q, r);
        hexes[id] = {
          id,
          theaterId: theater.id,
          q,
          r,
          lon,
          lat,
          terrain,
          elevation: isWater ? 0 : elev,
          owner: mappedFaction,
          controller: mappedFaction,
          originalCountry: country?.name,
          fortification: 0,
          integrity: 100,
          supplyLevel: isWater ? 0 : 75,
          vp: 0,
        };
      }
    }

    // Stamp authentic landmarks cleanly onto nearest hex
    for (const lm of theater.landmarks) {
      const [lq, lr] = lonLatToAxial(theater, lm.lon, lm.lat);
      let target = hexes[hexId(theater.id, lq, lr)];
      if (!target) {
        // fallback nearest existing
        let bestDist = Infinity;
        for (const key in hexes) {
          const h = hexes[key];
          if (h.theaterId !== theater.id) continue;
          const d = Math.hypot(h.lon - lm.lon, h.lat - lm.lat);
          if (d < bestDist) {
            bestDist = d;
            target = h;
          }
        }
      }
      if (target) {
        target.label = lm.name;
        target.facility = lm.facility;
        if (lm.terrain) target.terrain = lm.terrain;
        if (lm.vp) target.vp = Math.max(target.vp, lm.vp);
        if (lm.fortification !== undefined) target.fortification = lm.fortification;
        if (lm.forceController) {
          target.owner = lm.forceController;
          target.controller = lm.forceController;
        }
      }
    }
  }

  cachedBaseHexes = hexes;
  const clone: Record<string, HexCell> = {};
  for (const k in hexes) {
    clone[k] = { ...hexes[k] };
  }
  return clone;
}
