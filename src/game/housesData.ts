import type { DistrictId, PlayerHouseState } from './types.ts';

export type HouseExteriorStyle =
  | 'apartment_small'
  | 'suburban_cottage'
  | 'townhouse_modern'
  | 'family_garage'
  | 'harbor_warehouse'
  | 'industrial_loft'
  | 'cartel_mansion'
  | 'luxury_villa';

export interface InteriorRoomDef {
  id: string;
  name: string;
  floor: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorType: 'wood' | 'tile' | 'concrete' | 'carpet' | 'marble';
}

export interface InteriorStairDef {
  id: string;
  fromFloor: number;
  toFloor: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  dir: 'n' | 's' | 'e' | 'w';
}

export interface HouseDef {
  id: string;
  name: string;
  district: DistrictId;
  tier: number;
  isStarterHouse?: boolean;
  categoryLabel: string;
  price: number;
  minLevel: number;
  lotSizeSqm: number;
  livingAreaSqm: number;
  roomCount: number;
  floors: number;
  hasGarage: boolean;
  hasGarden: boolean;
  hasTerrace: boolean;
  maxFurniture: number;
  buildingCenter: { x: number; z: number };
  buildingSize: { w: number; d: number; h: number };
  doorPos: { x: number; z: number };
  signPos: { x: number; z: number };
  frontDir: 'n' | 's' | 'e' | 'w';
  exteriorStyle: HouseExteriorStyle;
  accentColor: string;
  wallColor: string;
  roofColor: string;
  description: string;
  features: string[];
  interiorBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  floorHeight: number;
  rooms: InteriorRoomDef[];
  stairs: InteriorStairDef[];
  exitDoorLocal: { x: number; z: number };
  spawnLocal: { x: number; z: number };
}

export type FurnitureCategory =
  | 'seating'
  | 'tables'
  | 'beds'
  | 'storage'
  | 'grow'
  | 'lab'
  | 'kitchen'
  | 'decor';

export interface FurnitureItemDef {
  id: string;
  name: string;
  category: FurnitureCategory;
  price: number;
  size: { w: number; d: number; h: number };
  description: string;
  color: string;
  isPot?: boolean;
  potSpeedMultiplier?: number;
  potYieldBonus?: number;
  isMixer?: boolean;
}

