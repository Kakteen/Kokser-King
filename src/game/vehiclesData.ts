import type { DistrictId } from './types.ts';

export type VehicleModelType =
  | 'compact'
  | 'sedan'
  | 'sports'
  | 'suv'
  | 'offroad'
  | 'pickup'
  | 'luxury'
  | 'supercar';

export type LegacyVehicleModelType = 'sedan' | 'cartel_suv' | 'van' | 'coupe';

export interface VehiclePaintOption {
  id: string;
  name: string;
  hex: string;
}

export interface VehicleCatalogItem {
  id: string;
  name: string;
  category: string;
  model: VehicleModelType;
  price: number;
  resaleRatio: number;
  topSpeed: number; // m/s in-game driving cap
  displayTopSpeedKmh: number;
  acceleration: number; // m/s²
  handling: number; // steer rate rad/s
  conditionMax: number;
  defaultColor: string;
  paintOptions: VehiclePaintOption[];
  description: string;
  statsRating: {
    speed: number; // 1..100
    accel: number; // 1..100
    handling: number; // 1..100
  };
  colliderHalfW: number;
  colliderHalfL: number;
  pedestalOffset: { x: number; z: number; yaw: number };
}

export interface VehicleKeyPermission {
  id: string;
  vehicleId: string;
  granteeUserId: string;
  granteeName: string;
  canDrive: boolean;
  expiresAt: number | null; // null = dauerhaft
  createdAt: number;
}

export interface OwnedVehicleRecord {
  id: string;
  catalogId: string;
  name: string;
  model: VehicleModelType;
  ownerUserId: string;
  ownerName: string;
  color: string;
  condition: number; // 0..100
  plate: string;
  keyCode: string;
  isSpawned: boolean;
  posX: number;
  posZ: number;
  yaw: number;
  purchasedAt: number;
  permissions: VehicleKeyPermission[];
}

export const LOCKED_VEHICLE_MESSAGE = 'Dieses Fahrzeug gehört dir nicht.';

export const KEY_DURATION_OPTIONS: { id: string; label: string; durationMs: number | null }[] = [
  { id: '15m', label: '15 Min.', durationMs: 15 * 60 * 1000 },
  { id: '1h', label: '1 Std.', durationMs: 60 * 60 * 1000 },
  { id: '24h', label: '24 Std.', durationMs: 24 * 60 * 60 * 1000 },
  { id: 'perm', label: 'Dauerhaft', durationMs: null },
];

