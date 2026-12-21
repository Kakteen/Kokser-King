import type { DistrictId } from './types.ts';

export interface ShopItemDef {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string;
  color: string;
  rarity?: 'Gewöhnlich' | 'Ungewöhnlich' | 'Selten' | 'Sehr selten' | 'Episch' | 'Legendär';
  isFurniture?: boolean;
  furnitureItemId?: string;
  isSeed?: boolean;
  seedId?: string;
}

export interface ShopDef {
  id: string;
  name: string;
  subtitle: string;
  district: DistrictId;
  pos: { x: number; z: number };
  doorPos: { x: number; z: number };
  signPos: { x: number; z: number };
  vendorName: string;
  vendorRole: string;
  exteriorStyle: 'furniture_store' | 'garden_store' | 'seed_store';
  accentColor: string;
  items: ShopItemDef[];
}

export const FURNITURE_SHOP_ITEMS: ShopItemDef[] = [
  { id: 'f_sofa', name: 'Designer-Sofa', category: 'Sitzmöbel', price: 180, description: 'Gemütliches 3-Sitzer Stoffsofa für Wohnzimmer und Lounges.', color: '#475569', isFurniture: true, furnitureItemId: 'sofa_modern' },
  { id: 'f_armchair', name: 'Leder-Sessel', category: 'Sitzmöbel', price: 110, description: 'Klassischer Lounge-Sessel aus dunklem Echtleder.', color: '#78350f', isFurniture: true, furnitureItemId: 'armchair_leather' },
  { id: 'f_chair', name: 'Büro- & Esstischstuhl', category: 'Sitzmöbel', price: 75, description: 'Ergonomischer Stuhl passend zu Esstisch oder Schreibtisch.', color: '#1e293b', isFurniture: true, furnitureItemId: 'chair_office' },
  { id: 'f_table', name: 'Eichen-Esstisch', category: 'Tische', price: 130, description: 'Massiver Holztisch für Küche, Essbereich oder Besprechungen.', color: '#92400e', isFurniture: true, furnitureItemId: 'table_wood' },
  { id: 'f_desk', name: 'Chef-Schreibtisch', category: 'Tische', price: 190, description: 'Moderner Schreibtisch mit Metallrahmen und Monitor-Ablage.', color: '#27272a', isFurniture: true, furnitureItemId: 'desk_office' },
  { id: 'f_bed_single', name: 'Einzelbett', category: 'Betten', price: 160, description: 'Kompaktes Bett für Studios und Gästezimmer.', color: '#334155', isFurniture: true, furnitureItemId: 'bed_single' },
  { id: 'f_bed_king', name: 'King-Size Luxusbett', category: 'Betten', price: 420, description: 'Breites Doppelbett mit gepolstertem Kopfteil und Nachttischen.', color: '#581c87', isFurniture: true, furnitureItemId: 'bed_king' },
  { id: 'f_shelf', name: 'Schwerlast-Regal', category: 'Schränke', price: 140, description: 'Stabiles Metallregal für Vorräte, Kisten und Werkzeug.', color: '#64748b', isFurniture: true, furnitureItemId: 'shelf_storage' },
  { id: 'f_wardrobe', name: 'Kleiderschrank', category: 'Schränke', price: 210, description: 'Zweitüriger Holzschrank mit viel Stauraum.', color: '#713f12', isFurniture: true, furnitureItemId: 'wardrobe_classic' },
  { id: 'f_safe', name: 'Stahl-Tresor', category: 'Schränke', price: 450, description: 'Massiver Sicherheitstresor für Bargeld und geheime Akten.', color: '#18181b', isFurniture: true, furnitureItemId: 'safe_steel' },
  { id: 'f_kitchen', name: 'Einbauküche mit Theke', category: 'Küche', price: 380, description: 'Komplette Küchenzeile mit Spüle, Kochfeld und Arbeitsplatte.', color: '#cbd5e1', isFurniture: true, furnitureItemId: 'kitchen_unit' },
  { id: 'f_tv', name: 'Smart-TV & Lowboard', category: 'Elektronik', price: 260, description: 'Großer Flachbildschirm auf modernem Sideboard.', color: '#0f172a', isFurniture: true, furnitureItemId: 'tv_stand' },
  { id: 'f_lamp', name: 'Stehlampe Warmweiß', category: 'Lampen', price: 85, description: 'Stilvolle Stehlampe für gemütliche Raumbeleuchtung.', color: '#fbbf24', isFurniture: true, furnitureItemId: 'lamp_floor' },
  { id: 'f_rug', name: 'Design-Teppich', category: 'Teppiche', price: 150, description: 'Großer gewebter Teppich zur optischen Raumgestaltung.', color: '#991b1b', isFurniture: true, furnitureItemId: 'rug_persian' },
];

