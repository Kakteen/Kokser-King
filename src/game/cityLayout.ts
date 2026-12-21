import { DISTRICTS, PROPERTIES, WORLD_HALF_SIZE, getDistrictAt } from './gameData';
import { HOUSES } from './housesData';
import { WORLD_SHOPS } from './shopsData';
import { DEALERSHIP_WALL_COLLIDERS } from './vehiclesData';
import { resolveRoundaboutObstacleCollisions } from './roundabouts';
import { DistrictId, FactionId } from './types';

export type BuildingStyle =
  | 'brick'
  | 'concrete'
  | 'glass'
  | 'industrial'
  | 'warehouse'
  | 'cartel'
  | 'comic_cottage'
  | 'comic_modern'
  | 'comic_garage_home'
  | 'comic_villa'
  | 'comic_townhouse'
  | 'comic_garden_home'
  | 'comic_apartment'
  | 'comic_corner_shop';

export interface CityBuilding {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  district: DistrictId;
  style: BuildingStyle;
  color: string;
  accentColor: string;
  hasNeon?: boolean;
  isOwnedProperty?: boolean;
  propertyId?: string;
  isBenzieHq?: boolean;
  faction?: FactionId;
  frontDir?: 'n' | 's' | 'e' | 'w';
}

export interface RoadSegment {
  x: number;
  z: number;
  w: number;
  d: number;
  axis: 'x' | 'z';
}

export interface AtmPoint {
  id: string;
  name: string;
  x: number;
  z: number;
  district: DistrictId;
}

export interface PropCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface PolicePatrolRoute {
  id: string;
  waypoints: { x: number; z: number }[];
  isCar: boolean;
}

export interface CartelPatrolRoute {
  id: string;
  isVehicle: boolean;
  district: DistrictId;
  waypoints: { x: number; z: number }[];
}

export interface DistrictGateDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  districtA: DistrictId;
  districtB: DistrictId;
}

// 8-District Road Grid spanning [-280, +280] (560m x 560m)
// Every district (140m x 280m) features a clean 3x5 city block avenue grid.
export const ROADS: RoadSegment[] = [
  // North-South Avenues
  { x: 0, z: 0, w: 13, d: 552, axis: 'z' }, // Central N-S Boulevard (District divider)
  { x: -46, z: 0, w: 9, d: 544, axis: 'z' },
  { x: 46, z: 0, w: 9, d: 544, axis: 'z' },
  { x: -96, z: 0, w: 9, d: 544, axis: 'z' },
  { x: 96, z: 0, w: 9, d: 544, axis: 'z' },
  { x: -140, z: 0, w: 10, d: 548, axis: 'z' }, // West District Border Avenue
  { x: 140, z: 0, w: 10, d: 548, axis: 'z' }, // East District Border Avenue
  { x: -190, z: 0, w: 9, d: 544, axis: 'z' },
  { x: 190, z: 0, w: 9, d: 544, axis: 'z' },
  { x: -238, z: 0, w: 9, d: 544, axis: 'z' },
  { x: 238, z: 0, w: 9, d: 544, axis: 'z' },

  // East-West Avenues
  { x: 0, z: 0, w: 552, d: 13, axis: 'x' }, // Central E-W Boulevard (District divider)
  { x: 0, z: -46, w: 544, d: 9, axis: 'x' }, // Primary Sunset Avenue
  { x: 0, z: 46, w: 544, d: 9, axis: 'x' }, // Primary South Avenue
  { x: 0, z: -104, w: 544, d: 9, axis: 'x' },
  { x: 0, z: 104, w: 544, d: 9, axis: 'x' },
  { x: 0, z: -168, w: 544, d: 9, axis: 'x' },
  { x: 0, z: 168, w: 544, d: 9, axis: 'x' },
  { x: 0, z: -232, w: 544, d: 9, axis: 'x' },
  { x: 0, z: 232, w: 544, d: 9, axis: 'x' },
];

export const DISTRICT_GATES: DistrictGateDef[] = [
  // Downtown <-> Vorstadt (x = -140)
  { id: 'gate_dt_vor1', x: -140, z: -46, rotY: Math.PI / 2, districtA: 'downtown', districtB: 'vorstadt' },
  { id: 'gate_dt_vor2', x: -140, z: -168, rotY: Math.PI / 2, districtA: 'downtown', districtB: 'vorstadt' },
  // Downtown <-> Geschäftsviertel (x = 0)
  { id: 'gate_dt_ges1', x: 0, z: -46, rotY: Math.PI / 2, districtA: 'downtown', districtB: 'geschaeftsviertel' },
  { id: 'gate_dt_ges2', x: 0, z: -168, rotY: Math.PI / 2, districtA: 'downtown', districtB: 'geschaeftsviertel' },
  // Downtown <-> Hafenviertel (z = 0)
  { id: 'gate_dt_haf1', x: -46, z: 0, rotY: 0, districtA: 'downtown', districtB: 'hafen' },
  { id: 'gate_dt_haf2', x: -96, z: 0, rotY: 0, districtA: 'downtown', districtB: 'hafen' },
  // Vorstadt <-> Westside (z = 0)
  { id: 'gate_vor_wes1', x: -190, z: 0, rotY: 0, districtA: 'vorstadt', districtB: 'westside' },
  { id: 'gate_vor_wes2', x: -238, z: 0, rotY: 0, districtA: 'vorstadt', districtB: 'westside' },
  // Westside <-> Hafenviertel (x = -140)
  { id: 'gate_wes_haf1', x: -140, z: 46, rotY: Math.PI / 2, districtA: 'westside', districtB: 'hafen' },
  { id: 'gate_wes_haf2', x: -140, z: 168, rotY: Math.PI / 2, districtA: 'westside', districtB: 'hafen' },
  // Hafenviertel <-> Industriegebiet (x = 0)
  { id: 'gate_haf_ind1', x: 0, z: 46, rotY: Math.PI / 2, districtA: 'hafen', districtB: 'industrie' },
  { id: 'gate_haf_ind2', x: 0, z: 168, rotY: Math.PI / 2, districtA: 'hafen', districtB: 'industrie' },
  // Geschäftsviertel <-> Industriegebiet (z = 0)
  { id: 'gate_ges_ind1', x: 46, z: 0, rotY: 0, districtA: 'geschaeftsviertel', districtB: 'industrie' },
  { id: 'gate_ges_ind2', x: 96, z: 0, rotY: 0, districtA: 'geschaeftsviertel', districtB: 'industrie' },
  // Geschäftsviertel <-> Luxusviertel (x = 140)
  { id: 'gate_ges_lux1', x: 140, z: -46, rotY: Math.PI / 2, districtA: 'geschaeftsviertel', districtB: 'luxusviertel' },
  { id: 'gate_ges_lux2', x: 140, z: -168, rotY: Math.PI / 2, districtA: 'geschaeftsviertel', districtB: 'luxusviertel' },
  // Industriegebiet <-> Benzie-Viertel (x = 140)
  { id: 'gate_ind_ben1', x: 140, z: 46, rotY: Math.PI / 2, districtA: 'industrie', districtB: 'benzie_viertel' },
  { id: 'gate_ind_ben2', x: 140, z: 168, rotY: Math.PI / 2, districtA: 'industrie', districtB: 'benzie_viertel' },
  // Luxusviertel <-> Benzie-Viertel (z = 0)
  { id: 'gate_lux_ben1', x: 190, z: 0, rotY: 0, districtA: 'luxusviertel', districtB: 'benzie_viertel' },
  { id: 'gate_lux_ben2', x: 238, z: 0, rotY: 0, districtA: 'luxusviertel', districtB: 'benzie_viertel' },
];

