import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Crown,
  DollarSign,
  Eye,
  EyeOff,
  Flag,
  Home,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Store,
  Swords,
  Trees,
  Unlock,
} from 'lucide-react';
import {
  ALL_BUILDINGS,
  ATM_POINTS,
  DISTRICT_GATES,
  ROADS,
  SHIPPING_CONTAINERS,
} from '../game/cityLayout';
import {
  CARTEL_NPCS,
  DISTRICTS,
  DISTRICT_ORDER,
  FACTIONS,
  MISSIONS,
  PROPERTIES,
  SUPPLIERS,
  getDistrictAt,
} from '../game/gameData';
import { getDistrictProgressInfo, isDistrictBusinessUnlocked } from '../game/gameLogic';
import { HOUSES } from '../game/housesData';
import { WORLD_SHOPS } from '../game/shopsData';
import { DistrictId, GameState, MinimapEntity } from '../game/types';

interface CityMapPanelProps {
  state: GameState;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  currentDistrict: DistrictId;
  minimapEntities: MinimapEntity[];
  onFastTravel: (x: number, z: number) => void;
  onTerritoryCampaign: (districtId: DistrictId, mode: 'player' | 'benzie') => void;
  onStartDistrictQuest: (districtId: DistrictId) => void;
  onDefeatDistrictBenzie: (districtId: DistrictId) => void;
  onOpenHouseModal?: (houseId: string) => void;
  onOpenShopModal?: (shopId: string) => void;
  onCloseTablet: () => void;
}

type PinCategory = 'houses' | 'shops' | 'suppliers' | 'cartel' | 'landmarks' | 'atms';
type FilterMode = 'all' | 'houses' | 'shops' | 'key';

interface MapPinItem {
  id: string;
  houseId?: string;
  shopId?: string;
  houseUnlocked?: boolean;
  name: string;
  shortLabel: string;
  subtitle: string;
  category: PinCategory;
  district: DistrictId;
  x: number;
  z: number;
  color: string;
  stroke: string;
  owned?: boolean;
  isStarterHouse?: boolean;
  price?: number;
  isBoss?: boolean;
  priority: number;
}

const FACTION_KEYS: ('player' | 'benzie' | 'westside_crew' | 'dock_syndicate')[] = [
  'player',
  'benzie',
  'westside_crew',
  'dock_syndicate',
];

// Organic, sunlit Schedule-1 biome colors + curved non-rectangular district paths
const DISTRICT_MAP_THEME: Record<
  DistrictId,
  { ground: string; labelBg: string; accent: string; organicPath: string; labelPos: [number, number] }
> = {
  vorstadt: {
    ground: '#3d6e41',
    labelBg: '#166534',
    accent: '#86efac',
    organicPath:
      'M -282 -268 C -245 -292 -185 -292 -144 -274 C -134 -220 -132 -120 -136 -6 C -185 8 -238 10 -282 -12 C -306 -72 -302 -128 -292 -185 C -298 -225 -298 -252 -282 -268 Z',
    labelPos: [-210, -258],
  },
  downtown: {
    ground: '#46525e',
    labelBg: '#047857',
    accent: '#6ee7b7',
    organicPath:
      'M -142 -276 C -98 -290 -42 -290 -2 -272 C 8 -210 6 -105 -2 -4 C -46 8 -98 10 -138 -4 C -144 -90 -146 -190 -142 -276 Z',
    labelPos: [-70, -264],
  },
  geschaeftsviertel: {
    ground: '#2f5066',
    labelBg: '#0e7490',
    accent: '#67e8f9',
    organicPath:
      'M -2 -274 C 46 -288 102 -284 140 -266 C 148 -195 144 -95 138 -2 C 92 8 42 10 -2 -2 C -8 -90 -8 -188 -2 -274 Z',
    labelPos: [70, -264],
  },
  luxusviertel: {
    ground: '#4c3e6b',
    labelBg: '#7e22ce',
    accent: '#d8b4fe',
    organicPath:
      'M 138 -266 C 192 -288 258 -286 292 -246 C 308 -182 308 -95 292 -8 C 242 8 184 10 138 -2 C 132 -92 132 -182 138 -266 Z',
    labelPos: [212, -256],
  },
  westside: {
    ground: '#634c30',
    labelBg: '#b45309',
    accent: '#fcd34d',
    organicPath:
      'M -282 -10 C -232 4 -182 6 -140 -4 C -132 82 -130 186 -142 276 C -196 294 -254 288 -284 256 C -304 198 -280 142 -276 88 C -292 48 -296 15 -282 -10 Z',
    labelPos: [-214, 256],
  },
  hafen: {
    ground: '#2d4c5e',
    labelBg: '#0369a1',
    accent: '#7dd3fc',
    organicPath:
      'M -140 -4 C -92 6 -42 6 0 -2 C 8 92 6 196 -4 280 C -48 294 -100 292 -142 276 C -148 188 -148 86 -140 -4 Z',
    labelPos: [-70, 256],
  },
  industrie: {
    ground: '#574437',
    labelBg: '#c2410c',
    accent: '#fdba74',
    organicPath:
      'M 0 -2 C 48 6 98 6 140 -4 C 148 92 146 196 138 278 C 92 292 42 292 -4 280 C -8 188 -8 92 0 -2 Z',
    labelPos: [70, 256],
  },
  benzie_viertel: {
    ground: '#5e272e',
    labelBg: '#b91c1c',
    accent: '#fca5a5',
    organicPath:
      'M 140 -4 C 192 6 248 6 292 -8 C 312 68 312 168 292 246 C 254 288 192 292 138 278 C 132 186 132 92 140 -4 Z',
    labelPos: [216, 256],
  },
};

const ROUNDABOUT_SPOTS: { id: string; name: string; x: number; z: number; kind: string }[] = [
  { id: 'rb_dt', name: 'Downtown Brunnen-Kreisel', x: -46, z: -46, kind: 'fountain' },
  { id: 'rb_ges', name: 'Finanz-Obelisk Kreisel', x: 46, z: -46, kind: 'obelisk' },
  { id: 'rb_vor', name: 'Vorstadt Garten-Kreisel', x: -190, z: -46, kind: 'garden' },
  { id: 'rb_ben', name: 'Benzie Plaza Kreisel', x: 190, z: 46, kind: 'fountain' },
];

// Lush organic trees scattered across parks, lawns, riverbanks, beaches & coastal hills (never a grid)
const ORGANIC_TREES: [number, number, number, string][] = [
  // Vorstadt suburban gardens & park edges
  [-264, -245, 5.2, '#2d6e35'], [-248, -220, 4.4, '#3a8442'], [-192, -220, 4.8, '#2d6e35'],
  [-155, -242, 4.2, '#43914a'], [-272, -162, 5.4, '#245e2c'], [-245, -148, 4.5, '#3a8442'],
  [-180, -155, 4.0, '#2d6e35'], [-154, -104, 4.8, '#2d6e35'], [-226, -104, 5.0, '#3a8442'],
  [-245, -58, 4.2, '#43914a'], [-274, -46, 5.2, '#245e2c'], [-178, -8, 4.3, '#3a8442'],
  // Riverbank trees along Hyland River
  [146, -240, 4.8, '#2d6e35'], [148, -192, 4.4, '#3a8442'], [134, -148, 4.5, '#2d6e35'],
  [144, -95, 4.2, '#43914a'], [-134, 42, 4.2, '#2d6e35'], [-146, 88, 4.6, '#3a8442'],
  [-136, 152, 4.4, '#2d6e35'], [-146, 212, 4.8, '#3a8442'],
  // Luxusviertel manicured palms & cypresses
  [185, -245, 5.0, '#2c7a4b'], [238, -242, 5.4, '#35945b'], [278, -210, 5.8, '#2c7a4b'],
  [276, -148, 5.2, '#35945b'], [190, -148, 4.6, '#2c7a4b'], [274, -62, 5.0, '#35945b'],
  [185, -58, 4.4, '#2c7a4b'],
  // Downtown pocket trees
  [-86, -42, 3.8, '#3a8442'], [-36, -90, 3.6, '#2d6e35'], [-108, -190, 4.0, '#3a8442'],
  [-12, -162, 3.6, '#2d6e35'],
  // Westside & Benzie palms/shrubs
  [-276, 62, 4.8, '#4e7a34'], [-242, 108, 4.5, '#598c3c'], [-272, 185, 5.2, '#3d692c'],
  [280, 62, 5.0, '#337039'], [276, 178, 5.4, '#295c2e'], [228, 240, 4.8, '#337039'],
  // Surrounding hillsides & northern woods
  [-328, -172, 6.2, '#255c2b'], [-352, -162, 5.6, '#34753b'], [-265, -304, 6.4, '#255c2b'],
  [-210, -312, 7.2, '#2d6e35'], [-125, -308, 6.6, '#255c2b'], [-42, -310, 6.8, '#34753b'],
  [54, -306, 7.0, '#255c2b'], [148, -312, 6.6, '#2d6e35'], [242, -304, 7.4, '#255c2b'],
  [318, -262, 7.6, '#2d6e35'], [354, -225, 8.2, '#214f26'], [326, -152, 7.8, '#2d6e35'],
  [382, -170, 8.8, '#214f26'], [342, -88, 7.4, '#34753b'], [404, -102, 8.6, '#255c2b'],
  [324, -18, 7.0, '#2d6e35'], [372, 18, 7.8, '#214f26'], [334, 88, 7.6, '#2d6e35'],
  [392, 108, 8.4, '#255c2b'], [326, 168, 7.4, '#34753b'], [368, 218, 8.0, '#214f26'],
  [448, -148, 9.2, '#1e4722'], [462, -24, 8.8, '#255c2b'], [438, 146, 9.0, '#1e4722'],
];