export const HOUSES: HouseDef[] = [
  {
    id: 'house_downtown',
    name: 'Kleine Downtown-Wohnung',
    district: 'downtown',
    tier: 1,
    isStarterHouse: true,
    categoryLabel: 'Start-Haus · Kostenloses Zuhause',
    price: 0,
    minLevel: 1,
    lotSizeSqm: 95,
    livingAreaSqm: 38,
    roomCount: 1,
    floors: 1,
    hasGarage: false,
    hasGarden: false,
    hasTerrace: false,
    maxFurniture: 18,
    buildingCenter: { x: -118, z: -200 },
    buildingSize: { w: 14, d: 10, h: 6.4 },
    doorPos: { x: -109.5, z: -200 },
    signPos: { x: -107.6, z: -195.6 },
    frontDir: 'e',
    exteriorStyle: 'apartment_small',
    accentColor: '#10b981',
    wallColor: '#8b4528',
    roofColor: '#27272a',
    description:
      'Günstiges Einraum-Apartment mitten in Downtown. Kompakt, unauffällig und perfekt für deinen ersten Blumentopf und Mixer.',
    features: ['1 Wohnstudio mit Kochnische', 'Unauffälliger Hinterhof-Eingang', 'Platz für bis zu 18 Möbelstücke'],
    interiorBounds: { minX: -5, maxX: 5, minZ: -4, maxZ: 4 },
    floorHeight: 3.4,
    rooms: [
      { id: 'studio', name: 'Wohnstudio', floor: 0, minX: -5, maxX: 5, minZ: -4, maxZ: 4, floorType: 'wood' },
    ],
    stairs: [],
    exitDoorLocal: { x: 0, z: 3.6 },
    spawnLocal: { x: 0, z: 2.1 },
  },
  {
    id: 'house_vorstadt',
    name: 'Kleines Vorstadthaus „Birkenweg“',
    district: 'vorstadt',
    tier: 2,
    categoryLabel: 'Kleines Haus · Garten',
    price: 2100,
    minLevel: 1,
    lotSizeSqm: 260,
    livingAreaSqm: 82,
    roomCount: 3,
    floors: 1,
    hasGarage: false,
    hasGarden: true,
    hasTerrace: false,
    maxFurniture: 28,
    buildingCenter: { x: -260, z: -136 },
    buildingSize: { w: 16, d: 14, h: 7.4 },
    doorPos: { x: -249.5, z: -136 },
    signPos: { x: -247.4, z: -131.2 },
    frontDir: 'e',
    exteriorStyle: 'suburban_cottage',
    accentColor: '#22c55e',
    wallColor: '#e7dfd3',
    roofColor: '#7c2d12',
    description:
      'Gepflegtes Einfamilienhaus mit Vorgarten und Holzveranda in der ruhigen Vorstadt. Drei helle Räume bieten reichlich Stellfläche.',
    features: ['3 getrennte Zimmer (Wohnraum, Schlafzimmer, Küche)', 'Eingezäunter Vorgarten', 'Platz für 28 Einrichtungsgegenstände'],
    interiorBounds: { minX: -7.5, maxX: 7.5, minZ: -5.5, maxZ: 5.5 },
    floorHeight: 3.5,
    rooms: [
      { id: 'living', name: 'Wohnzimmer', floor: 0, minX: -7.5, maxX: 1, minZ: -5.5, maxZ: 5.5, floorType: 'wood' },
      { id: 'bedroom', name: 'Schlafzimmer', floor: 0, minX: 1, maxX: 7.5, minZ: -5.5, maxZ: 0.5, floorType: 'carpet' },
      { id: 'kitchen', name: 'Küche & Flur', floor: 0, minX: 1, maxX: 7.5, minZ: 0.5, maxZ: 5.5, floorType: 'tile' },
    ],
    stairs: [],
    exitDoorLocal: { x: 4.2, z: 5.1 },
    spawnLocal: { x: 4.2, z: 3.6 },
  },
  {
    id: 'house_geschaeft',
    name: 'Stadthaus „Meridian“',
    district: 'geschaeftsviertel',
    tier: 3,
    categoryLabel: 'Mittelgroßes Haus · 2 Etagen',
    price: 4600,
    minLevel: 2,
    lotSizeSqm: 340,
    livingAreaSqm: 145,
    roomCount: 4,
    floors: 2,
    hasGarage: false,
    hasGarden: false,
    hasTerrace: true,
    maxFurniture: 40,
    buildingCenter: { x: 24, z: -136 },
    buildingSize: { w: 18, d: 16, h: 10.6 },
    doorPos: { x: 13.5, z: -136 },
    signPos: { x: 11.4, z: -131 },
    frontDir: 'w',
    exteriorStyle: 'townhouse_modern',
    accentColor: '#06b6d4',
    wallColor: '#334155',
    roofColor: '#0f172a',
    description:
      'Modernes zweistöckiges Stadthaus im Geschäftsviertel mit großer Glasfront, Dachterrasse und separatem Arbeitszimmer.',
    features: ['2 begehbare Etagen mit Treppe', '4 großzügige Räume + Terrasse', 'Bis zu 40 Möbel & Grow-Stationen'],
    interiorBounds: { minX: -9, maxX: 9, minZ: -6.5, maxZ: 6.5 },
    floorHeight: 3.6,
    rooms: [
      { id: 'salon', name: 'Salon', floor: 0, minX: -9, maxX: 2, minZ: -6.5, maxZ: 6.5, floorType: 'wood' },
      { id: 'dining', name: 'Küche & Lounge', floor: 0, minX: 2, maxX: 9, minZ: -6.5, maxZ: 6.5, floorType: 'tile' },
      { id: 'office_up', name: 'Arbeitszimmer (OG)', floor: 1, minX: -9, maxX: 1, minZ: -6.5, maxZ: 6.5, floorType: 'wood' },
      { id: 'suite_up', name: 'Obergeschoss-Suite', floor: 1, minX: 1, maxX: 9, minZ: -6.5, maxZ: 6.5, floorType: 'carpet' },
    ],
    stairs: [
      { id: 'st_ges_1', fromFloor: 0, toFloor: 1, x: -7.2, z: -3.2, width: 2.2, depth: 5.2, dir: 'n' },
    ],
    exitDoorLocal: { x: 0, z: 6.1 },
    spawnLocal: { x: 0, z: 4.4 },
  },
  {
    id: 'house_westside',
    name: 'Großes Kiez-Haus „Oakwood“',
    district: 'westside',
    tier: 4,
    categoryLabel: 'Großes Haus · Garage & Garten',
    price: 7800,
    minLevel: 2,
    lotSizeSqm: 540,
    livingAreaSqm: 220,
    roomCount: 5,
    floors: 2,
    hasGarage: true,
    hasGarden: true,
    hasTerrace: false,
    maxFurniture: 54,
    buildingCenter: { x: -260, z: 75 },
    buildingSize: { w: 20, d: 18, h: 10.6 },
    doorPos: { x: -248, z: 75 },
    signPos: { x: -245.6, z: 79.8 },
    frontDir: 'e',
    exteriorStyle: 'family_garage',
    accentColor: '#f59e0b',
    wallColor: '#9a3412',
    roofColor: '#292524',
    description:
      'Stattliches Backsteinhaus in der Westside mit angebauter Garage, eigenem Garten und großem zweistöckigem Wohnbereich.',
    features: ['Angebaute Garage mit Werkplatz', 'Gartenanlage & Veranda', '5 Zimmer auf 2 Etagen (54 Möbel)'],
    interiorBounds: { minX: -11, maxX: 11, minZ: -7.5, maxZ: 7.5 },
    floorHeight: 3.6,
    rooms: [
      { id: 'hall', name: 'Großes Wohnzimmer', floor: 0, minX: -11, maxX: 2, minZ: -7.5, maxZ: 7.5, floorType: 'wood' },
      { id: 'garage_wing', name: 'Innen-Garage', floor: 0, minX: 2, maxX: 11, minZ: -7.5, maxZ: 1, floorType: 'concrete' },
      { id: 'kitchen_w', name: 'Wohnküche', floor: 0, minX: 2, maxX: 11, minZ: 1, maxZ: 7.5, floorType: 'tile' },
      { id: 'master_up', name: 'Master-Suite (OG)', floor: 1, minX: -11, maxX: 1, minZ: -7.5, maxZ: 7.5, floorType: 'carpet' },
      { id: 'studio_up', name: 'Heimstudio (OG)', floor: 1, minX: 1, maxX: 11, minZ: -7.5, maxZ: 7.5, floorType: 'wood' },
    ],
    stairs: [
      { id: 'st_wes_1', fromFloor: 0, toFloor: 1, x: -9.2, z: -3.8, width: 2.3, depth: 5.4, dir: 'n' },
    ],
    exitDoorLocal: { x: -3.5, z: 7.1 },
    spawnLocal: { x: -3.5, z: 5.2 },
  },
  {
    id: 'house_hafen',
    name: 'Große Hafen-Lagerhalle „Pier 9“',
    district: 'hafen',
    tier: 5,
    categoryLabel: 'Große Lagerhalle · Hochdecke',
    price: 12500,
    minLevel: 3,
    lotSizeSqm: 720,
    livingAreaSqm: 380,
    roomCount: 4,
    floors: 2,
    hasGarage: true,
    hasGarden: false,
    hasTerrace: false,
    maxFurniture: 75,
    buildingCenter: { x: -118, z: 75 },
    buildingSize: { w: 24, d: 22, h: 11.6 },
    doorPos: { x: -104, z: 75 },
    signPos: { x: -101.6, z: 80.6 },
    frontDir: 'e',
    exteriorStyle: 'harbor_warehouse',
    accentColor: '#0ea5e9',
    wallColor: '#334155',
    roofColor: '#1e293b',
    description:
      'Riesige Hafenhalle mit extrem hohen Decken, Rolltor, Bürobereich und stählerner Mezzanin-Galerie. Ideal für große Plantagen und Mixer-Reihen.',
    features: ['Riesige offene Hallenfläche (380 m²)', 'Stahl-Mezzanin im Obergeschoss', 'Bürobereich & Verladezone (75 Stellplätze)'],
    interiorBounds: { minX: -14, maxX: 14, minZ: -10, maxZ: 10 },
    floorHeight: 4.2,
    rooms: [
      { id: 'main_floor', name: 'Große Lagerhalle', floor: 0, minX: -14, maxX: 6, minZ: -10, maxZ: 10, floorType: 'concrete' },
      { id: 'office_dock', name: 'Hafen-Büro', floor: 0, minX: 6, maxX: 14, minZ: -10, maxZ: 10, floorType: 'wood' },
      { id: 'mezzanine', name: 'Mezzanin-Galerie (OG)', floor: 1, minX: -14, maxX: 14, minZ: -10, maxZ: 10, floorType: 'concrete' },
    ],
    stairs: [
      { id: 'st_haf_1', fromFloor: 0, toFloor: 1, x: -11.5, z: -4.5, width: 2.5, depth: 6.2, dir: 'n' },
    ],
    exitDoorLocal: { x: 0, z: 9.5 },
    spawnLocal: { x: 0, z: 7.4 },
  },
  {
    id: 'house_industrie',
    name: 'Industrie-Loft & Werkhalle',
    district: 'industrie',
    tier: 6,
    categoryLabel: 'Werkhalle & Loft · 2 Etagen',
    price: 16500,
    minLevel: 3,
    lotSizeSqm: 840,
    livingAreaSqm: 430,
    roomCount: 5,
    floors: 2,
    hasGarage: true,
    hasGarden: false,
    hasTerrace: true,
    maxFurniture: 85,
    buildingCenter: { x: 118, z: 75 },
    buildingSize: { w: 26, d: 22, h: 13.0 },
    doorPos: { x: 103, z: 75 },
    signPos: { x: 100.8, z: 80.8 },
    frontDir: 'w',
    exteriorStyle: 'industrial_loft',
    accentColor: '#f97316',
    wallColor: '#52525b',
    roofColor: '#27272a',
    description:
      'Backstein-Fabrikloft im Industriegebiet mit separatem Laborflügel, Werkstatt-Garage, Chefbüro und Dachterrasse.',
    features: ['Industrie-Halle + separater Labor-Flügel', 'Stahlträger-Loft im Obergeschoss', '85 Möbel- & Produktionsplätze'],
    interiorBounds: { minX: -15, maxX: 15, minZ: -10.5, maxZ: 10.5 },
    floorHeight: 4.1,
    rooms: [
      { id: 'factory_hall', name: 'Werkhalle', floor: 0, minX: -15, maxX: 3, minZ: -10.5, maxZ: 10.5, floorType: 'concrete' },
      { id: 'lab_wing', name: 'Labor-Flügel', floor: 0, minX: 3, maxX: 15, minZ: -10.5, maxZ: 2, floorType: 'tile' },
      { id: 'workshop_garage', name: 'Werkstatt-Garage', floor: 0, minX: 3, maxX: 15, minZ: 2, maxZ: 10.5, floorType: 'concrete' },
      { id: 'loft_up', name: 'Industrie-Loft (OG)', floor: 1, minX: -15, maxX: 15, minZ: -10.5, maxZ: 10.5, floorType: 'wood' },
    ],
    stairs: [
      { id: 'st_ind_1', fromFloor: 0, toFloor: 1, x: -12.8, z: -4.8, width: 2.5, depth: 6.2, dir: 'n' },
    ],
    exitDoorLocal: { x: -4, z: 10.0 },
    spawnLocal: { x: -4, z: 7.8 },
  },
  {
    id: 'house_benzie',
    name: 'Kartell-Herrenhaus „El Dorado“',
    district: 'benzie_viertel',
    tier: 7,
    categoryLabel: 'Herrenhaus · 6 Zimmer',
    price: 24000,
    minLevel: 4,
    lotSizeSqm: 1150,
    livingAreaSqm: 510,
    roomCount: 6,
    floors: 2,
    hasGarage: true,
    hasGarden: true,
    hasTerrace: true,
    maxFurniture: 95,
    buildingCenter: { x: 260, z: 75 },
    buildingSize: { w: 26, d: 24, h: 14.0 },
    doorPos: { x: 245, z: 75 },
    signPos: { x: 242.8, z: 81.2 },
    frontDir: 'w',
    exteriorStyle: 'cartel_mansion',
    accentColor: '#dc2626',
    wallColor: '#451a1d',
    roofColor: '#7f1d1d',
    description:
      'Prunkvolles Herrenhaus im Benzie-Viertel mit Marmor-Foyer, Bankettsaal, Tresor-Suite, Sicherheitsgarage und Gartenanlage.',
    features: ['6 repräsentative Zimmer auf 2 Etagen', 'Marmor-Atrium & Sicherheitsgarage', '95 Stellplätze für Luxus-Interieur & Labore'],
    interiorBounds: { minX: -16, maxX: 16, minZ: -11.5, maxZ: 11.5 },
    floorHeight: 3.9,
    rooms: [
      { id: 'foyer', name: 'Marmor-Foyer', floor: 0, minX: -16, maxX: 0, minZ: -11.5, maxZ: 11.5, floorType: 'marble' },
      { id: 'banquet', name: 'Bankettsaal', floor: 0, minX: 0, maxX: 16, minZ: -11.5, maxZ: 2, floorType: 'wood' },
      { id: 'sec_garage', name: 'Sicherheitsgarage', floor: 0, minX: 0, maxX: 16, minZ: 2, maxZ: 11.5, floorType: 'concrete' },
      { id: 'gallery_up', name: 'Kartell-Galerie (OG)', floor: 1, minX: -16, maxX: 2, minZ: -11.5, maxZ: 11.5, floorType: 'carpet' },
      { id: 'vault_up', name: 'Tresor-Suite (OG)', floor: 1, minX: 2, maxX: 16, minZ: -11.5, maxZ: 11.5, floorType: 'marble' },
    ],
    stairs: [
      { id: 'st_ben_1', fromFloor: 0, toFloor: 1, x: -13.5, z: -5.2, width: 2.6, depth: 6.0, dir: 'n' },
    ],
    exitDoorLocal: { x: -6, z: 11.0 },
    spawnLocal: { x: -6, z: 8.6 },
  },
  {
    id: 'house_luxus',
    name: 'High-Society Luxusvilla „Belvedere“',
    district: 'luxusviertel',
    tier: 8,
    categoryLabel: 'Luxusvilla · 3 Etagen & Pool',
    price: 38000,
    minLevel: 4,
    lotSizeSqm: 1650,
    livingAreaSqm: 680,
    roomCount: 7,
    floors: 3,
    hasGarage: true,
    hasGarden: true,
    hasTerrace: true,
    maxFurniture: 120,
    buildingCenter: { x: 260, z: -200 },
    buildingSize: { w: 30, d: 28, h: 15.6 },
    doorPos: { x: 243, z: -200 },
    signPos: { x: 240.6, z: -193.4 },
    frontDir: 'w',
    exteriorStyle: 'luxury_villa',
    accentColor: '#a855f7',
    wallColor: '#f8fafc',
    roofColor: '#1e1b4b',
    description:
      'Das prestigeträchtigste Anwesen der gesamten Stadt: Dreistöckige Luxusvilla mit Pool-Garten, Doppelgarage, Marmor-Atrium und Penthouse-Dachterrasse.',
    features: ['3 begehbare Etagen (680 m² Wohnfläche)', 'Doppelgarage, Garten & Pool-Terrasse', '120 Stellplätze & 7 exklusive Räume'],
    interiorBounds: { minX: -18, maxX: 18, minZ: -13, maxZ: 13 },
    floorHeight: 3.9,
    rooms: [
      { id: 'atrium', name: 'Marmor-Atrium', floor: 0, minX: -18, maxX: 2, minZ: -13, maxZ: 13, floorType: 'marble' },
      { id: 'designer_kitchen', name: 'Designer-Küche', floor: 0, minX: 2, maxX: 18, minZ: -13, maxZ: 1, floorType: 'tile' },
      { id: 'double_garage', name: 'Doppelgarage', floor: 0, minX: 2, maxX: 18, minZ: 1, maxZ: 13, floorType: 'concrete' },
      { id: 'vip_lounge', name: 'VIP-Salon (1. OG)', floor: 1, minX: -18, maxX: 2, minZ: -13, maxZ: 13, floorType: 'carpet' },
      { id: 'master_wing', name: 'Master-Flügel (1. OG)', floor: 1, minX: 2, maxX: 18, minZ: -13, maxZ: 13, floorType: 'wood' },
      { id: 'penthouse_top', name: 'Penthouse & Terrasse (2. OG)', floor: 2, minX: -18, maxX: 18, minZ: -13, maxZ: 13, floorType: 'marble' },
    ],
    stairs: [
      { id: 'st_lux_1', fromFloor: 0, toFloor: 1, x: -15.4, z: -5.8, width: 2.6, depth: 6.2, dir: 'n' },
      { id: 'st_lux_2', fromFloor: 1, toFloor: 2, x: -15.4, z: 3.5, width: 2.6, depth: 6.2, dir: 's' },
    ],
    exitDoorLocal: { x: -6, z: 12.4 },
    spawnLocal: { x: -6, z: 9.8 },
  },
];

