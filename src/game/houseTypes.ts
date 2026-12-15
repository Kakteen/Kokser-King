export interface HouseTypeDef {
  id: string;
  name: string;
  price: number;
  rooms: number;
  surfaceAreaSqM: number;
  furnitureCapacity: number;
  description: string;
  style: 'apartment' | 'small_house' | 'family_house' | 'large_house' | 'warehouse' | 'villa';
  previewColor: string;
}

export const HOUSE_TYPES: HouseTypeDef[] = [
  {
    id: 'house_apartment',
    name: 'Kleine Wohnung',
    price: 1500,
    rooms: 1,
    surfaceAreaSqM: 35,
    furnitureCapacity: 12,
    description: 'Günstigste Wohnmöglichkeit. Ein kompakter Raum für den Einstieg.',
    style: 'apartment',
    previewColor: '#71717a',
  },
  {
    id: 'house_small',
    name: 'Kleines Haus',
    price: 4500,
    rooms: 3,
    surfaceAreaSqM: 75,
    furnitureCapacity: 25,
    description: 'Mehrere Räume, kleine Küche und Wohnzimmer mit Platz für erste Geräte.',
    style: 'small_house',
    previewColor: '#10b981',
  },
  {
    id: 'house_medium',
    name: 'Mittleres Einfamilienhaus',
    price: 9500,
    rooms: 5,
    surfaceAreaSqM: 140,
    furnitureCapacity: 45,
    description: 'Größere Zimmer, Schlafzimmer, Küche und extra Raum für Pflanztöpfe & Mixer.',
    style: 'family_house',
    previewColor: '#0ea5e9',
  },
  {
    id: 'house_large',
    name: 'Großes Haus',
    price: 18000,
    rooms: 8,
    surfaceAreaSqM: 260,
    furnitureCapacity: 75,
    description: 'Mehrere Etagen, großer Keller und viel Platz für Möbel und Laborgeräte.',
    style: 'large_house',
    previewColor: '#6366f1',
  },
  {
    id: 'house_warehouse',
    name: 'Großes Lagerhaus',
    price: 28000,
    rooms: 4,
    surfaceAreaSqM: 450,
    furnitureCapacity: 120,
    description: 'Industrielle Lagerhalle mit Betonboden, Metallwänden und riesiger Kapazität.',
    style: 'warehouse',
    previewColor: '#f97316',
  },
  {
    id: 'house_villa',
    name: 'Luxusvilla',
    price: 45000,
    rooms: 12,
    surfaceAreaSqM: 650,
    furnitureCapacity: 180,
    description: 'Teuerste Luxusvilla mit Garage, Garten, Terrasse und exklusiver Ausstattung.',
    style: 'villa',
    previewColor: '#a855f7',
  },
];

export interface FurnitureDef {
  id: string;
  name: string;
  category: 'beds' | 'sofas' | 'tables' | 'storage' | 'lighting' | 'rugs' | 'decor' | 'plants' | 'workbenches' | 'mixers';
  price: number;
  description: string;
  size: { w: number; d: number; h: number };
  color: string;
}