export const ATM_POINTS: AtmPoint[] = [
  { id: 'atm_downtown_1', name: 'Bankautomat Downtown-Süd', x: -12, z: -34, district: 'downtown' },
  { id: 'atm_downtown_2', name: 'Bankautomat Altstadt-Nord', x: -104, z: -112, district: 'downtown' },
  { id: 'atm_vorstadt_1', name: 'Bankautomat Vorstadt-Ost', x: -154, z: -38, district: 'vorstadt' },
  { id: 'atm_vorstadt_2', name: 'Bankautomat Vorstadt-Park', x: -228, z: -112, district: 'vorstadt' },
  { id: 'atm_westside_1', name: 'Bankautomat Westside-Plaza', x: -154, z: 38, district: 'westside' },
  { id: 'atm_westside_2', name: 'Bankautomat Westside-Süd', x: -228, z: 176, district: 'westside' },
  { id: 'atm_hafen_1', name: 'Bankautomat Hafen-Kai', x: -12, z: 38, district: 'hafen' },
  { id: 'atm_hafen_2', name: 'Bankautomat Container-Terminal', x: -104, z: 176, district: 'hafen' },
  { id: 'atm_geschaeft_1', name: 'Bankautomat Geschäftsviertel', x: 14, z: -38, district: 'geschaeftsviertel' },
  { id: 'atm_geschaeft_2', name: 'Bankautomat Finanz-Plaza', x: 104, z: -176, district: 'geschaeftsviertel' },
  { id: 'atm_industrie_1', name: 'Bankautomat Industrie-Depot', x: 14, z: 38, district: 'industrie' },
  { id: 'atm_industrie_2', name: 'Bankautomat Kraftwerk-Tor', x: 104, z: 176, district: 'industrie' },
  { id: 'atm_benzie_1', name: 'Bankautomat Benzie-Casino', x: 154, z: 38, district: 'benzie_viertel' },
  { id: 'atm_benzie_2', name: 'Bankautomat Benzie-HQ', x: 202, z: 114, district: 'benzie_viertel' },
  { id: 'atm_luxus_1', name: 'Bankautomat Luxus-Meile', x: 154, z: -38, district: 'luxusviertel' },
  { id: 'atm_luxus_2', name: 'Bankautomat Platin-Boulevard', x: 202, z: -176, district: 'luxusviertel' },
];