export const VEHICLE_CATALOG: VehicleCatalogItem[] = [
  {
    id: 'veh_kleinwagen',
    name: 'CityFox Compact',
    category: 'Kleinwagen',
    model: 'compact',
    price: 2400,
    resaleRatio: 0.65,
    topSpeed: 17.5,
    displayTopSpeedKmh: 145,
    acceleration: 18,
    handling: 2.55,
    conditionMax: 100,
    defaultColor: '#38bdf8',
    paintOptions: [
      { id: 'sky', name: 'Himmelblau', hex: '#38bdf8' },
      { id: 'lemon', name: 'Zitronengelb', hex: '#facc15' },
      { id: 'mint', name: 'Minzgrün', hex: '#4ade80' },
      { id: 'coral', name: 'Korallrot', hex: '#fb7185' },
      { id: 'cream', name: 'Vanilleweiß', hex: '#fef9c3' },
    ],
    description: 'Wendig, sparsam und perfekt für enge Gassen in Downtown.',
    statsRating: { speed: 46, accel: 52, handling: 88 },
    colliderHalfW: 1.0,
    colliderHalfL: 1.9,
    pedestalOffset: { x: -11.4, z: 4.5, yaw: 0.45 },
  },
  {
    id: 'veh_limousine',
    name: 'Avenue Sovereign',
    category: 'Limousine',
    model: 'sedan',
    price: 5800,
    resaleRatio: 0.65,
    topSpeed: 20.5,
    displayTopSpeedKmh: 185,
    acceleration: 20,
    handling: 2.15,
    conditionMax: 100,
    defaultColor: '#3b82f6',
    paintOptions: [
      { id: 'cobalt', name: 'Kobaltblau', hex: '#3b82f6' },
      { id: 'obsidian', name: 'Graphitschwarz', hex: '#334155' },
      { id: 'silver', name: 'Platin-Silber', hex: '#cbd5e1' },
      { id: 'burgundy', name: 'Weinrot', hex: '#991b1b' },
      { id: 'emerald', name: 'Smaragd', hex: '#059669' },
    ],
    description: 'Ausgewogene Stadtlimousine mit ruhigem Lauf und stilvoller Linie.',
    statsRating: { speed: 62, accel: 58, handling: 72 },
    colliderHalfW: 1.05,
    colliderHalfL: 2.25,
    pedestalOffset: { x: -3.8, z: 4.5, yaw: 0.2 },
  },
  {
    id: 'veh_sportwagen',
    name: 'Apex GT Turbo',
    category: 'Sportwagen',
    model: 'sports',
    price: 12500,
    resaleRatio: 0.65,
    topSpeed: 26.0,
    displayTopSpeedKmh: 245,
    acceleration: 28,
    handling: 2.65,
    conditionMax: 100,
    defaultColor: '#ef4444',
    paintOptions: [
      { id: 'crimson', name: 'Rennrot', hex: '#ef4444' },
      { id: 'sun', name: 'Sonnengelb', hex: '#eab308' },
      { id: 'cobalt', name: 'Sprintblau', hex: '#2563eb' },
      { id: 'lime', name: 'Giftgrün', hex: '#84cc16' },
      { id: 'orange', name: 'Tangerine', hex: '#f97316' },
    ],
    description: 'Tiefe Karosserie, Heckspoiler und messerscharfes Einlenken.',
    statsRating: { speed: 84, accel: 82, handling: 90 },
    colliderHalfW: 1.1,
    colliderHalfL: 2.25,
    pedestalOffset: { x: 3.8, z: 4.5, yaw: -0.2 },
  },
  {
    id: 'veh_suv',
    name: 'Metro Atlas SUV',
    category: 'SUV',
    model: 'suv',
    price: 9200,
    resaleRatio: 0.65,
    topSpeed: 19.5,
    displayTopSpeedKmh: 175,
    acceleration: 19,
    handling: 1.85,
    conditionMax: 100,
    defaultColor: '#10b981',
    paintOptions: [
      { id: 'jade', name: 'Jadegrün', hex: '#10b981' },
      { id: 'pearl', name: 'Perlweiß', hex: '#f1f5f9' },
      { id: 'slate', name: 'Schiefergrau', hex: '#475569' },
      { id: 'navy', name: 'Nachtblau', hex: '#1e3a8a' },
      { id: 'amber', name: 'Bernstein', hex: '#d97706' },
    ],
    description: 'Geräumiger Allrounder mit hoher Sitzposition und Dachreling.',
    statsRating: { speed: 58, accel: 55, handling: 60 },
    colliderHalfW: 1.15,
    colliderHalfL: 2.4,
    pedestalOffset: { x: 11.4, z: 4.5, yaw: -0.45 },
  },
  {
    id: 'veh_gelaendewagen',
    name: 'Baja Nomad 4x4',
    category: 'Geländewagen',
    model: 'offroad',
    price: 11200,
    resaleRatio: 0.65,
    topSpeed: 20.0,
    displayTopSpeedKmh: 170,
    acceleration: 22,
    handling: 2.0,
    conditionMax: 100,
    defaultColor: '#f59e0b',
    paintOptions: [
      { id: 'desert', name: 'Wüstengold', hex: '#f59e0b' },
      { id: 'olive', name: 'Olivgrün', hex: '#65a30d' },
      { id: 'rust', name: 'Canyon-Rot', hex: '#ea580c' },
      { id: 'sand', name: 'Sandbeige', hex: '#d6c7a1' },
      { id: 'graphite', name: 'Stahlgrau', hex: '#52525b' },
    ],
    description: 'Höhergelegter Offroader mit Frontbügel, Stollenreifen und Reserverad.',
    statsRating: { speed: 60, accel: 68, handling: 66 },
    colliderHalfW: 1.18,
    colliderHalfL: 2.35,
    pedestalOffset: { x: -11.4, z: -4.8, yaw: 2.65 },
  },
  {
    id: 'veh_pickup',
    name: 'Titan Hauler Crew',
    category: 'Pickup',
    model: 'pickup',
    price: 8900,
    resaleRatio: 0.65,
    topSpeed: 19.0,
    displayTopSpeedKmh: 168,
    acceleration: 21,
    handling: 1.8,
    conditionMax: 100,
    defaultColor: '#ea580c',
    paintOptions: [
      { id: 'copper', name: 'Kupferorange', hex: '#ea580c' },
      { id: 'steel', name: 'Stahlblau', hex: '#0284c7' },
      { id: 'pine', name: 'Tannengrün', hex: '#15803d' },
      { id: 'white', name: 'Arbeitsweiß', hex: '#e2e8f0' },
      { id: 'crimson', name: 'Signalrot', hex: '#dc2626' },
    ],
    description: 'Kräftiger Pickup mit offener Ladefläche und Überrollbügel.',
    statsRating: { speed: 56, accel: 62, handling: 58 },
    colliderHalfW: 1.18,
    colliderHalfL: 2.6,
    pedestalOffset: { x: -3.8, z: -4.8, yaw: 2.95 },
  },
  {
    id: 'veh_luxusauto',
    name: 'Monarch Royale',
    category: 'Luxusauto',
    model: 'luxury',
    price: 22500,
    resaleRatio: 0.65,
    topSpeed: 24.5,
    displayTopSpeedKmh: 230,
    acceleration: 25,
    handling: 2.1,
    conditionMax: 100,
    defaultColor: '#7c3aed',
    paintOptions: [
      { id: 'royal', name: 'Königsviolett', hex: '#7c3aed' },
      { id: 'gold', name: 'Champagnergold', hex: '#ca8a04' },
      { id: 'obsidian', name: 'Onyxschwarz', hex: '#18181b' },
      { id: 'pearl', name: 'Elfenbein', hex: '#fafaf9' },
      { id: 'sapphire', name: 'Saphirblau', hex: '#1d4ed8' },
    ],
    description: 'Langes Flaggschiff mit Gold-Kühlergrill, Panoramadach und Samt-Feeling.',
    statsRating: { speed: 78, accel: 74, handling: 70 },
    colliderHalfW: 1.15,
    colliderHalfL: 2.65,
    pedestalOffset: { x: 3.8, z: -4.8, yaw: -2.95 },
  },
  {
    id: 'veh_supersportwagen',
    name: 'Valkyrie Hyperion',
    category: 'Supersportwagen',
    model: 'supercar',
    price: 42000,
    resaleRatio: 0.65,
    topSpeed: 31.0,
    displayTopSpeedKmh: 325,
    acceleration: 35,
    handling: 2.95,
    conditionMax: 100,
    defaultColor: '#06b6d4',
    paintOptions: [
      { id: 'cyan', name: 'Plasma-Cyan', hex: '#06b6d4' },
      { id: 'magenta', name: 'Neon-Magenta', hex: '#ec4899' },
      { id: 'gold', name: 'Solar-Gold', hex: '#facc15' },
      { id: 'scarlet', name: 'Hyper-Rot', hex: '#f43f5e' },
      { id: 'lime', name: 'Acid-Lime', hex: '#a3e635' },
    ],
    description: 'Ultraflacher Aero-Bolide mit GT-Flügel, Diffusor und brachialem Schub.',
    statsRating: { speed: 99, accel: 98, handling: 96 },
    colliderHalfW: 1.18,
    colliderHalfL: 2.4,
    pedestalOffset: { x: 11.4, z: -4.8, yaw: -2.65 },
  },
];