// Base 16:9 (550:309 = 1.7799) SVG ViewBox
const BASE_VB_W = 1094.6;
const BASE_VB_H = 615;

export const CityMapPanel: React.FC<CityMapPanelProps> = ({
  state,
  playerX,
  playerZ,
  playerYaw,
  currentDistrict,
  minimapEntities,
  onFastTravel,
  onTerritoryCampaign,
  onStartDistrictQuest,
  onDefeatDistrictBenzie,
  onOpenHouseModal,
  onOpenShopModal,
  onCloseTablet,
}) => {
  const [selectedId, setSelectedId] = useState<DistrictId>(currentDistrict);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 8 });

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0, moved: false });
  const svgRef = useRef<SVGSVGElement | null>(null);

  const selectedDef = DISTRICTS[selectedId];
  const selectedTc = state.territoryControl[selectedId];
  const selectedProgress = getDistrictProgressInfo(state, selectedId);
  const activeMission = MISSIONS[state.activeMissionIndex];

  // Unified Schedule-1 Map Pins
  const allPins: MapPinItem[] = useMemo(() => {
    const pins: MapPinItem[] = [];

    for (const house of HOUSES) {
      const isStarter = Boolean(house.isStarterHouse);
      const owned = isStarter || Boolean(state.houses?.[house.id]?.owned);
      const unlocked = isDistrictBusinessUnlocked(state, house.district);
      const color = owned ? '#10b981' : unlocked ? '#f59e0b' : '#64748b';
      pins.push({
        id: `house_${house.id}`,
        houseId: house.id,
        houseUnlocked: unlocked,
        isStarterHouse: isStarter,
        name: isStarter ? `${house.name} (Dein Zuhause)` : house.name,
        shortLabel: isStarter ? 'Dein Zuhause' : `Haus · $${house.price.toLocaleString('de-DE')}`,
        subtitle: `${house.categoryLabel} · ${house.livingAreaSqm} m² Wohnfläche · ${house.roomCount} Räume · ${house.floors} ${house.floors === 1 ? 'Etage' : 'Etagen'}`,
        category: 'houses',
        district: house.district,
        x: house.doorPos.x,
        z: house.doorPos.z,
        color,
        stroke: owned ? '#ecfdf5' : unlocked ? '#fef3c7' : '#cbd5e1',
        owned,
        price: isStarter ? undefined : house.price,
        priority: 1,
      });
    }

    for (const shop of WORLD_SHOPS) {
      pins.push({
        id: shop.id,
        shopId: shop.id,
        name: shop.name,
        shortLabel: shop.name.split(' ')[0],
        subtitle: `${shop.subtitle} · Verkäufer: ${shop.vendorName}`,
        category: 'shops',
        district: shop.district,
        x: shop.doorPos.x,
        z: shop.doorPos.z,
        color: shop.accentColor,
        stroke: '#ffffff',
        priority: 1,
      });
    }

    for (const prop of PROPERTIES) {
      const owned = Boolean(state.properties[prop.id]?.owned);
      const isHouse = prop.type === 'hideout' || prop.type === 'warehouse';
      pins.push({
        id: `prop_${prop.id}`,
        name: prop.name,
        shortLabel: prop.name
          .replace('Hinterhof-', '')
          .replace('Garten-', '')
          .replace('Penthouse-Lounge ', '')
          .replace('Kartell-Casino ', '')
          .replace('Hafen-', ''),
        subtitle: isHouse
          ? `${prop.type === 'hideout' ? 'Versteck / Haus' : 'Lagerhaus'} · ${prop.storageCapacity} Lager · ${prop.workbenches} Werkbänke`
          : `Geschäft / Geldwäsche · +$${prop.dailyIncome}/Tag · Waschlimit $${prop.dailyLaunderCap.toLocaleString('de-DE')}`,
        category: isHouse ? 'houses' : 'shops',
        district: prop.district,
        x: prop.doorPos.x,
        z: prop.doorPos.z,
        color: isHouse ? (owned ? '#059669' : '#06b6d4') : owned ? '#eab308' : '#f59e0b',
        stroke: '#09090b',
        owned,
        price: prop.price,
        priority: 1,
      });
    }

    pins.push(
      {
        id: 'shop_apotheke',
        name: 'Apotheke Downtown',
        shortLabel: 'Apotheke',
        subtitle: 'Lokale Apotheke & Ladenzeile am Altstadt-Boulevard',
        category: 'shops',
        district: 'downtown',
        x: -24,
        z: -33.5,
        color: '#f59e0b',
        stroke: '#09090b',
        priority: 2,
      },
      {
        id: 'shop_kiosk',
        name: 'Kiosk & Markt',
        shortLabel: 'Kiosk & Markt',
        subtitle: 'Straßenkiosk & Treffpunkt im Zentrum von Downtown',
        category: 'shops',
        district: 'downtown',
        x: -71,
        z: -60,
        color: '#f59e0b',
        stroke: '#09090b',
        priority: 2,
      }
    );

    for (const sup of SUPPLIERS) {
      pins.push({
        id: `sup_${sup.id}`,
        name: sup.name,
        shortLabel: sup.alias,
        subtitle: `Rohstoff-Lieferant · ${sup.alias}`,
        category: 'suppliers',
        district: sup.district,
        x: sup.pos.x,
        z: sup.pos.z,
        color: '#a855f7',
        stroke: '#faf5ff',
        priority: 1,
      });
    }

    for (const cn of CARTEL_NPCS) {
      pins.push({
        id: `cartel_${cn.id}`,
        name: cn.name,
        shortLabel: cn.isBoss ? 'Benzie HQ' : cn.name.split(' ')[0],
        subtitle: cn.role,
        category: 'cartel',
        district: cn.district,
        x: cn.pos.x,
        z: cn.pos.z,
        color: '#dc2626',
        stroke: '#fde047',
        isBoss: cn.isBoss,
        priority: cn.isBoss ? 1 : 2,
      });
    }

    pins.push(
      {
        id: 'lm_park',
        name: 'Vorstadt Stadtpark & Teich',
        shortLabel: 'Stadtpark',
        subtitle: 'Grünanlage mit Teich, Spazierwegen & Ruhebänken',
        category: 'landmarks',
        district: 'vorstadt',
        x: -190,
        z: -104,
        color: '#22c55e',
        stroke: '#052e16',
        priority: 1,
      },
      {
        id: 'lm_wt_dt',
        name: 'Wasserturm Altstadt',
        shortLabel: 'Wasserturm',
        subtitle: 'Historischer Stahl-Wasserturm im Norden von Downtown',
        category: 'landmarks',
        district: 'downtown',
        x: -72,
        z: -88,
        color: '#38bdf8',
        stroke: '#082f49',
        priority: 2,
      },
      {
        id: 'lm_wt_ind',
        name: 'Wasserturm Industriegebiet',
        shortLabel: 'Industrie-Turm',
        subtitle: 'Versorgungsturm des östlichen Industriekomplexes',
        category: 'landmarks',
        district: 'industrie',
        x: 86,
        z: 178,
        color: '#38bdf8',
        stroke: '#082f49',
        priority: 2,
      },
      {
        id: 'lm_harbor_quay',
        name: 'Hafen-Containerkai',
        shortLabel: 'Container-Kai',
        subtitle: 'Tiefwasser-Pier mit Überseecontainern & Frachtschiffen',
        category: 'landmarks',
        district: 'hafen',
        x: -71,
        z: 256,
        color: '#0ea5e9',
        stroke: '#082f49',
        priority: 1,
      }
    );

    for (const atm of ATM_POINTS) {
      pins.push({
        id: atm.id,
        name: atm.name,
        shortLabel: 'ATM',
        subtitle: 'Bankautomat für Ein- und Auszahlungen',
        category: 'atms',
        district: atm.district,
        x: atm.x,
        z: atm.z,
        color: '#10b981',
        stroke: '#022c22',
        priority: 3,
      });
    }

    return pins;
  }, [state]);

  const visiblePins = useMemo(() => {
    return allPins.filter((p) => {
      if (filterMode === 'all') return true;
      if (filterMode === 'houses') return p.category === 'houses';
      if (filterMode === 'shops') return p.category === 'shops';
      return (
        p.category === 'suppliers' ||
        p.category === 'cartel' ||
        p.category === 'landmarks' ||
        p.category === 'atms'
      );
    });
  }, [allPins, filterMode]);

  const selectedPin = useMemo(
    () => allPins.find((p) => p.id === selectedPinId) ?? null,
    [allPins, selectedPinId]
  );

  // Live entities separated for layered map rendering
  const liveNpcs = useMemo(() => minimapEntities.filter((e) => e.type === 'npc'), [minimapEntities]);
  const liveVehicles = useMemo(
    () => minimapEntities.filter((e) => e.type === 'vehicle'),
    [minimapEntities]
  );
  const livePolice = useMemo(
    () => minimapEntities.filter((e) => e.type === 'police'),
    [minimapEntities]
  );
  const liveOtherPlayers = useMemo(
    () => minimapEntities.filter((e) => e.type === 'player_other'),
    [minimapEntities]
  );

  // Active SVG ViewBox
  const vbW = BASE_VB_W / zoom;
  const vbH = BASE_VB_H / zoom;
  const maxPanX = (BASE_VB_W - vbW) * 0.5 + 80;
  const maxPanY = (BASE_VB_H - vbH) * 0.5 + 80;
  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, pan.x));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, pan.y));
  const vbX = -vbW / 2 + clampedPanX;
  const vbY = -vbH / 2 + clampedPanY;

  const focusDistrict = (id: DistrictId, targetZoom = 1.85) => {
    setSelectedId(id);
    const b = DISTRICTS[id].bounds;
    setZoom(targetZoom);
    setPan({ x: (b.minX + b.maxX) / 2, y: (b.minZ + b.maxZ) / 2 });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 8 });
  };

  const focusPlayer = () => {
    setSelectedId(getDistrictAt(playerX, playerZ));
    setZoom(2.1);
    setPan({ x: playerX, y: playerZ });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: clampedPanX,
      origPanY: clampedPanY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active || !svgRef.current) return;
    const dxPx = e.clientX - dragRef.current.startX;
    const dyPx = e.clientY - dragRef.current.startY;
    if (Math.hypot(dxPx, dyPx) > 5) {
      dragRef.current.moved = true;
    }
    if (!dragRef.current.moved) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = vbW / Math.max(1, rect.width);
    const scaleY = vbH / Math.max(1, rect.height);
    setPan({
      x: dragRef.current.origPanX - dxPx * scaleX,
      y: dragRef.current.origPanY - dyPx * scaleY,
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const playerDeg = (-playerYaw * 180) / Math.PI;
  const counts = useMemo(
    () => ({
      houses: allPins.filter((p) => p.category === 'houses').length,
      shops: allPins.filter((p) => p.category === 'shops').length,
      key: allPins.filter(
        (p) =>
          p.category === 'suppliers' ||
          p.category === 'cartel' ||
          p.category === 'landmarks' ||
          p.category === 'atms'
      ).length,
    }),
    [allPins]
  );

  // Organic curving bridges where roads cross the Hyland River
  const riverBridges: { x: number; y: number; w: number; h: number }[] = [
    { x: 140, y: -232, w: 20, h: 11 },
    { x: 140, y: -168, w: 20, h: 11 },
    { x: 140, y: -104, w: 20, h: 11 },
    { x: 140, y: -46, w: 20, h: 11 },
    { x: 96, y: 0, w: 12, h: 20 },
    { x: 46, y: 0, w: 12, h: 20 },
    { x: 0, y: 0, w: 20, h: 20 },
    { x: -46, y: 0, w: 12, h: 20 },
    { x: -96, y: 0, w: 12, h: 20 },
    { x: -140, y: 46, w: 20, h: 11 },
    { x: -140, y: 104, w: 20, h: 11 },
    { x: -140, y: 168, w: 20, h: 11 },
    { x: -140, y: 232, w: 20, h: 11 },
  ];

  // Luxury villa swimming pools & Westside court details
  const pools: [number, number, number, number][] = [
    [186, -225, 16, 9],
    [238, -225, 14, 10],
    [188, -110, 14, 8],
    [240, 166, 16, 10],
  ];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* LEFT: Lively Organic Schedule-1 Style 550x309 Illustrated Map */}
      <div className="space-y-3 xl:col-span-8">
        {/* Filter & Map Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setFilterMode('all')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'all'
                  ? 'bg-emerald-600 text-white'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Alle ({allPins.length})
            </button>
            <button
              onClick={() => setFilterMode('houses')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'houses'
                  ? 'bg-cyan-600 text-white'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Home className="h-3.5 w-3.5 text-cyan-300" />
              Häuser & Verstecke ({counts.houses})
            </button>
            <button
              onClick={() => setFilterMode('shops')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'shops'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Store className="h-3.5 w-3.5 text-amber-400" />
              Geschäfte ({counts.shops})
            </button>
            <button
              onClick={() => setFilterMode('key')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filterMode === 'key'
                  ? 'bg-purple-600 text-white'
                  : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 text-purple-300" />
              Wichtige Orte ({counts.key})
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowLabels((v) => !v)}
              title="Ortsnamen auf der Karte umschalten"
              className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 whitespace-nowrap hover:bg-zinc-800"
            >
              {showLabels ? (
                <Eye className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <EyeOff className="h-3.5 w-3.5 text-zinc-400" />
              )}
              Namen
            </button>
            <button
              onClick={focusPlayer}
              title="Auf deinen Standort zentrieren"
              className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 whitespace-nowrap hover:bg-zinc-800"
            >
              <LocateFixed className="h-3.5 w-3.5 text-sky-400" />
              Standort
            </button>
            {(() => {
              const starter = HOUSES.find((h) => h.isStarterHouse) ?? HOUSES[0];
              if (!starter) return null;
              return (
                <button
                  onClick={() => {
                    onFastTravel(starter.doorPos.x, starter.doorPos.z);
                    onCloseTablet();
                  }}
                  title="Direkt zum Start-Haus (Dein Zuhause) navigieren"
                  className="flex items-center gap-1 rounded-md border border-emerald-500/60 bg-emerald-600/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 whitespace-nowrap hover:bg-emerald-600/35"
                >
                  <Home className="h-3.5 w-3.5 text-emerald-400" />
                  Dein Zuhause
                </button>
              );
            })()}
            <div className="flex items-center rounded-md border border-zinc-700 bg-zinc-900">
              <button
                onClick={() => setZoom((z) => Math.max(1, +(z - 0.45).toFixed(2)))}
                title="Herauszoomen"
                className="px-2 py-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-num px-1.5 text-[11px] font-semibold text-zinc-300">
                {zoom.toFixed(1)}x
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(2.8, +(z + 0.45).toFixed(2)))}
                title="Hineinzoomen"
                className="px-2 py-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={resetView}
                title="Gesamtansicht (550×309)"
                className="border-l border-zinc-700 px-2 py-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 550 × 309 (16:9) Organic Illustrated Schedule-1 Map */}
        <div className="relative aspect-[550/309] w-full overflow-hidden rounded-xl border-2 border-zinc-700 bg-[#145680] shadow-2xl select-none">
          <div className="pointer-events-none absolute left-3 top-2.5 z-20 flex items-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-950/85 px-2 py-1 text-[10px] font-bold tracking-wider text-zinc-100 backdrop-blur-sm">
            <Compass className="h-3 w-3 text-amber-400" />
            NORDEN · HYLAND METRO
          </div>

          <svg
            ref={svgRef}
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            preserveAspectRatio="xMidYMid slice"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="h-full w-full cursor-grab active:cursor-grabbing"
          >
            <defs>
              <linearGradient id="vividOceanGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#196da1" />
                <stop offset="50%" stopColor="#145885" />
                <stop offset="100%" stopColor="#0d3d5e" />
              </linearGradient>
              <linearGradient id="coastalShallow" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#268bc2" />
                <stop offset="100%" stopColor="#1b6fa1" />
              </linearGradient>
              <linearGradient id="valleyGreenGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3c733f" />
                <stop offset="60%" stopColor="#2d5b31" />
                <stop offset="100%" stopColor="#224725" />
              </linearGradient>
              <linearGradient id="riverGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
              <pattern
                id="lockedHatch"
                width="14"
                height="14"
                patternTransform="rotate(45)"
                patternUnits="userSpaceOnUse"
              >
                <rect width="14" height="14" fill="rgba(9,9,11,0.62)" />
                <line x1="0" y1="0" x2="0" y2="14" stroke="rgba(239,68,68,0.28)" strokeWidth="3" />
              </pattern>
            </defs>

            {/* 1. Sunlit Ocean Water & Shallow Coastal Shelf */}
            <rect x={-950} y={-650} width={1900} height={1300} fill="url(#vividOceanGrad)" />

            {/* Animated Ocean Wave Crests */}
            <g opacity="0.28" stroke="#bae6fd" strokeWidth="2.4" fill="none" strokeLinecap="round">
              <path d="M -480 -100 Q -445 -112 -410 -100 T -340 -100">
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values="0,0; 14,-4; 0,0"
                  dur="7s"
                  repeatCount="indefinite"
                />
              </path>
              <path d="M -455 75 Q -415 62 -375 75 T -315 75">
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values="0,0; -12,5; 0,0"
                  dur="8.5s"
                  repeatCount="indefinite"
                />
              </path>
              <path d="M -185 325 Q -145 312 -105 325 T -25 325">
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values="0,0; 16,3; 0,0"
                  dur="6.5s"
                  repeatCount="indefinite"
                />
              </path>
              <path d="M 55 322 Q 95 310 135 322 T 215 322">
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values="0,0; -14,4; 0,0"
                  dur="7.5s"
                  repeatCount="indefinite"
                />
              </path>
            </g>

            {/* Shallow Turquoise Shoreline Halo around the Organic Island */}
            <path
              d="M -312 -410 L 660 -410 L 660 285 C 510 318 395 276 312 276 C 272 308 205 306 142 296 C 72 308 -18 308 -95 300 C -176 312 -254 306 -302 272 C -328 214 -298 158 -294 98 C -318 52 -316 -12 -298 -58 C -314 -102 -328 -134 -375 -132 C -404 -165 -384 -216 -336 -222 C -318 -276 -324 -345 -312 -410 Z"
              fill="url(#coastalShallow)"
              opacity="0.72"
            />

            {/* Golden Sandy Beach Fringe along Coastline & Vorstadt Lighthouse Peninsula */}
            <path
              d="M -296 -410 L 660 -410 L 660 264 C 500 302 385 256 300 262 C 266 296 202 296 140 286 C 68 298 -16 298 -96 290 C -174 302 -248 296 -290 264 C -312 206 -286 154 -282 96 C -302 52 -302 -10 -286 -54 C -302 -102 -314 -140 -364 -142 C -386 -168 -372 -208 -324 -212 C -304 -268 -308 -342 -296 -410 Z"
              fill="#d4b982"
              stroke="#e9d5a8"
              strokeWidth="1.5"
            />

            {/* Main Organic Green Valley & Peninsula Landmass */}
            <path
              d="M -290 -410 L 660 -410 L 660 256 C 495 294 385 246 294 252 C 260 288 198 288 138 278 C 68 290 -14 290 -96 282 C -172 294 -244 288 -284 256 C -304 198 -280 148 -276 92 C -294 50 -294 -10 -280 -54 C -294 -102 -308 -144 -356 -146 C -374 -168 -362 -200 -318 -204 C -298 -262 -302 -338 -290 -410 Z"
              fill="url(#valleyGreenGrad)"
            />

            {/* Topographic Rolling Hills & Mountain Ridge Contours on East & North */}
            <g opacity="0.65" className="pointer-events-none">
              <path
                d="M 325 -260 Q 430 -290 520 -210 Q 590 -100 540 30 Q 490 140 530 245 L 660 245 L 660 -390 L 325 -390 Z"
                fill="#27502a"
              />
              <ellipse cx={418} cy={-125} rx={92} ry={130} fill="#346b38" />
              <ellipse cx={432} cy={-132} rx={52} ry={78} fill="#448548" />
              <ellipse cx={408} cy={128} rx={98} ry={115} fill="#2f6132" />
              <ellipse cx={422} cy={135} rx={58} ry={68} fill="#3d7a40" />
            </g>

            {/* Winding Scenic Highway Bridge (West Bay) & Mountain Switchback Road (East) */}
            <path
              d="M -565 -68 Q -425 -35 -284 -46"
              fill="none"
              stroke="#2a303a"
              strokeWidth="11"
              strokeLinecap="round"
            />
            <path
              d="M -565 -68 Q -425 -35 -284 -46"
              fill="none"
              stroke="#facc15"
              strokeWidth="1.2"
              strokeDasharray="6 6"
            />
            <path
              d="M 282 46 C 350 48 392 14 445 -14 C 495 -42 530 -18 595 -45"
              fill="none"
              stroke="#2a303a"
              strokeWidth="10.5"
              strokeLinecap="round"
            />
            <path
              d="M 282 46 C 350 48 392 14 445 -14 C 495 -42 530 -18 595 -45"
              fill="none"
              stroke="#facc15"
              strokeWidth="1.2"
              strokeDasharray="6 6"
            />
            <path
              d="M 0 -274 C -8 -328 28 -365 65 -410"
              fill="none"
              stroke="#2a303a"
              strokeWidth="10.5"
            />
            <path
              d="M 0 -274 C -8 -328 28 -365 65 -410"
              fill="none"
              stroke="#facc15"
              strokeWidth="1.2"
              strokeDasharray="6 6"
            />

            {/* Curved Outer Scenic Parkways wrapping the City */}
            <path
              d="M -276 -232 C -278 -278 -195 -284 -140 -276 C -70 -286 70 -286 140 -274 C 210 -284 276 -272 282 -210 C 294 -120 294 120 280 218 C 272 272 195 278 138 272 C 65 284 -68 284 -142 272 C -215 280 -276 266 -280 210 C -292 120 -290 -120 -276 -232 Z"
              fill="none"
              stroke="#29303b"
              strokeWidth="7.5"
              opacity="0.88"
            />

            {/* Curved Harbor Boardwalk, Marina Piers & Yacht Slips */}
            <path
              d="M -260 278 Q -120 292 115 282"
              fill="none"
              stroke="#78716c"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            {[-122, -74, -26, 26].map((px, idx) => (
              <g key={`pier_${idx}`}>
                <rect
                  x={px}
                  y={282}
                  width={11}
                  height={27}
                  rx={2}
                  fill="#8c7a6b"
                  stroke="#44403c"
                  strokeWidth="0.9"
                />
                <rect
                  x={px + 13}
                  y={288}
                  width={17}
                  height={7.5}
                  rx={3.5}
                  fill={idx % 2 === 0 ? '#dc2626' : '#f8fafc'}
                  stroke="#0f172a"
                  strokeWidth="0.8"
                />
              </g>
            ))}

            {/* 2. Organic Non-Rectangular 8 District Biomes (all explorable, clear business unlock status) */}
            {DISTRICT_ORDER.map((id) => {
              const def = DISTRICTS[id];
              const tc = state.territoryControl[id];
              const prog = getDistrictProgressInfo(state, id);
              const theme = DISTRICT_MAP_THEME[id];
              const ownerColor = FACTIONS[tc.dominantFaction]?.color ?? def.color;
              const isSelected = selectedId === id;
              const statusStroke = isSelected
                ? '#ffffff'
                : prog.unlocked
                  ? theme.accent
                  : prog.status === 'boss_ready'
                    ? '#4ade80'
                    : prog.status === 'quest_active'
                      ? '#f59e0b'
                      : '#cbd5e1';

              return (
                <g
                  key={id}
                  onClick={() => {
                    if (dragRef.current.moved) return;
                    setSelectedId(id);
                    setSelectedPinId(null);
                  }}
                  className="cursor-pointer"
                >
                  <path d={theme.organicPath} fill={theme.ground} />
                  {prog.unlocked ? (
                    <path d={theme.organicPath} fill={ownerColor} fillOpacity={0.14} />
                  ) : (
                    <path
                      d={theme.organicPath}
                      fill={
                        prog.status === 'boss_ready'
                          ? '#22c55e'
                          : prog.status === 'quest_active'
                            ? '#f59e0b'
                            : '#94a3b8'
                      }
                      fillOpacity={prog.status === 'explorable' ? 0.04 : 0.09}
                    />
                  )}
                  <path
                    d={theme.organicPath}
                    fill="none"
                    stroke={statusStroke}
                    strokeDasharray={prog.unlocked ? undefined : '5 4'}
                    strokeOpacity={isSelected ? 0.95 : prog.unlocked ? 0.42 : 0.72}
                    strokeWidth={isSelected ? 2.6 : 1.3}
                  />
                </g>
              );
            })}

            {/* 3. Winding Hyland River flowing naturally from NE hills through the city to South Marina Bay */}
            <g className="pointer-events-none">
              <path
                d="M 590 -265 C 460 -245 340 -295 215 -272 C 138 -258 142 -150 140 -42 C 138 14 74 2 0 0 C -74 -2 -140 -14 -140 46 C -140 140 -148 210 -138 296"
                fill="none"
                stroke="#d4b982"
                strokeWidth="22"
                strokeLinecap="round"
                opacity="0.45"
              />
              <path
                d="M 590 -265 C 460 -245 340 -295 215 -272 C 138 -258 142 -150 140 -42 C 138 14 74 2 0 0 C -74 -2 -140 -14 -140 46 C -140 140 -148 210 -138 296"
                fill="none"
                stroke="url(#riverGrad)"
                strokeWidth="14.5"
                strokeLinecap="round"
              />
              <path
                d="M 590 -265 C 460 -245 340 -295 215 -272 C 138 -258 142 -150 140 -42 C 138 14 74 2 0 0 C -74 -2 -140 -14 -140 46 C -140 140 -148 210 -138 296"
                fill="none"
                stroke="#bae6fd"
                strokeWidth="2.2"
                strokeDasharray="10 14"
                strokeOpacity="0.55"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="48"
                  to="0"
                  dur="3.6s"
                  repeatCount="indefinite"
                />
              </path>
            </g>

            {/* 4. Vorstadt Central Park & Pond (-190, -104) + Luxury Villa Pools */}
            <g className="pointer-events-none">
              <path
                d="M -212 -120 Q -214 -128 -204 -128 L -176 -127 Q -166 -127 -166 -118 L -167 -90 Q -167 -80 -177 -80 L -203 -81 Q -214 -81 -213 -91 Z"
                fill="#48914f"
                stroke="#86efac"
                strokeWidth="1"
              />
              <path
                d="M -211 -104 Q -190 -100 -168 -104 M -190 -126 Q -186 -104 -190 -82"
                stroke="#e7e5e4"
                strokeWidth="2.4"
                strokeOpacity="0.65"
                fill="none"
              />
              <ellipse cx={-190} cy={-104} rx={11} ry={9} fill="#0ea5e9" stroke="#bae6fd" strokeWidth="1.2" />

              {pools.map(([px, pz, pw, ph], idx) => (
                <rect
                  key={`pool_${idx}`}
                  x={px}
                  y={pz}
                  width={pw}
                  height={ph}
                  rx={3}
                  fill="#0ea5e9"
                  stroke="#bae6fd"
                  strokeWidth="0.9"
                />
              ))}
            </g>

            {/* 5. Road Network, Bridges, & European Roundabouts */}
            <g className="pointer-events-none">
              {ROADS.map((r, idx) => (
                <rect
                  key={`road_base_${idx}`}
                  x={r.x - r.w / 2}
                  y={r.z - r.d / 2}
                  width={r.w}
                  height={r.d}
                  rx={3}
                  fill="#232832"
                  stroke="#475569"
                  strokeWidth="0.6"
                />
              ))}

              {/* River Crossing Bridges */}
              {riverBridges.map((br, idx) => (
                <rect
                  key={`bridge_${idx}`}
                  x={br.x - br.w / 2}
                  y={br.y - br.h / 2}
                  width={br.w}
                  height={br.h}
                  rx={2}
                  fill="#334155"
                  stroke="#cbd5e1"
                  strokeWidth="1"
                />
              ))}

              {ROADS.map((r, idx) =>
                r.axis === 'z' ? (
                  <line
                    key={`road_line_${idx}`}
                    x1={r.x}
                    y1={r.z - r.d / 2 + 4}
                    x2={r.x}
                    y2={r.z + r.d / 2 - 4}
                    stroke="#f1f5f9"
                    strokeOpacity={0.35}
                    strokeWidth={0.9}
                    strokeDasharray="5 5"
                  />
                ) : (
                  <line
                    key={`road_line_${idx}`}
                    x1={r.x - r.w / 2 + 4}
                    y1={r.z}
                    x2={r.x + r.w / 2 - 4}
                    y2={r.z}
                    stroke="#f1f5f9"
                    strokeOpacity={0.35}
                    strokeWidth={0.9}
                    strokeDasharray="5 5"
                  />
                )
              )}

              {ROUNDABOUT_SPOTS.map((rb) => (
                <g key={rb.id}>
                  <circle cx={rb.x} cy={rb.z} r={9.6} fill="#232832" stroke="#94a3b8" strokeWidth="1" />
                  <circle
                    cx={rb.x}
                    cy={rb.z}
                    r={5.0}
                    fill={rb.kind === 'fountain' ? '#0ea5e9' : rb.kind === 'garden' ? '#22c55e' : '#facc15'}
                    stroke="#ffffff"
                    strokeWidth="0.9"
                  />
                </g>
              ))}

              {DISTRICT_GATES.map((g) => {
                const open =
                  getDistrictProgressInfo(state, g.districtA).unlocked &&
                  getDistrictProgressInfo(state, g.districtB).unlocked;
                return (
                  <rect
                    key={g.id}
                    x={g.rotY === 0 ? g.x - 4.5 : g.x - 1.5}
                    y={g.rotY === 0 ? g.z - 1.5 : g.z - 4.5}
                    width={g.rotY === 0 ? 9 : 3}
                    height={g.rotY === 0 ? 3 : 9}
                    rx={1.5}
                    fill={open ? '#22c55e' : '#f59e0b'}
                    opacity={0.88}
                  />
                );
              })}
            </g>

            {/* 6. Shipping Containers */}
            <g className="pointer-events-none">
              {SHIPPING_CONTAINERS.map((c, idx) => {
                const w = c.rotY === 0 ? 6.4 : 3;
                const d = c.rotY === 0 ? 3 : 6.4;
                return (
                  <rect
                    key={`cont_${idx}`}
                    x={c.x - w / 2}
                    y={c.z - d / 2}
                    width={w}
                    height={d}
                    rx={0.5}
                    fill={c.color}
                    stroke="#09090b"
                    strokeWidth="0.5"
                  />
                );
              })}
            </g>

            {/* 7. Varied Architectural Rooftops (Gable, Domed, Silo, Stepped Villas) */}
            <g className="pointer-events-none">
              {ALL_BUILDINGS.map((b, idx) => {
                const owned = b.propertyId ? Boolean(state.properties[b.propertyId]?.owned) : false;
                const fill =
                  b.style === 'glass'
                    ? '#475569'
                    : b.style === 'cartel'
                      ? '#7f1d1d'
                      : b.style === 'industrial'
                        ? '#64748b'
                        : b.style === 'warehouse'
                          ? '#57534e'
                          : '#9a5b3c';
                const stroke = b.isBenzieHq
                  ? '#facc15'
                  : b.isOwnedProperty
                    ? owned
                      ? '#34d399'
                      : '#fbbf24'
                    : '#18181b';

                const isGable = b.style === 'brick' && idx % 2 === 0;
                const isRound = b.isBenzieHq || b.propertyId === 'club_subbass';

                return (
                  <g key={b.id}>
                    <rect
                      x={b.x - b.w / 2 + 1.8}
                      y={b.z - b.d / 2 + 1.8}
                      width={b.w}
                      height={b.d}
                      rx={isRound ? 5 : 1.8}
                      fill="rgba(0,0,0,0.38)"
                    />
                    <rect
                      x={b.x - b.w / 2}
                      y={b.z - b.d / 2}
                      width={b.w}
                      height={b.d}
                      rx={isRound ? 5 : 1.8}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={b.isOwnedProperty || b.isBenzieHq ? 1.5 : 0.8}
                    />
                    {isGable ? (
                      <>
                        <rect
                          x={b.x - b.w / 2 + 0.8}
                          y={b.z - b.d / 2 + 0.8}
                          width={b.w / 2 - 0.8}
                          height={b.d - 1.6}
                          fill="rgba(255,255,255,0.12)"
                        />
                        <line
                          x1={b.x}
                          y1={b.z - b.d / 2 + 1}
                          x2={b.x}
                          y2={b.z + b.d / 2 - 1}
                          stroke="rgba(255,255,255,0.28)"
                          strokeWidth="0.9"
                        />
                      </>
                    ) : isRound ? (
                      <circle
                        cx={b.x}
                        cy={b.z}
                        r={Math.min(b.w, b.d) * 0.3}
                        fill="rgba(255,255,255,0.14)"
                        stroke="rgba(255,255,255,0.28)"
                        strokeWidth="0.8"
                      />
                    ) : (
                      <rect
                        x={b.x - b.w * 0.28}
                        y={b.z - b.d * 0.28}
                        width={b.w * 0.56}
                        height={b.d * 0.56}
                        rx={1}
                        fill="rgba(255,255,255,0.10)"
                      />
                    )}
                    {b.style === 'industrial' && (
                      <circle
                        cx={b.x + b.w * 0.24}
                        cy={b.z - b.d * 0.2}
                        r={2.5}
                        fill="#94a3b8"
                        stroke="#1e293b"
                        strokeWidth="0.6"
                      />
                    )}
                  </g>
                );
              })}
            </g>

            {/* 8. Organic Foliage, Street Trees & Hills */}
            <g className="pointer-events-none">
              {ORGANIC_TREES.map(([tx, ty, tr, col], idx) => (
                <g key={`otree_${idx}`}>
                  <circle cx={tx + 1.5} cy={ty + 1.5} r={tr} fill="rgba(0,0,0,0.25)" />
                  <circle cx={tx} cy={ty} r={tr} fill={col} stroke="#86efac" strokeOpacity="0.35" strokeWidth="0.7" />
                </g>
              ))}
            </g>

            {/* 9. Animated Boats, Cruise Ships, Ambient Traffic & Seagulls */}
            <g className="pointer-events-none">
              {/* Sailing Boat West Bay */}
              <g>
                <path d="M -8 -2 L 8 -2 L 4 3 L -5 3 Z" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.8" />
                <polygon points="0,-1 -1,-8 5,-2" fill="#f59e0b" />
                <animateMotion
                  path="M -390 -10 Q -360 120 -330 270 Q -365 130 -390 -10"
                  dur="26s"
                  repeatCount="indefinite"
                />
              </g>
              {/* Harbor Tugboat South Bay */}
              <g>
                <rect x={-9} y={-4} width={18} height={8} rx={3} fill="#ef4444" stroke="#0f172a" strokeWidth="0.8" />
                <rect x={-3} y={-2.5} width={6} height={5} rx={1} fill="#f8fafc" />
                <animateMotion
                  path="M -230 306 Q -40 318 160 302 Q -40 294 -230 306"
                  dur="32s"
                  repeatCount="indefinite"
                />
              </g>
              {/* Ambient Cars on Curved Outer Highways */}
              <circle r={2.3} fill="#facc15" stroke="#09090b" strokeWidth="0.6">
                <animateMotion
                  path="M -555 -68 Q -425 -35 -284 -46 L 282 -46"
                  dur="18s"
                  repeatCount="indefinite"
                />
              </circle>
              <circle r={2.3} fill="#38bdf8" stroke="#09090b" strokeWidth="0.6">
                <animateMotion
                  path="M 580 -40 C 520 -18 485 -40 445 -14 C 392 14 350 48 282 46 L -282 46"
                  dur="21s"
                  repeatCount="indefinite"
                />
              </circle>
            </g>

            {/* 10. Live Citizens, Vehicles, Police & Multiplayer Friends from 3D World */}
            <g className="pointer-events-none">
              {liveNpcs.map((n, idx) => (
                <circle
                  key={`npc_${idx}`}
                  cx={n.x}
                  cy={n.z}
                  r={1.7}
                  fill="#fde68a"
                  stroke="#09090b"
                  strokeWidth="0.4"
                  opacity="0.85"
                />
              ))}
              {liveVehicles.map((v, idx) => (
                <rect
                  key={`veh_${idx}`}
                  x={v.x - 2.6}
                  y={v.z - 1.5}
                  width={5.2}
                  height={3}
                  rx={1}
                  fill="#38bdf8"
                  stroke="#09090b"
                  strokeWidth="0.6"
                />
              ))}
              {livePolice.map((p, idx) => (
                <g key={`cop_${idx}`}>
                  {typeof p.yaw === 'number' && (
                    <path
                      d={`M ${p.x} ${p.z} L ${p.x + Math.sin(p.yaw - 0.5) * 16} ${p.z + Math.cos(p.yaw - 0.5) * 16} A 16 16 0 0 1 ${p.x + Math.sin(p.yaw + 0.5) * 16} ${p.z + Math.cos(p.yaw + 0.5) * 16} Z`}
                      fill={p.chasing ? 'rgba(239,68,68,0.28)' : 'rgba(56,189,248,0.18)'}
                    />
                  )}
                  <circle
                    cx={p.x}
                    cy={p.z}
                    r={p.chasing ? 3.8 : 2.9}
                    fill={p.chasing ? '#ef4444' : '#38bdf8'}
                    stroke="#09090b"
                    strokeWidth="0.9"
                  />
                </g>
              ))}
              {liveOtherPlayers.map((op, idx) => (
                <circle
                  key={`op_${idx}`}
                  cx={op.x}
                  cy={op.z}
                  r={4.2}
                  fill="#a3e635"
                  stroke="#09090b"
                  strokeWidth="1"
                />
              ))}
            </g>

            {/* 11. Active Mission & Orders */}
            <g className="pointer-events-none">
              {state.orders.map((ord) => (
                <g key={ord.id} transform={`translate(${ord.pickupX}, ${ord.pickupZ})`}>
                  <circle r={7} fill="rgba(217,70,239,0.24)" stroke="#facc15" strokeWidth="1.5" />
                  <circle r={3} fill="#d946ef" />
                </g>
              ))}
              {activeMission?.district && (
                <g
                  transform={`translate(${DISTRICTS[activeMission.district].spawnPos.x}, ${DISTRICTS[activeMission.district].spawnPos.z})`}
                >
                  <circle r={8.5} fill="rgba(245,158,11,0.28)" stroke="#fde047" strokeWidth="1.6" />
                  <text y={3} textAnchor="middle" fill="#fde047" fontSize="9.5" fontWeight="900">
                    !
                  </text>
                </g>
              )}
            </g>

            {/* 12. Floating District Banner Labels with Visible Status */}
            <g className="pointer-events-none">
              {DISTRICT_ORDER.map((id) => {
                const def = DISTRICTS[id];
                const prog = getDistrictProgressInfo(state, id);
                const theme = DISTRICT_MAP_THEME[id];
                const isSelected = selectedId === id;
                const [lx, ly] = theme.labelPos;
                const bannerBg = prog.unlocked
                  ? theme.labelBg
                  : prog.status === 'boss_ready'
                    ? '#14532d'
                    : prog.status === 'quest_active'
                      ? '#78350f'
                      : '#1e293b';
                const bannerStroke = isSelected
                  ? '#ffffff'
                  : prog.unlocked
                    ? '#34d399'
                    : prog.status === 'boss_ready'
                      ? '#4ade80'
                      : prog.status === 'quest_active'
                        ? '#fbbf24'
                        : '#94a3b8';
                return (
                  <g key={`dlbl_${id}`} transform={`translate(${lx}, ${ly})`}>
                    <rect
                      x={-59}
                      y={-12}
                      width={118}
                      height={22}
                      rx={6}
                      fill={bannerBg}
                      fillOpacity={0.94}
                      stroke={bannerStroke}
                      strokeWidth={isSelected ? 1.5 : 0.9}
                    />
                    <text
                      x={0}
                      y={-1.8}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="7.4"
                      fontWeight="800"
                      letterSpacing="0.7"
                    >
                      {def.name.toUpperCase()}
                    </text>
                    <text
                      x={0}
                      y={6.6}
                      textAnchor="middle"
                      fill={prog.unlocked ? '#a7f3d0' : prog.status === 'quest_active' ? '#fde68a' : '#cbd5e1'}
                      fontSize="5.2"
                      fontWeight="700"
                      letterSpacing="0.5"
                    >
                      {prog.shortBadge}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* 13. Schedule-1 Color-Coded Map Pins */}
            {visiblePins.map((pin) => {
              const isSelectedPin = selectedPinId === pin.id;
              const isAtm = pin.category === 'atms';
              const pinRadius = isAtm ? 4.2 : pin.isBoss ? 8.2 : 6.6;
              const shouldShowLabel =
                showLabels &&
                ((pin.priority === 1 && zoom >= 1) ||
                  (pin.priority === 2 && (filterMode !== 'all' || zoom >= 1.45)) ||
                  (isAtm && zoom >= 2.0) ||
                  isSelectedPin);

              return (
                <g
                  key={pin.id}
                  transform={`translate(${pin.x}, ${pin.z})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragRef.current.moved) return;
                    setSelectedPinId(pin.id);
                    setSelectedId(pin.district);
                  }}
                  className="cursor-pointer"
                >
                  {isSelectedPin && (
                    <circle r={pinRadius + 4} fill="none" stroke="#ffffff" strokeWidth="1.8" />
                  )}

                  <circle
                    r={pinRadius}
                    fill={pin.color}
                    stroke={isSelectedPin ? '#ffffff' : pin.stroke}
                    strokeWidth={isSelectedPin ? 1.8 : 1.2}
                  />

                  {pin.category === 'houses' && pin.houseId ? (
                    <>
                      <path
                        d="M -3.5 0.4 L 0 -3.4 L 3.5 0.4 L 2.4 0.4 L 2.4 3.4 L -2.4 3.4 L -2.4 0.4 Z"
                        fill="#ffffff"
                      />
                      {!pin.houseUnlocked && !pin.owned && (
                        <circle cx={4.8} cy={-4.8} r={2.3} fill="#ef4444" stroke="#09090b" strokeWidth="0.6" />
                      )}
                      {pin.owned && (
                        <circle cx={4.8} cy={-4.8} r={2.3} fill="#22c55e" stroke="#ffffff" strokeWidth="0.6" />
                      )}
                    </>
                  ) : pin.category === 'houses' ? (
                    <path
                      d="M -3.2 0.2 L 0 -3 L 3.2 0.2 L 2.2 0.2 L 2.2 3 L -2.2 3 L -2.2 0.2 Z"
                      fill="#ffffff"
                    />
                  ) : null}
                  {pin.category === 'shops' && (
                    <text
                      y={2.6}
                      textAnchor="middle"
                      fill="#09090b"
                      fontSize="7.5"
                      fontWeight="900"
                    >
                      $
                    </text>
                  )}
                  {pin.category === 'suppliers' && (
                    <text
                      y={2.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="7"
                      fontWeight="900"
                    >
                      L
                    </text>
                  )}
                  {pin.category === 'cartel' && (
                    <text
                      y={2.8}
                      textAnchor="middle"
                      fill="#fde047"
                      fontSize={pin.isBoss ? '9' : '7.2'}
                      fontWeight="900"
                    >
                      {pin.isBoss ? '★' : 'K'}
                    </text>
                  )}
                  {pin.category === 'landmarks' && <circle r={2.3} fill="#ffffff" />}
                  {pin.category === 'atms' && (
                    <text
                      y={2}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="5.4"
                      fontWeight="900"
                    >
                      €
                    </text>
                  )}

                  {shouldShowLabel && (
                    <g transform={`translate(0, ${-pinRadius - 4})`} className="pointer-events-none">
                      <rect
                        x={-(pin.shortLabel.length * 2.55 + 5)}
                        y={-9}
                        width={pin.shortLabel.length * 5.1 + 10}
                        height={10.5}
                        rx={3.5}
                        fill="rgba(9, 9, 11, 0.90)"
                        stroke={pin.color}
                        strokeWidth="0.7"
                      />
                      <text
                        y={-1.6}
                        textAnchor="middle"
                        fill="#f4f4f5"
                        fontSize="6.6"
                        fontWeight="700"
                      >
                        {pin.shortLabel}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* 14. Live Player Arrow */}
            <g
              transform={`translate(${playerX}, ${playerZ}) rotate(${playerDeg})`}
              className="pointer-events-none"
            >
              <circle r={9} fill="rgba(255,255,255,0.2)" stroke="#ffffff" strokeWidth="1" />
              <path
                d="M 0 -7.5 L 5.5 5.5 L 0 2.5 L -5.5 5.5 Z"
                fill="#ffffff"
                stroke="#09090b"
                strokeWidth="1.2"
              />
            </g>
          </svg>
        </div>

        {/* 8-District Quick Switcher Strip */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {DISTRICT_ORDER.map((id) => {
            const def = DISTRICTS[id];
            const tc = state.territoryControl[id];
            const prog = getDistrictProgressInfo(state, id);
            const ownerColor = FACTIONS[tc.dominantFaction]?.color ?? def.color;
            const dotColor = prog.unlocked
              ? ownerColor
              : prog.status === 'boss_ready'
                ? '#4ade80'
                : prog.status === 'quest_active'
                  ? '#f59e0b'
                  : '#94a3b8';
            const isSel = selectedId === id;
            return (
              <button
                key={`qdist_${id}`}
                onClick={() => focusDistrict(id)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  isSel
                    ? 'border-white bg-zinc-800 text-white'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800/70'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate font-semibold">
                  <span
                    style={{ backgroundColor: dotColor }}
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                  />
                  <span className="truncate">{def.name}</span>
                </span>
                {prog.unlocked ? (
                  <span className="shrink-0 text-[10px] font-bold text-emerald-400">
                    {FACTIONS[tc.dominantFaction].shortName}
                  </span>
                ) : prog.status === 'boss_ready' ? (
                  <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-emerald-300">
                    <Swords className="h-3 w-3" />
                    Boss
                  </span>
                ) : prog.status === 'quest_active' ? (
                  <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-amber-300">
                    <Flag className="h-3 w-3" />
                    Quest
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-sky-300">
                    <Compass className="h-3 w-3" />
                    Frei
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Map Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-[11px] text-zinc-300">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-white bg-emerald-500" />
            Haus im Besitz
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-amber-200 bg-amber-500" />
            Haus verfügbar
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-slate-300 bg-slate-500" />
            Haus (Quest nötig)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-zinc-950 bg-cyan-500" />
            Lager / Versteck
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-zinc-950 bg-amber-500" />
            Geschäft / Geldwäsche
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-white bg-purple-500" />
            Lieferant (L)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-amber-300 bg-red-600" />
            Benzie-Kartell / HQ (★)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full bg-amber-200" />
            Bürger & Verkehr
          </span>
          <span className="flex items-center gap-1.5">
            <Navigation className="h-3 w-3 fill-white text-white" />
            Dein Standort
          </span>
        </div>
      </div>

      {/* RIGHT: Selected Pin Callout + District Inspector */}
      <div className="space-y-3 xl:col-span-4">
        {selectedPin && (
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  style={{ backgroundColor: selectedPin.color }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-950 text-white"
                >
                  {selectedPin.category === 'houses' ? (
                    <Home className="h-3.5 w-3.5" />
                  ) : selectedPin.category === 'shops' ? (
                    <ShoppingBag className="h-3.5 w-3.5 text-zinc-950" />
                  ) : selectedPin.category === 'cartel' ? (
                    selectedPin.isBoss ? (
                      <Crown className="h-3.5 w-3.5 text-amber-200" />
                    ) : (
                      <Skull className="h-3.5 w-3.5" />
                    )
                  ) : selectedPin.category === 'landmarks' ? (
                    <Trees className="h-3.5 w-3.5" />
                  ) : selectedPin.category === 'atms' ? (
                    <DollarSign className="h-3.5 w-3.5" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5" />
                  )}
                </span>
                <div>
                  <h4 className="font-display text-sm font-bold text-white">{selectedPin.name}</h4>
                  <p className="text-[11px] text-zinc-400">
                    {DISTRICTS[selectedPin.district].name}
                    {selectedPin.isStarterHouse ? (
                      <>
                        {' · '}
                        <span className="font-semibold text-emerald-400">Dein Zuhause</span>
                      </>
                    ) : (
                      typeof selectedPin.price === 'number' && (
                        <>
                          {' · '}
                          <span className="font-mono-num text-amber-300">
                            {selectedPin.owned
                              ? 'Dein Haus'
                              : `$${selectedPin.price.toLocaleString('de-DE')}`}
                          </span>
                        </>
                      )
                    )}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPinId(null)}
                className="rounded px-1.5 py-0.5 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                Schließen
              </button>
            </div>
            <p className="text-xs text-zinc-300">{selectedPin.subtitle}</p>
            {selectedPin.houseId && (
              <div className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px]">
                Status:{' '}
                <strong
                  className={
                    selectedPin.owned
                      ? 'text-emerald-400'
                      : selectedPin.houseUnlocked
                        ? 'text-amber-300'
                        : 'text-zinc-400'
                  }
                >
                  {selectedPin.isStarterHouse
                    ? 'Dein Haus · Kostenloses Start-Zuhause'
                    : selectedPin.owned
                      ? 'Dein Haus (Betretbar & Einrichtbar)'
                      : selectedPin.houseUnlocked
                        ? 'Verfügbar zum Kauf'
                        : 'Gebiet noch gesperrt (Erst Gebietsquest abschließen)'}
                </strong>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              {selectedPin.houseId && onOpenHouseModal && (
                <button
                  onClick={() => {
                    onCloseTablet();
                    onOpenHouseModal(selectedPin.houseId!);
                  }}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    selectedPin.isStarterHouse || selectedPin.owned
                      ? 'bg-zinc-800 text-emerald-300 border border-emerald-500/40 hover:bg-zinc-700'
                      : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                  }`}
                >
                  <Home className="h-3.5 w-3.5" />
                  {selectedPin.isStarterHouse || selectedPin.owned
                    ? 'Hausverwaltung & Freunde öffnen'
                    : 'Haus-Menü & 3D-Vorschau öffnen'}
                </button>
              )}
              <button
                onClick={() => {
                  onFastTravel(selectedPin.x, selectedPin.z);
                  onCloseTablet();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-emerald-500"
              >
                <MapPin className="h-3.5 w-3.5" />
                {selectedPin.isStarterHouse ? 'Zum Start-Haus navigieren' : 'Direkt zum Standort reisen'}
              </button>
            </div>
            {!getDistrictProgressInfo(state, selectedPin.district).unlocked && (
              <p className="text-[11px] text-amber-300/90">
                Erkundung frei · Handel &amp; Hauskauf nach Gebietsquest &amp; Benzie-Sieg
              </p>
            )}
          </div>
        )}

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-display text-lg font-bold text-white">{selectedDef.name}</h4>
                {currentDistrict === selectedId && (
                  <span className="rounded bg-emerald-600/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Aktuell hier
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">{selectedDef.subtitle}</p>
            </div>
            {selectedProgress.unlocked ? (
              <span className="flex shrink-0 items-center gap-1 rounded bg-emerald-600/20 px-2 py-1 text-[11px] font-semibold text-emerald-400">
                <Unlock className="h-3.5 w-3.5" />
                Freigeschaltet
              </span>
            ) : selectedProgress.status === 'boss_ready' ? (
              <span className="flex shrink-0 items-center gap-1 rounded bg-emerald-950/80 px-2 py-1 text-[11px] font-semibold text-emerald-300">
                <Swords className="h-3.5 w-3.5" />
                Boss bereit
              </span>
            ) : selectedProgress.status === 'quest_active' ? (
              <span className="flex shrink-0 items-center gap-1 rounded bg-amber-950/80 px-2 py-1 text-[11px] font-semibold text-amber-300">
                <Flag className="h-3.5 w-3.5" />
                Quest aktiv
              </span>
            ) : (
              <span className="flex shrink-0 items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[11px] font-semibold text-sky-300">
                <Compass className="h-3.5 w-3.5" />
                Erkundbar
              </span>
            )}
          </div>

          {/* Benzies-Fraktion & Boss */}
          <div className="rounded-lg border border-red-900/50 bg-red-950/25 p-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-red-300">
                <Skull className="h-3.5 w-3.5" />
                {selectedProgress.questDef.benzieFactionName}
              </span>
              <span className="text-[11px] font-medium text-amber-300">
                {selectedProgress.benzieDefeated ? 'Besiegt' : 'Aktiv'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-300">
              Anführer / Boss:{' '}
              <strong className="text-white">{selectedProgress.questDef.bossName}</strong>
            </div>
          </div>

          {/* Gebietsquest & Fortschritt */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">
                Quest: {selectedProgress.questDef.questTitle}
              </span>
              <span
                className={`font-semibold ${
                  selectedProgress.unlocked ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {selectedProgress.statusLabel}
              </span>
            </div>
            <p className="text-[11px] leading-snug text-zinc-400">
              {selectedProgress.questDef.questDescription}
            </p>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>{selectedProgress.questDef.taskLabel}</span>
                <span className="font-mono-num text-zinc-200">
                  {selectedProgress.taskCurrent}/{selectedProgress.taskTarget} ({selectedProgress.progressPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded bg-zinc-800">
                <div
                  className={`h-full ${
                    selectedProgress.unlocked ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${selectedProgress.progressPct}%` }}
                />
              </div>
            </div>
            <div className="space-y-1 pt-1 text-[11px]">
              <div className="flex items-center gap-1.5 text-zinc-300">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    selectedProgress.visited ? 'text-emerald-400' : 'text-zinc-600'
                  }`}
                />
                <span>Gebiet betreten &amp; erkunden</span>
              </div>
              <div className="flex items-center gap-1.5 text-zinc-300">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    selectedProgress.taskCurrent >= selectedProgress.taskTarget
                      ? 'text-emerald-400'
                      : 'text-zinc-600'
                  }`}
                />
                <span>
                  {selectedProgress.questDef.taskLabel} ({selectedProgress.taskCurrent}/
                  {selectedProgress.taskTarget})
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-zinc-300">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    state.level >= selectedProgress.questDef.bossMinLevel
                      ? 'text-emerald-400'
                      : 'text-zinc-600'
                  }`}
                />
                <span>Mindestlevel {selectedProgress.questDef.bossMinLevel}</span>
              </div>
              <div className="flex items-center gap-1.5 text-zinc-300">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    selectedProgress.benzieDefeated ? 'text-emerald-400' : 'text-zinc-600'
                  }`}
                />
                <span>Boss {selectedProgress.questDef.bossName} besiegen</span>
              </div>
            </div>
          </div>

          {/* Freigeschaltete Funktionen & Noch fehlende Voraussetzungen */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs space-y-2">
            <div className="font-semibold text-zinc-200">Freigeschaltete Funktionen</div>
            <div className="space-y-1 text-[11px]">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <Unlock className="h-3 w-3 shrink-0" />
                <span>Gebiet frei betreten, erkunden &amp; öffentliche Orte besuchen</span>
              </div>
              {selectedProgress.questDef.unlockedFeatures.map((feat) => (
                <div
                  key={feat}
                  className={`flex items-center gap-1.5 ${
                    selectedProgress.unlocked ? 'text-emerald-300' : 'text-zinc-500'
                  }`}
                >
                  {selectedProgress.unlocked ? (
                    <Unlock className="h-3 w-3 shrink-0" />
                  ) : (
                    <Lock className="h-3 w-3 shrink-0 text-amber-400/80" />
                  )}
                  <span>{feat}</span>
                </div>
              ))}
            </div>
            {!selectedProgress.unlocked && selectedProgress.missingRequirements.length > 0 && (
              <div className="border-t border-zinc-800 pt-2">
                <div className="font-semibold text-amber-300">Noch fehlende Voraussetzungen</div>
                <ul className="mt-1 space-y-0.5 text-[11px] text-zinc-300">
                  {selectedProgress.missingRequirements.map((req) => (
                    <li key={req}>• {req}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5">
              <div className="text-zinc-500">Straßenpreise</div>
              <div className="font-mono-num mt-0.5 font-bold text-emerald-400">
                {Math.round(selectedDef.priceMultiplier * 100)}%
              </div>
            </div>
            <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5">
              <div className="text-zinc-500">Polizeidichte</div>
              <div className="font-mono-num mt-0.5 font-bold text-sky-400">
                {Math.round(selectedDef.policeDensity * 100)}%
              </div>
            </div>
          </div>

          <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Gebiets-Belohnung &amp; Ereignis
            </div>
            <div className="mt-1 text-zinc-200">{selectedDef.rewardText}</div>
            <div className="mt-1 text-zinc-400">
              Aktiv: <span className="text-zinc-200">{selectedTc.activeEvent}</span>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="font-semibold text-zinc-200">Orte in {selectedDef.name}</div>
            <div className="max-h-24 space-y-1 overflow-y-auto pr-1">
              {allPins
                .filter((p) => p.district === selectedId && p.category !== 'atms')
                .map((p) => (
                  <button
                    key={`list_${p.id}`}
                    onClick={() => {
                      setSelectedPinId(p.id);
                      setZoom(2.1);
                      setPan({ x: p.x, y: p.z });
                    }}
                    className={`flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left transition-colors ${
                      selectedPinId === p.id
                        ? 'border-white bg-zinc-800 text-white'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        style={{ backgroundColor: p.color }}
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                      />
                      <span className="truncate font-medium">{p.name}</span>
                    </span>
                    <span className="font-mono-num shrink-0 text-[10px] text-zinc-400">
                      {p.category === 'houses'
                        ? p.isStarterHouse
                          ? 'Dein Zuhause ✓'
                          : p.owned
                            ? 'Dein Haus ✓'
                            : `$${(p.price ?? 0).toLocaleString('de-DE')}`
                        : p.category === 'shops'
                          ? p.owned
                            ? 'Shop ✓'
                            : p.price
                              ? `$${p.price.toLocaleString('de-DE')}`
                              : 'Laden'
                          : p.category === 'suppliers'
                            ? 'Lieferant'
                            : p.category === 'cartel'
                              ? 'Kartell'
                              : 'Ort'}
                    </span>
                  </button>
                ))}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">Fraktions-Einfluss</span>
              <span
                style={{ color: FACTIONS[selectedTc.dominantFaction].color }}
                className="font-bold"
              >
                {FACTIONS[selectedTc.dominantFaction].name}
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-zinc-800">
              {FACTION_KEYS.map((fk) => {
                const val = selectedTc.influences[fk] ?? 0;
                if (val <= 0) return null;
                return (
                  <div
                    key={fk}
                    style={{ width: `${val}%`, backgroundColor: FACTIONS[fk].color }}
                    title={`${FACTIONS[fk].name}: ${val}%`}
                  />
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {FACTION_KEYS.map((fk) => (
                <div
                  key={fk}
                  className="flex items-center justify-between rounded bg-zinc-950 px-2 py-1 text-[11px]"
                >
                  <span className="flex items-center gap-1.5 text-zinc-300">
                    <span
                      style={{ backgroundColor: FACTIONS[fk].color }}
                      className="h-2 w-2 rounded-full"
                    />
                    {FACTIONS[fk].shortName}
                  </span>
                  <span className="font-mono-num font-bold text-white">
                    {selectedTc.influences[fk]}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-zinc-800 pt-3">
            {selectedProgress.unlocked ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  disabled={state.cash < 450}
                  onClick={() => onTerritoryCampaign(selectedId, 'player')}
                  className="flex items-center justify-center gap-1.5 rounded bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-emerald-500 disabled:opacity-40"
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  Übernehmen ($450)
                </button>
                <button
                  disabled={state.cash < 300}
                  onClick={() => onTerritoryCampaign(selectedId, 'benzie')}
                  className="flex items-center justify-center gap-1.5 rounded bg-red-700 px-2.5 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-red-600 disabled:opacity-40"
                >
                  <Skull className="h-3.5 w-3.5 shrink-0" />
                  Benzie ($300)
                </button>
              </div>
            ) : !selectedProgress.questStarted ? (
              <button
                onClick={() => onStartDistrictQuest(selectedId)}
                className="flex w-full items-center justify-center gap-1.5 rounded bg-amber-600 px-3 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-amber-500"
              >
                <Flag className="h-3.5 w-3.5 shrink-0" />
                Gebietsquest starten
              </button>
            ) : (
              <button
                disabled={!selectedProgress.canChallengeBoss || state.cash < selectedProgress.questDef.bossCombatCost}
                onClick={() => onDefeatDistrictBenzie(selectedId)}
                className="flex w-full items-center justify-center gap-1.5 rounded bg-red-600 px-3 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-red-500 disabled:opacity-40"
              >
                <Swords className="h-3.5 w-3.5 shrink-0" />
                {selectedProgress.questDef.bossName} besiegen ($
                {selectedProgress.questDef.bossCombatCost})
              </button>
            )}

            <button
              onClick={() => {
                onFastTravel(selectedDef.spawnPos.x, selectedDef.spawnPos.z);
                onCloseTablet();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 whitespace-nowrap hover:bg-zinc-700"
            >
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              Gebiet betreten / Schnellreise
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