export const HOUSE_BY_ID: Record<string, HouseDef> = Object.fromEntries(HOUSES.map((h) => [h.id, h]));

export const FURNITURE_CATALOG: Record<string, FurnitureItemDef> = {
  pot_basic: {
    id: 'pot_basic',
    name: 'Blumentopf „Klassik“',
    category: 'grow',
    price: 120,
    size: { w: 0.9, d: 0.9, h: 0.85 },
    description: 'Terrakotta-Pflanztopf für alle Samen-Sorten. Produziert frische Ernte im eigenen Haus.',
    color: '#b45309',
    isPot: true,
    potSpeedMultiplier: 1.0,
    potYieldBonus: 0,
  },
  pot_hydro: {
    id: 'pot_hydro',
    name: 'Hydroponik-Blumentopf „Pro“',
    category: 'grow',
    price: 340,
    size: { w: 1.0, d: 1.0, h: 1.1 },
    description: 'Beleuchtetes Hydro-System mit 60% schnellerem Wachstum und +1 Bonus-Ertrag.',
    color: '#06b6d4',
    isPot: true,
    potSpeedMultiplier: 1.6,
    potYieldBonus: 1,
  },
  mixer_lab: {
    id: 'mixer_lab',
    name: 'Labor-Mixer Station',
    category: 'lab',
    price: 480,
    size: { w: 1.6, d: 0.9, h: 1.35 },
    description: 'Präzisions-Mixer zur Veredelung von bis zu 4 Zutaten in wertvolle Premium-Mischungen.',
    color: '#38bdf8',
    isMixer: true,
  },
  sofa_modern: {
    id: 'sofa_modern',
    name: 'Designer-Sofa',
    category: 'seating',
    price: 180,
    size: { w: 2.4, d: 1.0, h: 0.9 },
    description: 'Gemütliches 3-Sitzer Stoffsofa für Wohnzimmer und Lounges.',
    color: '#475569',
  },
  armchair_leather: {
    id: 'armchair_leather',
    name: 'Leder-Sessel',
    category: 'seating',
    price: 110,
    size: { w: 1.05, d: 1.0, h: 0.95 },
    description: 'Klassischer Lounge-Sessel aus dunklem Echtleder.',
    color: '#78350f',
  },
  chair_office: {
    id: 'chair_office',
    name: 'Büro- & Esstischstuhl',
    category: 'seating',
    price: 75,
    size: { w: 0.65, d: 0.65, h: 0.95 },
    description: 'Ergonomischer Stuhl passend zu Esstisch oder Schreibtisch.',
    color: '#1e293b',
  },
  table_wood: {
    id: 'table_wood',
    name: 'Eichen-Esstisch',
    category: 'tables',
    price: 130,
    size: { w: 2.0, d: 1.1, h: 0.8 },
    description: 'Massiver Holztisch für Küche, Essbereich oder Besprechungen.',
    color: '#92400e',
  },
  desk_office: {
    id: 'desk_office',
    name: 'Chef-Schreibtisch',
    category: 'tables',
    price: 190,
    size: { w: 2.1, d: 0.95, h: 0.8 },
    description: 'Moderner Schreibtisch mit Metallrahmen und Monitor-Ablage.',
    color: '#27272a',
  },
  bed_single: {
    id: 'bed_single',
    name: 'Einzelbett',
    category: 'beds',
    price: 160,
    size: { w: 1.3, d: 2.1, h: 0.75 },
    description: 'Kompaktes Bett für Studios und Gästezimmer.',
    color: '#334155',
  },
  bed_king: {
    id: 'bed_king',
    name: 'King-Size Luxusbett',
    category: 'beds',
    price: 420,
    size: { w: 2.2, d: 2.3, h: 0.95 },
    description: 'Breites Doppelbett mit gepolstertem Kopfteil und Nachttischen.',
    color: '#581c87',
  },
  shelf_storage: {
    id: 'shelf_storage',
    name: 'Schwerlast-Regal',
    category: 'storage',
    price: 140,
    size: { w: 1.8, d: 0.65, h: 2.1 },
    description: 'Stabiles Metallregal für Vorräte, Kisten und Werkzeug.',
    color: '#64748b',
  },
  wardrobe_classic: {
    id: 'wardrobe_classic',
    name: 'Kleiderschrank',
    category: 'storage',
    price: 210,
    size: { w: 1.7, d: 0.7, h: 2.1 },
    description: 'Zweitüriger Holzschrank mit viel Stauraum.',
    color: '#713f12',
  },
  safe_steel: {
    id: 'safe_steel',
    name: 'Stahl-Tresor',
    category: 'storage',
    price: 450,
    size: { w: 0.95, d: 0.85, h: 1.35 },
    description: 'Massiver Sicherheitstresor für Bargeld und geheime Akten.',
    color: '#18181b',
  },
  kitchen_unit: {
    id: 'kitchen_unit',
    name: 'Einbauküche mit Theke',
    category: 'kitchen',
    price: 380,
    size: { w: 2.8, d: 0.85, h: 1.0 },
    description: 'Komplette Küchenzeile mit Spüle, Kochfeld und Arbeitsplatte.',
    color: '#cbd5e1',
  },
  tv_stand: {
    id: 'tv_stand',
    name: 'Smart-TV & Lowboard',
    category: 'decor',
    price: 260,
    size: { w: 2.1, d: 0.6, h: 1.35 },
    description: 'Großer Flachbildschirm auf modernem Sideboard.',
    color: '#0f172a',
  },
  lamp_floor: {
    id: 'lamp_floor',
    name: 'Stehlampe Warmweiß',
    category: 'decor',
    price: 85,
    size: { w: 0.5, d: 0.5, h: 1.85 },
    description: 'Stilvolle Stehlampe für gemütliche Raumbeleuchtung.',
    color: '#fbbf24',
  },
  rug_persian: {
    id: 'rug_persian',
    name: 'Design-Teppich',
    category: 'decor',
    price: 150,
    size: { w: 3.2, d: 2.2, h: 0.05 },
    description: 'Großer gewebter Teppich zur optischen Raumgestaltung.',
    color: '#991b1b',
  },
  // Shop ID Aliases
  f_sofa: { id: 'sofa_modern', name: 'Designer-Sofa', category: 'seating', price: 180, size: { w: 2.4, d: 1.0, h: 0.9 }, description: 'Gemütliches 3-Sitzer Stoffsofa.', color: '#475569' },
  f_armchair: { id: 'armchair_leather', name: 'Leder-Sessel', category: 'seating', price: 110, size: { w: 1.05, d: 1.0, h: 0.95 }, description: 'Klassischer Lounge-Sessel.', color: '#78350f' },
  f_chair: { id: 'chair_office', name: 'Büro- & Esstischstuhl', category: 'seating', price: 75, size: { w: 0.65, d: 0.65, h: 0.95 }, description: 'Ergonomischer Stuhl.', color: '#1e293b' },
  f_table: { id: 'table_wood', name: 'Eichen-Esstisch', category: 'tables', price: 130, size: { w: 2.0, d: 1.1, h: 0.8 }, description: 'Massiver Holztisch.', color: '#92400e' },
  f_desk: { id: 'desk_office', name: 'Chef-Schreibtisch', category: 'tables', price: 190, size: { w: 2.1, d: 0.95, h: 0.8 }, description: 'Moderner Schreibtisch.', color: '#27272a' },
  f_bed_single: { id: 'bed_single', name: 'Einzelbett', category: 'beds', price: 160, size: { w: 1.3, d: 2.1, h: 0.75 }, description: 'Kompaktes Bett.', color: '#334155' },
  f_bed_king: { id: 'bed_king', name: 'King-Size Luxusbett', category: 'beds', price: 420, size: { w: 2.2, d: 2.3, h: 0.95 }, description: 'Breites Doppelbett.', color: '#581c87' },
  f_shelf: { id: 'shelf_storage', name: 'Schwerlast-Regal', category: 'storage', price: 140, size: { w: 1.8, d: 0.65, h: 2.1 }, description: 'Stabiles Metallregal.', color: '#64748b' },
  f_wardrobe: { id: 'wardrobe_classic', name: 'Kleiderschrank', category: 'storage', price: 210, size: { w: 1.7, d: 0.7, h: 2.1 }, description: 'Zweitüriger Holzschrank.', color: '#713f12' },
  f_safe: { id: 'safe_steel', name: 'Stahl-Tresor', category: 'storage', price: 450, size: { w: 0.95, d: 0.85, h: 1.35 }, description: 'Massiver Sicherheitstresor.', color: '#18181b' },
  f_kitchen: { id: 'kitchen_unit', name: 'Einbauküche mit Theke', category: 'kitchen', price: 380, size: { w: 2.8, d: 0.85, h: 1.0 }, description: 'Komplette Küchenzeile.', color: '#cbd5e1' },
  f_tv: { id: 'tv_stand', name: 'Smart-TV & Lowboard', category: 'decor', price: 260, size: { w: 2.1, d: 0.6, h: 1.35 }, description: 'Großer Flachbildschirm.', color: '#0f172a' },
  f_lamp: { id: 'lamp_floor', name: 'Stehlampe Warmweiß', category: 'decor', price: 85, size: { w: 0.5, d: 0.5, h: 1.85 }, description: 'Stilvolle Stehlampe.', color: '#fbbf24' },
  f_rug: { id: 'rug_persian', name: 'Design-Teppich', category: 'decor', price: 150, size: { w: 3.2, d: 2.2, h: 0.05 }, description: 'Großer gewebter Teppich.', color: '#991b1b' },
  pot_hydro_shop: { id: 'pot_hydro', name: 'Hydroponik-Blumentopf „Pro“', category: 'grow', price: 340, size: { w: 1.0, d: 1.0, h: 1.1 }, description: 'Beleuchtetes Hydro-System.', color: '#06b6d4', isPot: true, potSpeedMultiplier: 1.6, potYieldBonus: 1 },
};