export const VEHICLE_CATALOG_BY_ID: Record<string, VehicleCatalogItem> = Object.fromEntries(
  VEHICLE_CATALOG.map((v) => [v.id, v])
);

export const VEHICLE_CATALOG_BY_MODEL: Record<VehicleModelType, VehicleCatalogItem> = Object.fromEntries(
  VEHICLE_CATALOG.map((v) => [v.model, v])
) as Record<VehicleModelType, VehicleCatalogItem>;

export interface DealershipConfig {
  id: string;
  name: string;
  subtitle: string;
  district: DistrictId;
  center: { x: number; z: number };
  width: number;
  depth: number;
  height: number;
  doorPos: { x: number; z: number };
  salespersonName: string;
  salespersonRole: string;
  salespersonPos: { x: number; z: number };
  spawnPads: { x: number; z: number; yaw: number }[];
}

export const DEALERSHIP_CONFIG: DealershipConfig = {
  id: 'autohaus_apex',
  name: 'Apex Autohaus',
  subtitle: 'Showroom, Kauf & Fahrzeug-Schlüssel',
  district: 'downtown',
  center: { x: -71, z: -258 },
  width: 32,
  depth: 20,
  height: 7.8,
  doorPos: { x: -71, z: -246.2 },
  salespersonName: 'Markus Vance',
  salespersonRole: 'Chef-Autoverkäufer',
  salespersonPos: { x: -71, z: -258.2 },
  spawnPads: [
    { x: -80, z: -241.2, yaw: 0 },
    { x: -62, z: -241.2, yaw: 0 },
    { x: -71, z: -232.0, yaw: Math.PI / 2 },
    { x: -57, z: -232.0, yaw: Math.PI / 2 },
    { x: -85, z: -232.0, yaw: -Math.PI / 2 },
    { x: -46.0, z: -250.0, yaw: 0 },
    { x: -96.0, z: -250.0, yaw: 0 },
  ],
};