export const GARDEN_SHOP_ITEMS: ShopItemDef[] = [
  // Erde & Substrate
  { id: 'soil_normal', name: 'Normale Blumenerde', category: 'Erde & Substrate', price: 35, description: 'Solide Standard-Erde für den Grundanbau.', color: '#78350f' },
  { id: 'soil_premium', name: 'Hochwertige Pflanzenerde', category: 'Erde & Substrate', price: 55, description: 'Nährstoffreiche Spezialerde für schnelleres Wachstum.', color: '#53382c' },
  { id: 'soil_universal', name: 'Universalerde', category: 'Erde & Substrate', price: 45, description: 'Ausgewogene Universalerde für Innen- und Außenbereiche.', color: '#654321' },
  { id: 'soil_deco', name: 'Dekorative Erde', category: 'Erde & Substrate', price: 65, description: 'Fein strukturierte Oberflächen-Erde für schöne Töpfe.', color: '#4a3219' },
  { id: 'soil_mix', name: 'Substratmischung Pro', category: 'Erde & Substrate', price: 90, description: 'Hochwertige Profi-Erdemischung mit organischen Zusätzen.', color: '#3d2314' },

  // Töpfe & Behälter
  { id: 'pot_klassik', name: 'Blumentopf „Klassik“', category: 'Töpfe', price: 120, description: 'Terrakotta-Pflanztopf für alle Samen-Sorten.', color: '#b45309', isFurniture: true, furnitureItemId: 'pot_basic' },
  { id: 'pot_hydro_shop', name: 'Hydroponik-Blumentopf „Pro“', category: 'Töpfe', price: 340, description: 'Beleuchtetes Hydro-System mit +1 Bonus-Frucht (Reifezeit bleibt exakt 10/15 Min.).', color: '#06b6d4', isFurniture: true, furnitureItemId: 'pot_hydro' },
  { id: 'topf_klein', name: 'Kleiner Blumentopf', category: 'Töpfe', price: 40, description: 'Kompakter Keramiktopf für kleine Setzlinge.', color: '#d97706' },
  { id: 'topf_mittel', name: 'Mittlerer Pflanzkübel', category: 'Töpfe', price: 75, description: 'Robuster Kübel für wachsende Pflanzen.', color: '#b45309' },
  { id: 'topf_keramik', name: 'Designer-Keramiktopf', category: 'Töpfe', price: 110, description: 'Eleganter glasierter Keramiktopf.', color: '#3b82f6' },
  { id: 'topf_kunststoff', name: 'Kunststoff-Pflanztopf', category: 'Töpfe', price: 60, description: 'Leichter, bruchsicherer Kunststofftopf.', color: '#475569' },
  { id: 'topf_container', name: 'Großer Pflanzcontainer', category: 'Töpfe', price: 220, description: 'Großvolumiger Industrie-Pflanzcontainer.', color: '#1e293b' },

  // Gartenausstattung
  { id: 'gear_kanne', name: 'Garten-Gießkanne', category: 'Ausstattung', price: 45, description: 'Klassische Zink-Gießkanne für die Bewässerung.', color: '#64748b' },
  { id: 'gear_schale', name: 'Pflanzenschale', category: 'Ausstattung', price: 30, description: 'Flache Schale für Anzucht und Stecklinge.', color: '#78716c' },
  { id: 'gear_untersetzer', name: 'Topf-Untersetzer', category: 'Ausstattung', price: 15, description: 'Praktischer Wasserschutz für Blumentöpfe.', color: '#a8a29e' },
  { id: 'gear_tisch', name: 'Gartentisch', category: 'Ausstattung', price: 115, description: 'Wetterfester Arbeitstisch für den Garten.', color: '#78350f' },
  { id: 'gear_lampe', name: 'Pflanzenlampe Deko', category: 'Ausstattung', price: 180, description: 'Dekorative LED-Pflanzenleuchte für den Innenraum.', color: '#a855f7' },
  { id: 'gear_regal', name: 'Gartenregal', category: 'Ausstattung', price: 130, description: 'Regal für Töpfe, Erde und Zubehör.', color: '#57534e' },
  { id: 'gear_zaun', name: 'Gartenzaun-Element', category: 'Ausstattung', price: 85, description: 'Dekoratives Holzzaun-Modul.', color: '#b45309' },
  { id: 'gear_weg', name: 'Gartenweg-Fliese', category: 'Ausstattung', price: 95, description: 'Steinplatte für Gartenwege.', color: '#71717a' },
  { id: 'gear_stein', name: 'Dekorativer Gartenstein', category: 'Ausstattung', price: 40, description: 'Naturstein zur Beetgestaltung.', color: '#a8a29e' },
  { id: 'gear_set', name: 'Gartenmöbel-Set', category: 'Ausstattung', price: 290, description: 'Tisch und Stühle für den Außenbereich.', color: '#334155' },
];

export const WORLD_SHOPS: ShopDef[] = [
  {
    id: 'shop_furniture',
    name: 'Möbelshop „Design & Home“',
    subtitle: 'Exklusive Möbel, Lampen und Inneneinrichtung',
    district: 'geschaeftsviertel',
    pos: { x: 118, z: -188 },
    doorPos: { x: 118, z: -179.2 },
    signPos: { x: 124.2, z: -178.0 },
    vendorName: 'Julian Thorne',
    vendorRole: 'Möbel-Experte',
    exteriorStyle: 'furniture_store',
    accentColor: '#06b6d4',
    items: FURNITURE_SHOP_ITEMS,
  },
  {
    id: 'shop_garden',
    name: 'Gartenshop „Grüner Daumen“',
    subtitle: 'Erde, Blumentöpfe und Gartenausstattung (keine Samen)',
    district: 'vorstadt',
    pos: { x: -165, z: -188 },
    doorPos: { x: -165, z: -179.2 },
    signPos: { x: -158.8, z: -178.0 },
    vendorName: 'Clara Weide',
    vendorRole: 'Gärtnerin',
    exteriorStyle: 'garden_store',
    accentColor: '#22c55e',
    items: GARDEN_SHOP_ITEMS,
  },
];

export const SHOP_BY_ID: Record<string, ShopDef> = Object.fromEntries(WORLD_SHOPS.map((s) => [s.id, s]));