// Ambient & Faction Buildings carefully centered inside the 96 city blocks (never touching roads or properties!)
const AMBIENT_BUILDINGS: CityBuilding[] = [
  // ====================================================================
  // DOWNTOWN (x: -140..0, z: -280..0) — Warm Terracotta, Ochre & Teal Comic Palette
  // ====================================================================
  { id: 'b_dt_1', x: -24, z: -18, w: 16, d: 12, h: 12, district: 'downtown', style: 'brick', color: '#fb923c', accentColor: '#facc15', frontDir: 's' },
  { id: 'b_dt_apotheke', x: -24, z: -31.5, w: 16, d: 10, h: 9.5, district: 'downtown', style: 'brick', color: '#fef3c7', accentColor: '#16a34a', hasNeon: true, frontDir: 'n' },
  { id: 'b_dt_kiosk', x: -71, z: -61.5, w: 16, d: 12, h: 9, district: 'downtown', style: 'brick', color: '#f59e0b', accentColor: '#0ea5e9', hasNeon: true, frontDir: 's' },
  { id: 'b_dt_arcade', x: -118, z: -24, w: 16, d: 16, h: 11, district: 'downtown', style: 'brick', color: '#f472b6', accentColor: '#22d3ee', hasNeon: true, frontDir: 'e' },
  { id: 'b_dt_lofts', x: -118, z: -75, w: 18, d: 18, h: 15, district: 'downtown', style: 'brick', color: '#e8795e', accentColor: '#facc15', frontDir: 's' },
  { id: 'b_dt_hotel', x: -71, z: -136, w: 20, d: 20, h: 18, district: 'downtown', style: 'concrete', color: '#fde68a', accentColor: '#ef4444', hasNeon: true, frontDir: 's' },
  { id: 'b_dt_market', x: -118, z: -136, w: 18, d: 18, h: 10, district: 'downtown', style: 'brick', color: '#6ee7b7', accentColor: '#16a34a', frontDir: 'e' },
  { id: 'b_dt_studio', x: -24, z: -200, w: 18, d: 18, h: 13, district: 'downtown', style: 'concrete', color: '#7dd3fc', accentColor: '#10b981', frontDir: 'w' },
  { id: 'b_dt_benzie', x: -71, z: -202, w: 20, d: 16, h: 12, district: 'downtown', style: 'cartel', color: '#5c1420', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_dt_north', x: -118, z: -257, w: 20, d: 16, h: 14, district: 'downtown', style: 'brick', color: '#fdba74', accentColor: '#f59e0b', frontDir: 's' },
  { id: 'b_dt_tower', x: -24, z: -257, w: 18, d: 18, h: 20, district: 'downtown', style: 'glass', color: '#38bdf8', accentColor: '#22c55e', hasNeon: true },

  // ====================================================================
  // VORSTADT (x: -280..-140, z: -280..0) — Pastel Mint, Peach, Cream & Sky Cottages
  // ====================================================================
  { id: 'b_vor_1', x: -214, z: -24, w: 16, d: 14, h: 8, district: 'vorstadt', style: 'brick', color: '#fef08a', accentColor: '#22c55e', frontDir: 's' },
  { id: 'b_vor_2', x: -260, z: -24, w: 16, d: 14, h: 7.5, district: 'vorstadt', style: 'brick', color: '#fed7aa', accentColor: '#16a34a', frontDir: 'e' },
  { id: 'b_vor_3', x: -165, z: -75, w: 18, d: 16, h: 8.5, district: 'vorstadt', style: 'concrete', color: '#bae6fd', accentColor: '#0ea5e9', frontDir: 's' },
  { id: 'b_vor_4', x: -214, z: -75, w: 16, d: 16, h: 7, district: 'vorstadt', style: 'brick', color: '#fbcfe8', accentColor: '#16a34a', frontDir: 'n' },
  { id: 'b_vor_5', x: -260, z: -75, w: 18, d: 16, h: 8, district: 'vorstadt', style: 'brick', color: '#bbf7d0', accentColor: '#22c55e', frontDir: 's' },
  { id: 'b_vor_6', x: -165, z: -136, w: 18, d: 16, h: 9, district: 'vorstadt', style: 'brick', color: '#fecaca', accentColor: '#22c55e', frontDir: 'w' },
  { id: 'b_vor_7', x: -214, z: -136, w: 18, d: 18, h: 8, district: 'vorstadt', style: 'concrete', color: '#e9d5ff', accentColor: '#4ade80', frontDir: 's' },
  { id: 'b_vor_8', x: -260, z: -200, w: 18, d: 18, h: 9.5, district: 'vorstadt', style: 'brick', color: '#fde68a', accentColor: '#22c55e', frontDir: 's' },
  { id: 'b_vor_benzie', x: -214, z: -204, w: 18, d: 14, h: 10.5, district: 'vorstadt', style: 'cartel', color: '#5c1420', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_vor_10', x: -165, z: -257, w: 18, d: 16, h: 8, district: 'vorstadt', style: 'brick', color: '#fed7aa', accentColor: '#4ade80', frontDir: 's' },

  // ====================================================================
  // WESTSIDE (x: -280..-140, z: 0..280) — Sunset Coral, Amber & Ochre
  // ====================================================================
  { id: 'b_wes_1', x: -214, z: 24, w: 18, d: 16, h: 11, district: 'westside', style: 'brick', color: '#fb7185', accentColor: '#facc15', hasNeon: true, faction: 'westside_crew', frontDir: 's' },
  { id: 'b_wes_2', x: -260, z: 24, w: 18, d: 16, h: 10, district: 'westside', style: 'concrete', color: '#fbbf24', accentColor: '#ea580c', faction: 'westside_crew', frontDir: 'e' },
  { id: 'b_wes_3', x: -165, z: 75, w: 18, d: 18, h: 12, district: 'westside', style: 'brick', color: '#f97316', accentColor: '#fef08a', faction: 'westside_crew', frontDir: 'n' },
  { id: 'b_wes_4', x: -214, z: 75, w: 18, d: 18, h: 9.5, district: 'westside', style: 'warehouse', color: '#d97706', accentColor: '#fde047', faction: 'westside_crew' },
  { id: 'b_wes_5', x: -260, z: 136, w: 18, d: 20, h: 11, district: 'westside', style: 'brick', color: '#f87171', accentColor: '#f59e0b', hasNeon: true, faction: 'westside_crew', frontDir: 'e' },
  { id: 'b_wes_6', x: -214, z: 198, w: 18, d: 18, h: 12.5, district: 'westside', style: 'brick', color: '#fcd34d', accentColor: '#f97316', faction: 'westside_crew', frontDir: 'n' },
  { id: 'b_wes_benzie', x: -165, z: 204, w: 18, d: 14, h: 11, district: 'westside', style: 'cartel', color: '#5c1420', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 'n' },
  { id: 'b_wes_8', x: -260, z: 257, w: 20, d: 16, h: 10, district: 'westside', style: 'concrete', color: '#fdba74', accentColor: '#f59e0b', faction: 'westside_crew', frontDir: 'n' },
  { id: 'b_wes_9', x: -165, z: 257, w: 18, d: 16, h: 9, district: 'westside', style: 'warehouse', color: '#b45309', accentColor: '#facc15', faction: 'westside_crew' },

  // ====================================================================
  // HAFENVIERTEL (x: -140..0, z: 0..280) — Maritime Sky, Cobalt & Teal
  // ====================================================================
  { id: 'b_h1', x: -24, z: 24, w: 18, d: 16, h: 9, district: 'hafen', style: 'warehouse', color: '#0284c7', accentColor: '#38bdf8', faction: 'dock_syndicate' },
  { id: 'b_h2', x: -71, z: 24, w: 18, d: 16, h: 10.5, district: 'hafen', style: 'brick', color: '#93c5fd', accentColor: '#0284c7', faction: 'dock_syndicate', frontDir: 's' },
  { id: 'b_h3', x: -118, z: 24, w: 16, d: 16, h: 9, district: 'hafen', style: 'warehouse', color: '#0d9488', accentColor: '#2dd4bf', faction: 'dock_syndicate' },
  { id: 'b_h4', x: -71, z: 75, w: 20, d: 18, h: 10, district: 'hafen', style: 'warehouse', color: '#2563eb', accentColor: '#7dd3fc', faction: 'dock_syndicate' },
  { id: 'b_h5', x: -24, z: 75, w: 18, d: 16, h: 11, district: 'hafen', style: 'brick', color: '#a5f3fc', accentColor: '#0284c7', hasNeon: true, faction: 'dock_syndicate', frontDir: 'n' },
  { id: 'b_h_benzie', x: -118, z: 120, w: 18, d: 14, h: 10, district: 'hafen', style: 'cartel', color: '#5c1420', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_h7', x: -71, z: 136, w: 22, d: 20, h: 12, district: 'hafen', style: 'warehouse', color: '#0369a1', accentColor: '#38bdf8', faction: 'dock_syndicate' },
  { id: 'b_h8', x: -24, z: 200, w: 20, d: 18, h: 11, district: 'hafen', style: 'industrial', color: '#38bdf8', accentColor: '#facc15', faction: 'dock_syndicate' },
  { id: 'b_h9', x: -118, z: 200, w: 18, d: 18, h: 9.5, district: 'hafen', style: 'warehouse', color: '#0891b2', accentColor: '#67e8f9', faction: 'dock_syndicate' },

  // ====================================================================
  // GESCHÄFTSVIERTEL (x: 0..140, z: -280..0) — Crisp Comic Cyan, Sky & Royal Blue
  // ====================================================================
  { id: 'b_ges_1', x: 24, z: -24, w: 18, d: 16, h: 26, district: 'geschaeftsviertel', style: 'glass', color: '#38bdf8', accentColor: '#10b981', hasNeon: true },
  { id: 'b_ges_2', x: 118, z: -24, w: 18, d: 18, h: 32, district: 'geschaeftsviertel', style: 'glass', color: '#60a5fa', accentColor: '#22d3ee', hasNeon: true },
  { id: 'b_ges_3', x: 24, z: -75, w: 18, d: 18, h: 29, district: 'geschaeftsviertel', style: 'glass', color: '#2dd4bf', accentColor: '#38bdf8', hasNeon: true },
  { id: 'b_ges_4', x: 71, z: -75, w: 20, d: 20, h: 36, district: 'geschaeftsviertel', style: 'glass', color: '#818cf8', accentColor: '#67e8f9', hasNeon: true },
  { id: 'b_ges_5', x: 118, z: -75, w: 18, d: 18, h: 24, district: 'geschaeftsviertel', style: 'glass', color: '#34d399', accentColor: '#facc15', hasNeon: true },
  { id: 'b_ges_6', x: 71, z: -136, w: 20, d: 22, h: 34, district: 'geschaeftsviertel', style: 'glass', color: '#38bdf8', accentColor: '#22d3ee', hasNeon: true },
  { id: 'b_ges_7', x: 118, z: -136, w: 18, d: 18, h: 28, district: 'geschaeftsviertel', style: 'glass', color: '#93c5fd', accentColor: '#38bdf8', hasNeon: true },
  { id: 'b_ges_benzie', x: 24, z: -204, w: 18, d: 16, h: 16, district: 'geschaeftsviertel', style: 'cartel', color: '#5c1420', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_ges_9', x: 71, z: -200, w: 22, d: 20, h: 38, district: 'geschaeftsviertel', style: 'glass', color: '#67e8f9', accentColor: '#facc15', hasNeon: true },
  { id: 'b_ges_10', x: 118, z: -257, w: 18, d: 18, h: 30, district: 'geschaeftsviertel', style: 'glass', color: '#60a5fa', accentColor: '#34d399', hasNeon: true },

  // ====================================================================
  // INDUSTRIEGEBIET (x: 0..140, z: 0..280) — Safety Orange, Mustard & Slate
  // ====================================================================
  { id: 'b_ind_benzie', x: 24, z: 22, w: 18, d: 14, h: 11, district: 'industrie', style: 'cartel', color: '#5c1420', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_ind_2', x: 71, z: 24, w: 20, d: 16, h: 14, district: 'industrie', style: 'industrial', color: '#f97316', accentColor: '#facc15' },
  { id: 'b_ind_3', x: 118, z: 24, w: 18, d: 16, h: 12, district: 'industrie', style: 'warehouse', color: '#eab308', accentColor: '#f97316' },
  { id: 'b_ind_4', x: 24, z: 75, w: 18, d: 18, h: 13, district: 'industrie', style: 'industrial', color: '#64748b', accentColor: '#f97316' },
  { id: 'b_ind_5', x: 71, z: 75, w: 22, d: 20, h: 16, district: 'industrie', style: 'industrial', color: '#ea580c', accentColor: '#fde047' },
  { id: 'b_ind_6', x: 118, z: 136, w: 18, d: 20, h: 15, district: 'industrie', style: 'industrial', color: '#94a3b8', accentColor: '#f97316' },
  { id: 'b_ind_7', x: 24, z: 136, w: 20, d: 18, h: 11, district: 'industrie', style: 'warehouse', color: '#f59e0b', accentColor: '#0ea5e9' },
  { id: 'b_ind_8', x: 71, z: 200, w: 22, d: 22, h: 18, district: 'industrie', style: 'industrial', color: '#fb923c', accentColor: '#facc15' },
  { id: 'b_ind_9', x: 118, z: 200, w: 18, d: 18, h: 12, district: 'industrie', style: 'warehouse', color: '#64748b', accentColor: '#facc15' },

  // ====================================================================
  // LUXUSVIERTEL (x: 140..280, z: -280..0) — Regal Violet, Pink, Gold & Pearl
  // ====================================================================
  { id: 'b_lux_1', x: 214, z: -24, w: 18, d: 18, h: 28, district: 'luxusviertel', style: 'glass', color: '#c084fc', accentColor: '#facc15', hasNeon: true },
  { id: 'b_lux_2', x: 260, z: -24, w: 18, d: 18, h: 24, district: 'luxusviertel', style: 'glass', color: '#f472b6', accentColor: '#fef08a', hasNeon: true },
  { id: 'b_lux_3', x: 165, z: -75, w: 20, d: 18, h: 30, district: 'luxusviertel', style: 'glass', color: '#fde68a', accentColor: '#a855f7', hasNeon: true },
  { id: 'b_lux_4', x: 214, z: -75, w: 18, d: 18, h: 34, district: 'luxusviertel', style: 'glass', color: '#a78bfa', accentColor: '#facc15', hasNeon: true },
  { id: 'b_lux_5', x: 260, z: -75, w: 18, d: 18, h: 26, district: 'luxusviertel', style: 'glass', color: '#e879f9', accentColor: '#fde047', hasNeon: true },
  { id: 'b_lux_benzie', x: 214, z: -138, w: 18, d: 14, h: 15, district: 'luxusviertel', style: 'cartel', color: '#5c1420', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_lux_7', x: 260, z: -136, w: 18, d: 20, h: 32, district: 'luxusviertel', style: 'glass', color: '#f9a8d4', accentColor: '#a855f7', hasNeon: true },
  { id: 'b_lux_8', x: 165, z: -200, w: 20, d: 20, h: 36, district: 'luxusviertel', style: 'glass', color: '#d8b4fe', accentColor: '#facc15', hasNeon: true },
  { id: 'b_lux_9', x: 214, z: -200, w: 18, d: 18, h: 29, district: 'luxusviertel', style: 'glass', color: '#fef08a', accentColor: '#c084fc', hasNeon: true },
  { id: 'b_lux_10', x: 260, z: -257, w: 20, d: 18, h: 24, district: 'luxusviertel', style: 'glass', color: '#c084fc', accentColor: '#f472b6', hasNeon: true },

  // ====================================================================
  // BENZIE-VIERTEL (x: 140..280, z: 0..280) — Dramatic Comic Crimson, Maroon & Gold
  // ====================================================================
  { id: 'b_benzie_depot', x: 214, z: 24, w: 18, d: 16, h: 11, district: 'benzie_viertel', style: 'cartel', color: '#6b1220', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_benzie_westgate', x: 260, z: 24, w: 18, d: 16, h: 12, district: 'benzie_viertel', style: 'cartel', color: '#4c101b', accentColor: '#facc15', hasNeon: true, faction: 'benzie', frontDir: 'w' },
  { id: 'b_benzie_guard', x: 165, z: 75, w: 18, d: 18, h: 12, district: 'benzie_viertel', style: 'cartel', color: '#7f1d1d', accentColor: '#facc15', hasNeon: true, faction: 'benzie', frontDir: 'e' },
  { id: 'b_benzie_armory', x: 214, z: 75, w: 18, d: 18, h: 13, district: 'benzie_viertel', style: 'cartel', color: '#6b1220', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 's' },
  { id: 'b_benzie_vault', x: 165, z: 136, w: 18, d: 20, h: 14, district: 'benzie_viertel', style: 'cartel', color: '#881337', accentColor: '#facc15', hasNeon: true, faction: 'benzie', frontDir: 'e' },
  { id: 'b_benzie_hq', x: 260, z: 136, w: 24, d: 26, h: 18, district: 'benzie_viertel', style: 'cartel', color: '#991b1b', accentColor: '#facc15', hasNeon: true, isBenzieHq: true, faction: 'benzie', frontDir: 'w' },
  { id: 'b_benzie_barracks', x: 214, z: 200, w: 20, d: 18, h: 12, district: 'benzie_viertel', style: 'cartel', color: '#4c101b', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 'n' },
  { id: 'b_benzie_cellar', x: 260, z: 200, w: 18, d: 18, h: 11, district: 'benzie_viertel', style: 'cartel', color: '#7f1d1d', accentColor: '#facc15', hasNeon: true, faction: 'benzie', frontDir: 'w' },
  { id: 'b_benzie_south', x: 165, z: 257, w: 20, d: 16, h: 12, district: 'benzie_viertel', style: 'cartel', color: '#6b1220', accentColor: '#ef4444', hasNeon: true, faction: 'benzie', frontDir: 'n' },

  // ====================================================================
  // NEW COMIC-3D HOUSES, VILLAS, TOWNHOUSES, APARTMENTS & CORNER SHOPS
  // Placed strictly inside verified empty city blocks with >= 6m road clearance
  // ====================================================================
  // Vorstadt (Cottages & Garden Homes)
  { id: 'b_comic_vor_cottage', x: -259, z: -256, w: 13, d: 12, h: 6.4, district: 'vorstadt', style: 'comic_cottage', color: '#fef08a', accentColor: '#ef4444', frontDir: 's' },
  { id: 'b_comic_vor_garden', x: -214, z: -256, w: 15, d: 13, h: 6.8, district: 'vorstadt', style: 'comic_garden_home', color: '#bbf7d0', accentColor: '#ea580c', frontDir: 's' },
  // Westside (Garage Home, Townhouse, Cottage, Corner Shop)
  { id: 'b_comic_wes_garage', x: -259, z: 200, w: 14, d: 13, h: 7.2, district: 'westside', style: 'comic_garage_home', color: '#fed7aa', accentColor: '#0284c7', frontDir: 'e' },
  { id: 'b_comic_wes_town', x: -214, z: 136, w: 16, d: 13, h: 10.5, district: 'westside', style: 'comic_townhouse', color: '#fb7185', accentColor: '#14b8a6', frontDir: 's' },
  { id: 'b_comic_wes_cottage', x: -214, z: 256, w: 13, d: 12, h: 6.4, district: 'westside', style: 'comic_cottage', color: '#fde68a', accentColor: '#2563eb', frontDir: 'n' },
  { id: 'b_comic_wes_shop', x: -165, z: 136, w: 15, d: 13, h: 9.8, district: 'westside', style: 'comic_corner_shop', color: '#fef3c7', accentColor: '#f97316', hasNeon: true, frontDir: 's' },
  // Hafen (Townhouse, Apartment, Corner Shop, Modern Balcony)
  { id: 'b_comic_haf_town', x: -118, z: 256, w: 16, d: 12, h: 10.8, district: 'hafen', style: 'comic_townhouse', color: '#bae6fd', accentColor: '#1d4ed8', frontDir: 'n' },
  { id: 'b_comic_haf_apt', x: -71, z: 200, w: 18, d: 14, h: 14.2, district: 'hafen', style: 'comic_apartment', color: '#7dd3fc', accentColor: '#facc15', frontDir: 's' },
  { id: 'b_comic_haf_shop', x: -71, z: 256, w: 15, d: 13, h: 9.6, district: 'hafen', style: 'comic_corner_shop', color: '#ccfbf1', accentColor: '#0284c7', hasNeon: true, frontDir: 'n' },
  { id: 'b_comic_haf_mod', x: -23, z: 256, w: 14, d: 12, h: 8.6, district: 'hafen', style: 'comic_modern', color: '#e0f2fe', accentColor: '#0ea5e9', frontDir: 'n' },
  // Geschäftsviertel (Apartment, Modern Balcony)
  { id: 'b_comic_ges_apt', x: 23, z: -256, w: 16, d: 14, h: 15.8, district: 'geschaeftsviertel', style: 'comic_apartment', color: '#a5f3fc', accentColor: '#f59e0b', frontDir: 's' },
  { id: 'b_comic_ges_mod', x: 71, z: -256, w: 16, d: 13, h: 9.2, district: 'geschaeftsviertel', style: 'comic_modern', color: '#f8fafc', accentColor: '#10b981', frontDir: 's' },
  // Industrie (Corner Shop, Garage Home, Townhouse, Cottage)
  { id: 'b_comic_ind_shop', x: 23, z: 200, w: 15, d: 13, h: 9.4, district: 'industrie', style: 'comic_corner_shop', color: '#ffedd5', accentColor: '#ea580c', hasNeon: true, frontDir: 's' },
  { id: 'b_comic_ind_garage', x: 23, z: 256, w: 14, d: 12, h: 7.4, district: 'industrie', style: 'comic_garage_home', color: '#cbd5e1', accentColor: '#f97316', frontDir: 'n' },
  { id: 'b_comic_ind_town', x: 71, z: 256, w: 16, d: 12, h: 10.2, district: 'industrie', style: 'comic_townhouse', color: '#fdba74', accentColor: '#b91c1c', frontDir: 'n' },
  { id: 'b_comic_ind_cottage', x: 118, z: 256, w: 13, d: 12, h: 6.5, district: 'industrie', style: 'comic_cottage', color: '#fed7aa', accentColor: '#15803d', frontDir: 'n' },
  // Luxusviertel (Two Grand Villas & Modern Balcony Residence)
  { id: 'b_comic_lux_villa1', x: 165, z: -256, w: 18, d: 14, h: 9.6, district: 'luxusviertel', style: 'comic_villa', color: '#f8fafc', accentColor: '#a855f7', frontDir: 's' },
  { id: 'b_comic_lux_villa2', x: 165, z: -136, w: 18, d: 14, h: 10.2, district: 'luxusviertel', style: 'comic_villa', color: '#fef9c3', accentColor: '#06b6d4', frontDir: 's' },
  { id: 'b_comic_lux_mod', x: 214, z: -256, w: 15, d: 13, h: 9.4, district: 'luxusviertel', style: 'comic_modern', color: '#f3e8ff', accentColor: '#ec4899', frontDir: 's' },
  // Benzie-Viertel (Multi-story Apartment, Garden Home, Corner Shop, Garage Home)
  { id: 'b_comic_ben_apt', x: 165, z: 200, w: 17, d: 14, h: 13.8, district: 'benzie_viertel', style: 'comic_apartment', color: '#fecaca', accentColor: '#991b1b', frontDir: 's' },
  { id: 'b_comic_ben_garden', x: 214, z: 136, w: 16, d: 14, h: 7.4, district: 'benzie_viertel', style: 'comic_garden_home', color: '#fef3c7', accentColor: '#b91c1c', frontDir: 's' },
  { id: 'b_comic_ben_shop', x: 214, z: 256, w: 15, d: 13, h: 9.6, district: 'benzie_viertel', style: 'comic_corner_shop', color: '#fee2e2', accentColor: '#f59e0b', hasNeon: true, frontDir: 'n' },
  { id: 'b_comic_ben_garage', x: 259, z: 256, w: 14, d: 12, h: 7.6, district: 'benzie_viertel', style: 'comic_garage_home', color: '#fca5a5', accentColor: '#7f1d1d', frontDir: 'n' },
];

export const ALL_BUILDINGS: CityBuilding[] = [
  ...AMBIENT_BUILDINGS,
  ...PROPERTIES.map((p) => ({
    id: `prop_${p.id}`,
    x: p.buildingCenter.x,
    z: p.buildingCenter.z,
    w: p.buildingSize.w,
    d: p.buildingSize.d,
    h: p.buildingSize.h,
    district: p.district,
    style: (p.type === 'club'
      ? 'glass'
      : p.type === 'factory'
        ? 'industrial'
        : p.type === 'warehouse' || p.type === 'hideout'
          ? 'warehouse'
          : p.district === 'benzie_viertel'
            ? 'cartel'
            : 'brick') as CityBuilding['style'],
    color: p.type === 'club' ? '#18181b' : p.type === 'factory' ? '#3f3f46' : '#44403c',
    accentColor: p.accentColor,
    hasNeon: p.type === 'club' || p.type === 'shop' || p.type === 'laundry',
    isOwnedProperty: true,
    propertyId: p.id,
  })),
];

export const SHIPPING_CONTAINERS: { x: number; z: number; rotY: number; color: string }[] = [
  // Hafen South Waterfront Yard
  { x: -34, z: 254, rotY: 0, color: '#b91c1c' },
  { x: -34, z: 258, rotY: 0, color: '#0369a1' },
  { x: -26, z: 256, rotY: Math.PI / 2, color: '#047857' },
  { x: -64, z: 252, rotY: 0, color: '#b45309' },
  { x: -72, z: 252, rotY: 0, color: '#0284c7' },
  { x: -68, z: 258, rotY: 0, color: '#991b1b' },
  { x: -112, z: 254, rotY: Math.PI / 2, color: '#047857' },
  { x: -118, z: 254, rotY: Math.PI / 2, color: '#334155' },
  // Industrie Freight Yard
  { x: 58, z: 254, rotY: 0, color: '#b45309' },
  { x: 66, z: 254, rotY: 0, color: '#334155' },
  { x: 74, z: 254, rotY: 0, color: '#c2410c' },
  { x: 112, z: 254, rotY: Math.PI / 2, color: '#0369a1' },
];

export const BUILDING_COLLIDERS: PropCollider[] = [
  ...ALL_BUILDINGS.map((b) => ({
    minX: b.x - b.w / 2 - 0.55,
    maxX: b.x + b.w / 2 + 0.55,
    minZ: b.z - b.d / 2 - 0.55,
    maxZ: b.z + b.d / 2 + 0.55,
  })),
  ...HOUSES.map((h) => ({
    minX: h.buildingCenter.x - h.buildingSize.w / 2 - 0.55,
    maxX: h.buildingCenter.x + h.buildingSize.w / 2 + 0.55,
    minZ: h.buildingCenter.z - h.buildingSize.d / 2 - 0.55,
    maxZ: h.buildingCenter.z + h.buildingSize.d / 2 + 0.55,
  })),
  ...WORLD_SHOPS.map((s) => ({
    minX: s.pos.x - 8.5,
    maxX: s.pos.x + 8.5,
    minZ: s.pos.z - 7.5,
    maxZ: s.pos.z + 7.5,
  })),
  ...SHIPPING_CONTAINERS.map((c) => {
    const hw = c.rotY === 0 ? 3.2 : 1.5;
    const hd = c.rotY === 0 ? 1.5 : 3.2;
    return {
      minX: c.x - hw - 0.4,
      maxX: c.x + hw + 0.4,
      minZ: c.z - hd - 0.4,
      maxZ: c.z + hd + 0.4,
    };
  }),
  ...DEALERSHIP_WALL_COLLIDERS,
];

export interface CameraObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export const CAMERA_OBSTACLE_BOXES: CameraObstacleBox[] = [
  ...ALL_BUILDINGS.map((b) => ({
    minX: b.x - b.w / 2 - 0.15,
    maxX: b.x + b.w / 2 + 0.15,
    minZ: b.z - b.d / 2 - 0.15,
    maxZ: b.z + b.d / 2 + 0.15,
    maxY: b.h + 1.5,
  })),
  ...HOUSES.map((h) => ({
    minX: h.buildingCenter.x - h.buildingSize.w / 2 - 0.15,
    maxX: h.buildingCenter.x + h.buildingSize.w / 2 + 0.15,
    minZ: h.buildingCenter.z - h.buildingSize.d / 2 - 0.15,
    maxZ: h.buildingCenter.z + h.buildingSize.d / 2 + 0.15,
    maxY: h.floors * h.floorHeight + 2.4,
  })),
  ...WORLD_SHOPS.map((s) => ({
    minX: s.pos.x - 8.4,
    maxX: s.pos.x + 8.4,
    minZ: s.pos.z - 7.4,
    maxZ: s.pos.z + 7.4,
    maxY: 9.0,
  })),
  ...SHIPPING_CONTAINERS.map((c) => {
    const hw = c.rotY === 0 ? 3.2 : 1.5;
    const hd = c.rotY === 0 ? 1.5 : 3.2;
    return {
      minX: c.x - hw - 0.1,
      maxX: c.x + hw + 0.1,
      minZ: c.z - hd - 0.1,
      maxZ: c.z + hd + 0.1,
      maxY: 2.9,
    };
  }),
  ...DEALERSHIP_WALL_COLLIDERS.map((w) => ({
    ...w,
    maxY: 5.5,
  })),
];

// Expanded Police Patrol Grid (4 Squad Cars + 8 Foot Officers across all 8 districts!)
export const POLICE_PATROL_ROUTES: PolicePatrolRoute[] = [
  {
    id: 'cop_car_inner',
    isCar: true,
    waypoints: [
      { x: 0, z: -46 },
      { x: 46, z: -46 },
      { x: 46, z: 46 },
      { x: 0, z: 46 },
      { x: -46, z: 46 },
      { x: -46, z: -46 },
    ],
  },
  {
    id: 'cop_car_mid_ring',
    isCar: true,
    waypoints: [
      { x: -96, z: -168 },
      { x: 96, z: -168 },
      { x: 96, z: 168 },
      { x: -96, z: 168 },
    ],
  },
  {
    id: 'cop_car_west_outer',
    isCar: true,
    waypoints: [
      { x: -190, z: -232 },
      { x: -190, z: 232 },
      { x: -140, z: 232 },
      { x: -140, z: -232 },
    ],
  },
  {
    id: 'cop_car_east_outer',
    isCar: true,
    waypoints: [
      { x: 190, z: -232 },
      { x: 238, z: -232 },
      { x: 238, z: 46 },
      { x: 140, z: 46 },
      { x: 140, z: -232 },
    ],
  },
  {
    id: 'cop_foot_downtown_s',
    isCar: false,
    waypoints: [
      { x: -10, z: -10 },
      { x: -38, z: -10 },
      { x: -38, z: -38 },
      { x: -10, z: -38 },
    ],
  },
  {
    id: 'cop_foot_downtown_n',
    isCar: false,
    waypoints: [
      { x: -52, z: -112 },
      { x: -90, z: -112 },
      { x: -90, z: -162 },
      { x: -52, z: -162 },
    ],
  },
  {
    id: 'cop_foot_vorstadt',
    isCar: false,
    waypoints: [
      { x: -148, z: -56 },
      { x: -175, z: -56 },
      { x: -175, z: -98 },
      { x: -148, z: -98 },
    ],
  },
  {
    id: 'cop_foot_westside',
    isCar: false,
    waypoints: [
      { x: -148, z: 52 },
      { x: -184, z: 52 },
      { x: -184, z: 98 },
      { x: -148, z: 98 },
    ],
  },
  {
    id: 'cop_foot_hafen',
    isCar: false,
    waypoints: [
      { x: -8, z: 52 },
      { x: -40, z: 52 },
      { x: -40, z: 98 },
      { x: -8, z: 98 },
    ],
  },
  {
    id: 'cop_foot_geschaeft',
    isCar: false,
    waypoints: [
      { x: 10, z: -10 },
      { x: 34, z: -10 },
      { x: 34, z: -34 },
      { x: 10, z: -34 },
    ],
  },
  {
    id: 'cop_foot_industrie',
    isCar: false,
    waypoints: [
      { x: 52, z: 52 },
      { x: 90, z: 52 },
      { x: 90, z: 98 },
      { x: 52, z: 98 },
    ],
  },
  {
    id: 'cop_foot_luxus',
    isCar: false,
    waypoints: [
      { x: 148, z: -52 },
      { x: 184, z: -52 },
      { x: 184, z: -98 },
      { x: 148, z: -98 },
    ],
  },
];

// Expanded Benzie Cartel SUVs & Guard Patrols (4 Armored SUVs + 5 Guard Squads)
export const CARTEL_PATROL_ROUTES: CartelPatrolRoute[] = [
  {
    id: 'benzie_suv_1',
    isVehicle: true,
    district: 'benzie_viertel',
    waypoints: [
      { x: 190, z: 46 },
      { x: 238, z: 46 },
      { x: 238, z: 232 },
      { x: 190, z: 232 },
    ],
  },
  {
    id: 'benzie_suv_2',
    isVehicle: true,
    district: 'geschaeftsviertel',
    waypoints: [
      { x: 46, z: -232 },
      { x: 96, z: -232 },
      { x: 96, z: -46 },
      { x: 46, z: -46 },
    ],
  },
  {
    id: 'benzie_suv_3',
    isVehicle: true,
    district: 'industrie',
    waypoints: [
      { x: 46, z: 46 },
      { x: 140, z: 46 },
      { x: 140, z: 168 },
      { x: 46, z: 168 },
    ],
  },
  {
    id: 'benzie_suv_4',
    isVehicle: true,
    district: 'luxusviertel',
    waypoints: [
      { x: 190, z: -168 },
      { x: 238, z: -168 },
      { x: 238, z: -46 },
      { x: 190, z: -46 },
    ],
  },
  {
    id: 'benzie_guard_dt',
    isVehicle: false,
    district: 'downtown',
    waypoints: [
      { x: -54, z: -178 },
      { x: -88, z: -178 },
      { x: -88, z: -222 },
      { x: -54, z: -222 },
    ],
  },
  {
    id: 'benzie_guard_hq1',
    isVehicle: false,
    district: 'benzie_viertel',
    waypoints: [
      { x: 238, z: 112 },
      { x: 238, z: 162 },
      { x: 226, z: 162 },
      { x: 226, z: 112 },
    ],
  },
  {
    id: 'benzie_guard_ind',
    isVehicle: false,
    district: 'industrie',
    waypoints: [
      { x: 10, z: 10 },
      { x: 38, z: 10 },
      { x: 38, z: 38 },
      { x: 10, z: 38 },
    ],
  },
  {
    id: 'benzie_guard_ges',
    isVehicle: false,
    district: 'geschaeftsviertel',
    waypoints: [
      { x: 10, z: -178 },
      { x: 40, z: -178 },
      { x: 40, z: -222 },
      { x: 10, z: -222 },
    ],
  },
  {
    id: 'westside_guard_1',
    isVehicle: false,
    district: 'westside',
    waypoints: [
      { x: -198, z: 10 },
      { x: -230, z: 10 },
      { x: -230, z: 40 },
      { x: -198, z: 40 },
    ],
  },
];

function segmentIntersectsRect(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  c: PropCollider
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dz = z2 - z1;

  const checks: [number, number][] = [
    [-dx, x1 - c.minX],
    [dx, c.maxX - x1],
    [-dz, z1 - c.minZ],
    [dz, c.maxZ - z1],
  ];

  for (let i = 0; i < 4; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

export function hasLineOfSight(x1: number, z1: number, x2: number, z2: number): boolean {
  for (let i = 0; i < BUILDING_COLLIDERS.length; i++) {
    if (segmentIntersectsRect(x1, z1, x2, z2, BUILDING_COLLIDERS[i])) {
      return false;
    }
  }
  return true;
}

export function resolveCircleCollisions(
  x: number,
  z: number,
  radius: number,
  worldBound = WORLD_HALF_SIZE - 1.5
): { x: number; z: number } {
  let nx = Math.max(-worldBound, Math.min(worldBound, x));
  let nz = Math.max(-worldBound, Math.min(worldBound, z));

  for (let i = 0; i < BUILDING_COLLIDERS.length; i++) {
    const c = BUILDING_COLLIDERS[i];
    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        const left = Math.abs(nx - c.minX);
        const right = Math.abs(c.maxX - nx);
        const top = Math.abs(nz - c.minZ);
        const bottom = Math.abs(c.maxZ - nz);
        const min = Math.min(left, right, top, bottom);
        if (min === left) nx = c.minX - radius;
        else if (min === right) nx = c.maxX + radius;
        else if (min === top) nz = c.minZ - radius;
        else nz = c.maxZ + radius;
      }
    }
  }
  const rbResolved = resolveRoundaboutObstacleCollisions(nx, nz, radius);
  nx = rbResolved.x;
  nz = rbResolved.z;

  return { x: nx, z: nz };
}

export function resolvePlayerMovement(
  _prevX: number,
  _prevZ: number,
  targetX: number,
  targetZ: number,
  radius: number,
  _unlockedMap: Record<DistrictId, boolean>
): { x: number; z: number; blockedByDistrict: DistrictId | null; hitRoundaboutIsland?: boolean } {
  const rbBefore = resolveRoundaboutObstacleCollisions(targetX, targetZ, radius);
  const res = resolveCircleCollisions(targetX, targetZ, radius, WORLD_HALF_SIZE - 2);
  return {
    x: res.x,
    z: res.z,
    blockedByDistrict: null,
    hitRoundaboutIsland: rbBefore.hitIsland !== null,
  };
}

function rayIntersectAabb3D(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): number | null {
  let tmin = 0;
  let tmax = 1;

  const axes: [number, number, number, number][] = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];

  for (let i = 0; i < 3; i++) {
    const [o, d, bMin, bMax] = axes[i];
    if (Math.abs(d) < 1e-8) {
      if (o < bMin || o > bMax) return null;
    } else {
      let t1 = (bMin - o) / d;
      let t2 = (bMax - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  return tmin >= 0 && tmin <= 1 ? tmin : null;
}

export function clampCameraPosition(
  pivotX: number,
  pivotY: number,
  pivotZ: number,
  camX: number,
  camY: number,
  camZ: number,
  out: { x: number; y: number; z: number }
): void {
  const clampedCamY = Math.max(0.85, camY);
  const dx = camX - pivotX;
  const dy = clampedCamY - pivotY;
  const dz = camZ - pivotZ;
  const minRayX = Math.min(pivotX, camX) - 0.5;
  const maxRayX = Math.max(pivotX, camX) + 0.5;
  const minRayZ = Math.min(pivotZ, camZ) - 0.5;
  const maxRayZ = Math.max(pivotZ, camZ) + 0.5;

  let bestT = 1.0;
  for (let i = 0; i < CAMERA_OBSTACLE_BOXES.length; i++) {
    const box = CAMERA_OBSTACLE_BOXES[i];
    if (box.maxX < minRayX || box.minX > maxRayX || box.maxZ < minRayZ || box.minZ > maxRayZ) {
      continue;
    }
    const hitT = rayIntersectAabb3D(
      pivotX,
      pivotY,
      pivotZ,
      dx,
      dy,
      dz,
      box.minX,
      box.maxX,
      -0.5,
      box.maxY,
      box.minZ,
      box.maxZ
    );
    if (hitT !== null && hitT > 0.01 && hitT < bestT) {
      bestT = hitT;
    }
  }

  let safeT = 1.0;
  if (bestT < 1.0) {
    const rayLen = Math.hypot(dx, dy, dz);
    const marginT = 0.42 / Math.max(0.1, rayLen);
    safeT = Math.max(0.03, Math.min(bestT * 0.86, bestT - marginT));
  }
  out.x = Math.max(-WORLD_HALF_SIZE + 1, Math.min(WORLD_HALF_SIZE - 1, pivotX + dx * safeT));
  out.y = Math.max(0.85, pivotY + dy * safeT);
  out.z = Math.max(-WORLD_HALF_SIZE + 1, Math.min(WORLD_HALF_SIZE - 1, pivotZ + dz * safeT));
}

export function clampInteriorCameraSegment(
  pivotX: number,
  pivotZ: number,
  camX: number,
  camZ: number,
  wallColliders: { minX: number; maxX: number; minZ: number; maxZ: number; floor: number }[],
  floor: number,
  out: { x: number; z: number }
): void {
  const dx = camX - pivotX;
  const dz = camZ - pivotZ;
  let bestT = 1.0;
  for (let i = 0; i < wallColliders.length; i++) {
    const w = wallColliders[i];
    if (w.floor !== floor) continue;
    const hitT = rayIntersectAabb3D(
      pivotX,
      0.5,
      pivotZ,
      dx,
      0,
      dz,
      w.minX - 0.18,
      w.maxX + 0.18,
      0,
      1,
      w.minZ - 0.18,
      w.maxZ + 0.18
    );
    if (hitT !== null && hitT > 0.01 && hitT < bestT) {
      bestT = hitT;
    }
  }
  let safeT = 1.0;
  if (bestT < 1.0) {
    const rayLen = Math.hypot(dx, dz);
    const marginT = 0.35 / Math.max(0.1, rayLen);
    safeT = Math.max(0.04, Math.min(bestT * 0.86, bestT - marginT));
  }
  out.x = pivotX + dx * safeT;
  out.z = pivotZ + dz * safeT;
}