export const FURNITURE_LIST: FurnitureItemDef[] = Object.values(FURNITURE_CATALOG).filter(
  (f, idx, arr) => arr.findIndex((x) => x.id === f.id) === idx
);

export interface SeedGrowDef {
  seedId: string;
  yieldItemId: string;
  baseGrowSec: number;
  baseYieldQty: number;
}

export const SEED_GROW_CONFIG: Record<string, SeedGrowDef> = {
  samen_gruen: { seedId: 'samen_gruen', yieldItemId: 'gruenes_kraut', baseGrowSec: 18, baseYieldQty: 3 },
  s_og_kush: { seedId: 'samen_gruen', yieldItemId: 'gruenes_kraut', baseGrowSec: 18, baseYieldQty: 3 },
  samen_sour_diesel: { seedId: 'samen_sour_diesel', yieldItemId: 'gruenes_kraut', baseGrowSec: 22, baseYieldQty: 4 },
  s_sour_diesel: { seedId: 'samen_sour_diesel', yieldItemId: 'gruenes_kraut', baseGrowSec: 22, baseYieldQty: 4 },
  samen_purple_haze: { seedId: 'samen_purple_haze', yieldItemId: 'gold_harz', baseGrowSec: 26, baseYieldQty: 3 },
  s_purple_haze: { seedId: 'samen_purple_haze', yieldItemId: 'gold_harz', baseGrowSec: 26, baseYieldQty: 3 },
  samen_white_widow: { seedId: 'samen_white_widow', yieldItemId: 'gold_harz', baseGrowSec: 30, baseYieldQty: 4 },
  s_white_widow: { seedId: 'samen_white_widow', yieldItemId: 'gold_harz', baseGrowSec: 30, baseYieldQty: 4 },
  samen_blue_dream: { seedId: 'samen_blue_dream', yieldItemId: 'neon_pulver', baseGrowSec: 34, baseYieldQty: 3 },
  s_blue_dream: { seedId: 'samen_blue_dream', yieldItemId: 'neon_pulver', baseGrowSec: 34, baseYieldQty: 3 },
  samen_gorilla_glue: { seedId: 'samen_gorilla_glue', yieldItemId: 'synthetik_kristall', baseGrowSec: 40, baseYieldQty: 3 },
  s_gorilla_glue: { seedId: 'samen_gorilla_glue', yieldItemId: 'synthetik_kristall', baseGrowSec: 40, baseYieldQty: 3 },
};

export function createInitialPlayerHouses(): Record<string, PlayerHouseState> {
  const out: Record<string, PlayerHouseState> = {};
  const now = Date.now();
  for (const h of HOUSES) {
    out[h.id] = {
      houseId: h.id,
      owned: Boolean(h.isStarterHouse),
      purchasedAt: h.isStarterHouse ? now : undefined,
      furniture: [],
      allowedVisitors: [],
      isPublicToWorld: false,
    };
  }
  return out;
}

export function clampInsideHouse(
  house: HouseDef,
  x: number,
  z: number,
  margin = 0.65
): { x: number; z: number } {
  const minX = house.interiorBounds.minX + margin;
  const maxX = house.interiorBounds.maxX - margin;
  const minZ = house.interiorBounds.minZ + margin;
  const maxZ = house.interiorBounds.maxZ - margin;
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    z: Math.max(minZ, Math.min(maxZ, z)),
  };
}