export const FURNITURE_CATALOG: FurnitureDef[] = [
  // Beds
  { id: 'furn_bed_single', name: 'Einzelbett', category: 'beds', price: 250, description: 'Gemütliches Einzelbett für das Schlafzimmer.', size: { w: 1.2, d: 2.0, h: 0.8 }, color: '#3b82f6' },
  { id: 'furn_bed_double', name: 'Luxus Doppelbett', category: 'beds', price: 600, description: 'Breites Doppelbett mit hochwertiger Matratze.', size: { w: 1.8, d: 2.0, h: 0.9 }, color: '#1d4ed8' },

  // Sofas & Chairs
  { id: 'furn_sofa_2s', name: 'Zweier-Sofa', category: 'sofas', price: 350, description: 'Bequemes Stoffsofa für das Wohnzimmer.', size: { w: 1.6, d: 0.9, h: 0.8 }, color: '#44403c' },
  { id: 'furn_sofa_lounge', name: 'Leder-Lounge Sessel', category: 'sofas', price: 480, description: 'Edler Ledersessel mit hohem Sitzkomfort.', size: { w: 0.9, d: 0.9, h: 0.9 }, color: '#78350f' },

  // Tables & Chairs
  { id: 'furn_table_wood', name: 'Holztisch', category: 'tables', price: 200, description: 'Massiver Esstisch aus Eichenholz.', size: { w: 1.5, d: 0.9, h: 0.75 }, color: '#b45309' },
  { id: 'furn_chair', name: 'Design Stuhl', category: 'tables', price: 90, description: 'Schlichter, eleganter Stuhl.', size: { w: 0.5, d: 0.5, h: 0.9 }, color: '#57534e' },

  // Storage
  { id: 'furn_shelf_metal', name: 'Metall-Regal', category: 'storage', price: 320, description: 'Robustes Schwerlastregal für Vorräte und Ausrüstung.', size: { w: 1.2, d: 0.5, h: 1.8 }, color: '#52525b' },
  { id: 'furn_wardrobe', name: 'Kleiderschrank', category: 'storage', price: 550, description: 'Großer Kleiderschrank mit Schiebetüren.', size: { w: 1.8, d: 0.6, h: 2.0 }, color: '#292524' },

  // Lighting
  { id: 'furn_lamp_floor', name: 'Stehlampe', category: 'lighting', price: 120, description: 'Moderne Stehlampe mit warmem Licht.', size: { w: 0.4, d: 0.4, h: 1.6 }, color: '#facc15' },
  { id: 'furn_ceiling_light', name: 'Deckenleuchte', category: 'lighting', price: 180, description: 'Helle LED-Deckenbeleuchtung.', size: { w: 0.6, d: 0.6, h: 0.2 }, color: '#fef08a' },

  // Rugs
  { id: 'furn_rug_modern', name: 'Designer Teppich', category: 'rugs', price: 150, description: 'Weicher, gemusterter Teppich.', size: { w: 2.0, d: 1.5, h: 0.05 }, color: '#0f766e' },

  // Decor
  { id: 'furn_painting', name: 'Wandgemälde', category: 'decor', price: 210, description: 'Kunstvolles Ölgemälde für die Wohnzimmerwand.', size: { w: 1.2, d: 0.1, h: 0.9 }, color: '#be185d' },

  // Plants
  { id: 'furn_pot_small', name: 'Pflanztopf (Klein)', category: 'plants', price: 60, description: 'Standard Pflanztopf für Setzlinge.', size: { w: 0.6, d: 0.6, h: 0.6 }, color: '#15803d' },
  { id: 'furn_pot_large', name: 'Pflanzkübel (Groß)', category: 'plants', price: 150, description: 'Großer Tonkübel für ausgewachsene Pflanzen.', size: { w: 1.0, d: 1.0, h: 0.9 }, color: '#166534' },

  // Workbenches & Mixers
  { id: 'furn_workbench', name: 'Labor-Werkbank', category: 'workbenches', price: 1200, description: 'Professionelle Werkbank zur Verarbeitung von Rohstoffen.', size: { w: 2.0, d: 0.9, h: 0.9 }, color: '#334155' },
  { id: 'furn_mixer', name: 'Syndikat Mixer', category: 'mixers', price: 850, description: 'Hochpräziser Mixer zum Kombinieren von bis zu 4 Zutaten.', size: { w: 0.8, d: 0.8, h: 1.0 }, color: '#059669' },
];

export interface PlacedFurnitureInstance {
  instanceId: string;
  furnitureId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  // If it's a plant pot, keep track of its plant state
  plantState?: {
    seedId?: string;
    phase: number; // 0..5
    plantedAt: number;
    growthSecTotal: number;
  };
}