// Walk-in wall colliders leaving the front South entrance (x: -75.5..-66.5) wide open!
export const DEALERSHIP_WALL_COLLIDERS = [
  // Back (North) wall
  { minX: -87.4, maxX: -54.6, minZ: -268.4, maxZ: -267.2 },
  // Left (West) wall
  { minX: -87.4, maxX: -86.2, minZ: -268.4, maxZ: -247.6 },
  // Right (East) wall
  { minX: -55.8, maxX: -54.6, minZ: -268.4, maxZ: -247.6 },
  // Front (South) left wing wall
  { minX: -87.4, maxX: -75.6, minZ: -248.6, maxZ: -247.6 },
  // Front (South) right wing wall
  { minX: -66.4, maxX: -54.6, minZ: -248.6, maxZ: -247.6 },
  // Reception / Sales Counter in center
  { minX: -73.6, maxX: -68.4, minZ: -257.6, maxZ: -256.2 },
];

export function isValidPaintHex(catalogId: string, colorHex: string): boolean {
  const item = VEHICLE_CATALOG_BY_ID[catalogId];
  if (!item) return false;
  const normalized = colorHex.trim().toLowerCase();
  return item.paintOptions.some((p) => p.hex.toLowerCase() === normalized);
}

export function calculateResalePrice(catalogId: string, condition: number): number {
  const item = VEHICLE_CATALOG_BY_ID[catalogId];
  if (!item) return 0;
  const condFactor = Math.max(0.45, Math.min(1, condition / 100));
  return Math.round(item.price * item.resaleRatio * condFactor);
}

export function isVehicleAccessAllowed(
  vehicle: {
    ownerUserId?: string | null;
    permissions?: VehicleKeyPermission[];
  },
  userId: string,
  now = Date.now()
): boolean {
  if (!userId || !vehicle.ownerUserId) return false;
  if (vehicle.ownerUserId === userId) return true;
  if (!Array.isArray(vehicle.permissions)) return false;
  return vehicle.permissions.some(
    (perm) =>
      perm.granteeUserId === userId &&
      perm.canDrive &&
      (perm.expiresAt === null || perm.expiresAt > now)
  );
}

export function formatLicensePlate(seed: string): string {
  const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const l1 = letters[hash % letters.length];
  const l2 = letters[(hash >>> 5) % letters.length];
  const num = 100 + ((hash >>> 10) % 899);
  return `SY-${l1}${l2} ${num}`;
}

export function generateKeyCode(seed: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let out = 'KEY-';
  for (let i = 0; i < 6; i++) {
    out += chars[(hash >>> (i * 5)) % chars.length];
  }
  return out;
}

export function findAvailableSpawnPad(
  existingVehicles: { x: number; z: number }[]
): { x: number; z: number; yaw: number } {
  for (const pad of DEALERSHIP_CONFIG.spawnPads) {
    const occupied = existingVehicles.some((v) => Math.hypot(v.x - pad.x, v.z - pad.z) < 4.5);
    if (!occupied) return pad;
  }
  const fallback = DEALERSHIP_CONFIG.spawnPads[0];
  return {
    x: fallback.x + (Math.random() - 0.5) * 4,
    z: fallback.z + 3,
    yaw: fallback.yaw,
  };
}

export function resolveVehicleStats(model: VehicleModelType | LegacyVehicleModelType): {
  topSpeed: number;
  acceleration: number;
  handling: number;
} {
  if (model in VEHICLE_CATALOG_BY_MODEL) {
    const c = VEHICLE_CATALOG_BY_MODEL[model as VehicleModelType];
    return { topSpeed: c.topSpeed, acceleration: c.acceleration, handling: c.handling };
  }
  if (model === 'coupe') return { topSpeed: 24, acceleration: 25, handling: 2.4 };
  if (model === 'cartel_suv') return { topSpeed: 20, acceleration: 21, handling: 1.9 };
  if (model === 'van') return { topSpeed: 17.5, acceleration: 17, handling: 1.7 };
  return { topSpeed: 20, acceleration: 20, handling: 2.1 };
}

export function normalizeCatalogModel(model: string): VehicleModelType {
  if (model in VEHICLE_CATALOG_BY_MODEL) return model as VehicleModelType;
  if (model === 'coupe') return 'sports';
  if (model === 'cartel_suv') return 'suv';
  if (model === 'van') return 'pickup';
  return 'sedan';
}
