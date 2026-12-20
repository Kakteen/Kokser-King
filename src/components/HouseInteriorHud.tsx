import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Check,
  DoorOpen,
  FlaskConical,
  Home,
  Layers,
  Move,
  Plus,
  RotateCw,
  ShieldCheck,
  Sofa,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import { ITEMS, computeMixingResult } from '../game/gameData';
import {
  FURNITURE_CATALOG,
  FURNITURE_LIST,
  FurnitureCategory,
  HOUSE_BY_ID,
  SEED_GROW_CONFIG,
  computePlantGrowthStatus,
  isSoilItem,
} from '../game/housesData';
import type { PlacementToolState } from '../game/GameWorldCanvas';
import type { WorldMemberSummary } from '../game/multiplayerTypes';
import type {
  GameState,
  HouseSessionState,
  NearbyPotOverlay,
  PlacedFurnitureItem,
} from '../game/types';

interface HouseInteriorHudProps {
  session: HouseSessionState;
  gameState: GameState;
  furniture: PlacedFurnitureItem[];
  currentFloor: number;
  currentRoom: string;
  placementTool: PlacementToolState;
  isOwner: boolean;
  isMultiplayer: boolean;
  currentUserId?: string;
  worldMembers: WorldMemberSummary[];
  activePotInstanceId: string | null;
  activeMixerInstanceId: string | null;
  nearbyPotOverlay?: NearbyPotOverlay | null;
  onExitHouse: () => void;
  onSelectFloor: (floor: number) => void;
  onChangePlacementTool: (next: PlacementToolState) => void;
  onTriggerPlaceBeforeMe: () => void;
  onRemoveFurniture: (instanceId: string, pickupToInventory?: boolean) => void;
  onClosePotModal: () => void;
  onCloseMixerModal: () => void;
  onFillPotSoil: (houseId: string, instanceId: string, soilItemId: string) => void;
  onPlantSeed: (houseId: string, instanceId: string, seedId: string) => void;
  onHarvestPot: (houseId: string, instanceId: string) => void;
  onRunMixer: (ingredientIds: string[]) => void;
  onSetVisitPermission: (
    houseId: string,
    allowedVisitors: string[],
    isPublicToWorld: boolean
  ) => void;
  isTouchMode?: boolean;
}

const CATEGORY_TABS: { id: 'all' | FurnitureCategory; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'grow', label: 'Blumentöpfe' },
  { id: 'lab', label: 'Mixer' },
  { id: 'seating', label: 'Sitzmöbel' },
  { id: 'tables', label: 'Tische' },
  { id: 'beds', label: 'Betten' },
  { id: 'storage', label: 'Lager & Tresor' },
  { id: 'kitchen', label: 'Küche' },
  { id: 'decor', label: 'Deko' },
];

export const HouseInteriorHud: React.FC<HouseInteriorHudProps> = ({
  session,
  gameState,
  furniture,
  currentFloor,
  currentRoom,
  placementTool,
  isOwner,
  isMultiplayer,
  currentUserId,
  worldMembers,
  activePotInstanceId,
  activeMixerInstanceId,
  nearbyPotOverlay,
  onExitHouse,
  onSelectFloor,
  onChangePlacementTool,
  onTriggerPlaceBeforeMe,
  onRemoveFurniture,
  onClosePotModal,
  onCloseMixerModal,
  onFillPotSoil,
  onPlantSeed,
  onHarvestPot,
  onRunMixer,
  onSetVisitPermission,
  isTouchMode = false,
}) => {
  const house = HOUSE_BY_ID[session.houseId];
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [permOpen, setPermOpen] = useState(false);
  const [catFilter, setCatFilter] = useState<'all' | FurnitureCategory>('all');
  const [mixSelection, setMixSelection] = useState<string[]>([]);
  const [, setClockTick] = useState(0);

  const canFurnish = isOwner && !session.isPreviewOnly;
  const totalFunds = gameState.bank + gameState.cash;
  const ownHouseState = gameState.houses?.[session.houseId];

  // Live 1s timer when inspecting a growing plant
  useEffect(() => {
    if (!activePotInstanceId) return;
    const id = window.setInterval(() => setClockTick((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [activePotInstanceId]);

  // Press R inside house to rotate selected furniture 90°
  useEffect(() => {
    if (!canFurnish) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyR' && !e.repeat && (placementTool.itemId || placementTool.movingInstanceId)) {
        onChangePlacementTool({
          ...placementTool,
          rotY: (placementTool.rotY + Math.PI / 2) % (Math.PI * 2),
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canFurnish, placementTool, onChangePlacementTool]);

  const filteredCatalog = useMemo(
    () =>
      catFilter === 'all'
        ? FURNITURE_LIST
        : FURNITURE_LIST.filter((f) => f.category === catFilter),
    [catFilter]
  );

  const floorItems = useMemo(
    () => furniture.filter((f) => f.floor === currentFloor),
    [furniture, currentFloor]
  );

  const activePot = activePotInstanceId
    ? furniture.find((f) => f.instanceId === activePotInstanceId) ?? null
    : null;
  const activePotDef = activePot ? FURNITURE_CATALOG[activePot.itemId] : null;

  const availableSeeds = useMemo(
    () =>
      Object.entries(gameState.backpack)
        .filter(([id, qty]) => qty > 0 && Boolean(SEED_GROW_CONFIG[id]))
        .map(([id, qty]) => ({ id, qty, item: ITEMS[id], cfg: SEED_GROW_CONFIG[id] })),
    [gameState.backpack]
  );

  const availableSoils = useMemo(
    () =>
      Object.entries(gameState.backpack)
        .filter(([id, qty]) => qty > 0 && isSoilItem(id))
        .map(([id, qty]) => ({ id, qty, item: ITEMS[id] })),
    [gameState.backpack]
  );

  const inventoryPots = useMemo(
    () =>
      Object.entries(gameState.backpack)
        .filter(([id, qty]) => qty > 0 && Boolean(FURNITURE_CATALOG[id]?.isPot))
        .map(([id, qty]) => ({ id, qty, def: FURNITURE_CATALOG[id] })),
    [gameState.backpack]
  );

  const mixableItems = useMemo(
    () =>
      Object.entries(gameState.backpack)
        .filter(([id, qty]) => {
          if (qty <= 0) return false;
          const it = ITEMS[id];
          return Boolean(
            it && (it.category === 'product' || id.startsWith('agent_') || id === 'harz_roh' || id === 'chem_basis')
          );
        })
        .map(([id, qty]) => ({ id, qty, item: ITEMS[id] })),
    [gameState.backpack]
  );

  const mixPreview = useMemo(
    () => (mixSelection.length > 0 ? computeMixingResult(mixSelection) : null),
    [mixSelection]
  );

  const otherMembers = useMemo(
    () => worldMembers.filter((m) => !currentUserId || m.userId !== currentUserId),
    [worldMembers, currentUserId]
  );

  if (!house) return null;

  return (
    <>
      {/* Top Indoor Header Bar */}
      <div className="pointer-events-auto fixed left-1/2 top-3 z-30 flex w-[96vw] max-w-4xl -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-700/90 bg-[#0d121d]/95 px-3 py-2 text-zinc-100 shadow-2xl">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
            <Home className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-bold text-white">{house.name}</span>
              {isOwner && !session.isPreviewOnly && (
                <span className="rounded border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                  Dein Haus
                </span>
              )}
              {session.isPreviewOnly && (
                <span className="rounded border border-cyan-500/50 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300 whitespace-nowrap">
                  Besichtigung
                </span>
              )}
              {!isOwner && !session.isPreviewOnly && (
                <span className="rounded border border-purple-500/50 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-200 whitespace-nowrap">
                  Gast bei {session.ownerName}
                </span>
              )}
            </div>
            <div className="text-[11px] text-zinc-400">
              {currentRoom || 'Innenraum'} · {furniture.length}/{house.maxFurniture} Möbel
            </div>
          </div>
        </div>

        {/* Floor Switcher & Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {house.floors > 1 && (
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
              <Layers className="ml-1 h-3.5 w-3.5 text-zinc-400" />
              {Array.from({ length: house.floors }).map((_, fl) => (
                <button
                  key={fl}
                  type="button"
                  onClick={() => onSelectFloor(fl)}
                  className={`min-h-[32px] rounded px-2.5 text-xs font-bold transition ${
                    currentFloor === fl
                      ? 'bg-cyan-600 text-white'
                      : 'text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  {fl === 0 ? 'EG' : `${fl}. OG`}
                </button>
              ))}
            </div>
          )}

          {canFurnish && (
            <button
              type="button"
              onClick={() => {
                setCatalogOpen((v) => !v);
                setPermOpen(false);
              }}
              className={`flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                catalogOpen
                  ? 'border-amber-500 bg-amber-500 text-zinc-950'
                  : 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              <Sofa className="h-4 w-4" />
              Einrichten
            </button>
          )}

          {isOwner && isMultiplayer && !session.isPreviewOnly && (
            <button
              type="button"
              onClick={() => {
                setPermOpen((v) => !v);
                setCatalogOpen(false);
              }}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              Besuchsrechte
            </button>
          )}

          <button
            type="button"
            onClick={onExitHouse}
            className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600/90 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-500 whitespace-nowrap"
          >
            <DoorOpen className="h-4 w-4" />
            Verlassen
          </button>
        </div>
      </div>

      {/* Active Placement Tool Bar (Bottom-Center when placing, moving or deleting) */}
      {canFurnish && (placementTool.itemId || placementTool.movingInstanceId || placementTool.deleteMode) && (
        <div
          className={`pointer-events-auto fixed left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-xl border border-cyan-500/60 bg-[#0d121d]/95 px-3 py-2 text-xs text-white shadow-2xl ${
            isTouchMode ? 'bottom-36 max-w-[92vw]' : 'bottom-24'
          }`}
        >
          <span className="font-bold text-cyan-300">
            {placementTool.itemId
              ? `Platzieren: ${FURNITURE_CATALOG[placementTool.itemId]?.name}`
              : placementTool.movingInstanceId
                ? 'Möbel verschieben'
                : 'Lösch-Modus (Klick auf Möbel)'}
          </span>

          {!placementTool.deleteMode && (
            <>
              <button
                type="button"
                onClick={() =>
                  onChangePlacementTool({
                    ...placementTool,
                    rotY: (placementTool.rotY + Math.PI / 2) % (Math.PI * 2),
                  })
                }
                className="flex min-h-[42px] items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 font-semibold hover:bg-zinc-800"
              >
                <RotateCw className="h-3.5 w-3.5" />
                {isTouchMode ? 'Drehen' : 'Drehen [R]'}
              </button>
              <button
                type="button"
                onClick={onTriggerPlaceBeforeMe}
                className="flex min-h-[42px] items-center gap-1 rounded-lg bg-emerald-600 px-3 font-bold text-white hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" />
                Vor mir platzieren
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              onChangePlacementTool({
                itemId: null,
                rotY: 0,
                deleteMode: false,
                movingInstanceId: null,
              })
            }
            className="flex min-h-[38px] items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 font-semibold text-zinc-200 hover:bg-zinc-700"
          >
            <X className="h-3.5 w-3.5" />
            Fertig
          </button>
        </div>
      )}

      {/* Furnishing Drawer (Buy & Place Furniture, Blumentöpfe, Mixer + Manage Placed Items) */}
      {canFurnish && catalogOpen && (
        <div className="pointer-events-auto fixed right-3 top-20 z-30 flex max-h-[72vh] w-[92vw] max-w-md flex-col overflow-hidden rounded-xl border border-zinc-700 bg-[#0d121d]/95 text-zinc-100 shadow-2xl">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
            <div>
              <h3 className="text-sm font-bold text-white">Haus einrichten & ausbauen</h3>
              <p className="text-[11px] text-zinc-400">
                Guthaben: ${totalFunds.toLocaleString('de-DE')} · {furniture.length}/{house.maxFurniture} Plätze
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCatalogOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Category Filter */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-800 px-3 py-2">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCatFilter(tab.id)}
                className={`min-h-[32px] shrink-0 rounded border px-2.5 text-[11px] font-semibold transition whitespace-nowrap ${
                  catFilter === tab.id
                    ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Catalog Items */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {inventoryPots.length > 0 && (
              <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-950/25 p-2.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Eigene Töpfe aus deinem Rucksack (0 $)
                </div>
                {inventoryPots.map(({ id, qty, def }) => {
                  const selected = placementTool.itemId === def.id;
                  const atCap = furniture.length >= house.maxFurniture;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 rounded border border-emerald-800/60 bg-zinc-950/80 p-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          {def.name} ({qty}x)
                        </div>
                        <div className="text-[10px] text-emerald-300/80">
                          Im Gartenshop gekauft · Kostenlos platzierbar
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={atCap}
                        onClick={() =>
                          onChangePlacementTool({
                            itemId: selected ? null : def.id,
                            rotY: 0,
                            deleteMode: false,
                            movingInstanceId: null,
                          })
                        }
                        className={`min-h-[34px] shrink-0 rounded px-2.5 text-[11px] font-bold ${
                          selected
                            ? 'bg-cyan-500 text-zinc-950'
                            : 'bg-emerald-600 text-white hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500'
                        }`}
                      >
                        {selected ? 'Gewählt' : 'Platzieren'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {filteredCatalog.map((item) => {
              const inPackQty = item.isPot ? gameState.backpack[item.id] ?? 0 : 0;
              const affordable = inPackQty > 0 || totalFunds >= item.price;
              const atCap = furniture.length >= house.maxFurniture;
              const selected = placementTool.itemId === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                    selected
                      ? 'border-cyan-500 bg-cyan-500/15'
                      : 'border-zinc-800 bg-zinc-900/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {item.isPot && <Sprout className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                      {item.isMixer && <FlaskConical className="h-3.5 w-3.5 shrink-0 text-cyan-400" />}
                      <span className="truncate text-xs font-bold text-white">{item.name}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">{item.description}</p>
                    <div className="mt-1 text-xs font-bold text-amber-400">
                      {inPackQty > 0
                        ? `Im Rucksack (${inPackQty}x)`
                        : `$${item.price.toLocaleString('de-DE')}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!affordable || atCap}
                    onClick={() =>
                      onChangePlacementTool({
                        itemId: selected ? null : item.id,
                        rotY: 0,
                        deleteMode: false,
                        movingInstanceId: null,
                      })
                    }
                    className={`min-h-[40px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                      selected
                        ? 'bg-cyan-500 text-zinc-950'
                        : affordable && !atCap
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'cursor-not-allowed bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {selected ? 'Ausgewählt' : atCap ? 'Voll' : 'Kaufen & Stellen'}
                  </button>
                </div>
              );
            })}

            {/* Placed Furniture List on Current Floor (Move / Delete) */}
            {floorItems.length > 0 && (
              <div className="mt-4 border-t border-zinc-800 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Auf dieser Etage ({floorItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangePlacementTool({
                        itemId: null,
                        rotY: 0,
                        deleteMode: !placementTool.deleteMode,
                        movingInstanceId: null,
                      })
                    }
                    className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                      placementTool.deleteMode
                        ? 'border-red-500 bg-red-500/20 text-red-300'
                        : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    Klick-Löschmodus
                  </button>
                </div>
                <div className="space-y-1.5">
                  {floorItems.map((inst) => {
                    const def = FURNITURE_CATALOG[inst.itemId];
                    const movingThis = placementTool.movingInstanceId === inst.instanceId;
                    return (
                      <div
                        key={inst.instanceId}
                        className="flex items-center justify-between gap-2 rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate font-medium text-zinc-200">
                          {def?.name ?? inst.itemId}
                        </span>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onChangePlacementTool({
                                itemId: null,
                                rotY: inst.rotY,
                                deleteMode: false,
                                movingInstanceId: movingThis ? null : inst.instanceId,
                              })
                            }
                            className={`flex h-8 w-8 items-center justify-center rounded border ${
                              movingThis
                                ? 'border-cyan-500 bg-cyan-500/20 text-cyan-300'
                                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white'
                            }`}
                            title="Verschieben"
                          >
                            <Move className="h-3.5 w-3.5" />
                          </button>
                          {def?.isPot && (
                            <button
                              type="button"
                              onClick={() => onRemoveFurniture(inst.instanceId, true)}
                              className="flex h-8 items-center justify-center rounded border border-emerald-700/70 bg-emerald-950/60 px-2 text-[10px] font-bold text-emerald-300 hover:bg-emerald-900/60"
                              title="Topf in den Rucksack aufnehmen"
                            >
                              Aufnehmen
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveFurniture(inst.instanceId, false)}
                            className="flex h-8 w-8 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-red-400 hover:bg-red-500/15"
                            title="Entfernen (50% Erstattung)"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Owner Multiplayer Visitor Permissions Overlay */}
      {isOwner && isMultiplayer && permOpen && ownHouseState && (
        <div className="pointer-events-auto fixed right-3 top-20 z-30 w-[90vw] max-w-sm rounded-xl border border-zinc-700 bg-[#0d121d]/95 p-4 text-zinc-100 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Besuchsrechte verwalten</h3>
            <button
              type="button"
              onClick={() => setPermOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              onSetVisitPermission(
                session.houseId,
                ownHouseState.allowedVisitors,
                !ownHouseState.isPublicToWorld
              )
            }
            className={`mb-3 flex min-h-[42px] w-full items-center justify-between rounded-lg border px-3 text-xs font-bold ${
              ownHouseState.isPublicToWorld
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300'
            }`}
          >
            <span>Alle Welt-Spieler einlassen</span>
            <span>{ownHouseState.isPublicToWorld ? 'AKTIV' : 'AUS'}</span>
          </button>

          <div className="space-y-1.5">
            {otherMembers.length === 0 ? (
              <p className="text-xs text-zinc-400">Keine anderen Spieler in dieser Welt.</p>
            ) : (
              otherMembers.map((m) => {
                const allowed = ownHouseState.allowedVisitors.includes(m.userId);
                return (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => {
                      const next = allowed
                        ? ownHouseState.allowedVisitors.filter((id) => id !== m.userId)
                        : [...ownHouseState.allowedVisitors, m.userId];
                      onSetVisitPermission(session.houseId, next, Boolean(ownHouseState.isPublicToWorld));
                    }}
                    className={`flex min-h-[40px] w-full items-center justify-between rounded border px-3 text-xs font-semibold ${
                      allowed
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    <span className="truncate">{m.displayName}</span>
                    <span>{allowed ? 'Erlaubt' : 'Gesperrt'}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Floating Screen-Projected Above-Plant Growth Display (PC & Touchscreen) */}
      {nearbyPotOverlay && !activePot && !activeMixerInstanceId && !catalogOpen && !permOpen && (
        <div
          className="pointer-events-auto fixed z-20 w-60 -translate-x-1/2 -translate-y-full rounded-xl border-2 border-zinc-900 bg-[#0d121d]/95 p-2.5 text-zinc-100 shadow-2xl"
          style={{
            left: `${Math.max(130, Math.min(window.innerWidth - 130, nearbyPotOverlay.screenX))}px`,
            top: `${Math.max(120, Math.min(window.innerHeight - 160, nearbyPotOverlay.screenY))}px`,
          }}
        >
          {nearbyPotOverlay.hasPlant ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="truncate text-emerald-300">{nearbyPotOverlay.plantName}</span>
                <span className="font-mono-num text-white">{nearbyPotOverlay.pct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded bg-zinc-800">
                <div
                  className={`h-full transition-all ${
                    nearbyPotOverlay.ready ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                  style={{ width: `${nearbyPotOverlay.pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-zinc-300">
                  {nearbyPotOverlay.ready ? 'Ausgewachsen – Ernte bereit' : nearbyPotOverlay.stageLabel}
                </span>
                {!nearbyPotOverlay.ready && nearbyPotOverlay.remainingText && (
                  <span className="font-mono-num font-bold text-amber-300">
                    {nearbyPotOverlay.remainingText}
                  </span>
                )}
              </div>
              {nearbyPotOverlay.ready && nearbyPotOverlay.isOwner && (
                <button
                  type="button"
                  onClick={() => onHarvestPot(session.houseId, nearbyPotOverlay.instanceId)}
                  className="mt-1 min-h-[34px] w-full rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow hover:bg-emerald-500"
                >
                  Ernten (+{nearbyPotOverlay.yieldQty}x {nearbyPotOverlay.fruitName})
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1 text-center">
              <div className="text-xs font-bold text-white">{nearbyPotOverlay.potName}</div>
              <div className="text-[10px] font-semibold text-zinc-300">
                {nearbyPotOverlay.hasSoil
                  ? isTouchMode
                    ? `Mit Erde bereit (${nearbyPotOverlay.soilName}) · Samen pflanzen`
                    : `Mit Erde bereit (${nearbyPotOverlay.soilName}) · [E] Samen pflanzen`
                  : isTouchMode
                    ? 'Leer · Erde einfüllen möglich'
                    : 'Leer · [E] Erde aus dem Gartenshop einfüllen'}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Blumentopf Modal */}
      {activePot && activePotDef && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-zinc-700 bg-[#0d121d] p-5 text-zinc-100 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sprout className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-bold text-white">{activePotDef.name}</h3>
              </div>
              <button
                type="button"
                onClick={onClosePotModal}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activePot.plant ? (
              (() => {
                const growth = computePlantGrowthStatus(activePot.plant, Date.now());
                const plantTitle =
                  growth.seedCfg?.plantName ?? ITEMS[activePot.plant.seedId]?.name ?? activePot.plant.seedId;
                const fruitId = growth.seedCfg?.fruitItemId ?? activePot.plant.yieldItemId;
                const yieldName = ITEMS[fruitId]?.name ?? growth.seedCfg?.fruitName ?? fruitId;
                const unitPrice = growth.seedCfg?.fruitUnitPrice ?? ITEMS[fruitId]?.baseStreetPrice ?? 0;
                const priceStr = unitPrice.toLocaleString('de-DE', {
                  minimumFractionDigits: Number.isInteger(unitPrice) ? 0 : 2,
                  maximumFractionDigits: 2,
                });
                const totalMin = Math.round(growth.growDurationSec / 60);
                return (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-emerald-300 text-sm">{plantTitle}</span>
                        <span className="font-mono-num text-white">{growth.pct}%</span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded bg-zinc-800">
                        <div
                          className={`h-full transition-all ${
                            growth.ready ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${growth.pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-200">
                          {growth.ready
                            ? 'Ausgewachsen – Ernte bereit'
                            : `Stufe: ${growth.stageLabel}`}
                        </span>
                        {!growth.ready && growth.remainingText && (
                          <span className="font-mono-num font-bold text-amber-300">
                            {growth.remainingText} verbleibend
                          </span>
                        )}
                      </div>
                      <div className="border-t border-zinc-800 pt-2 text-[11px] text-zinc-400 space-y-0.5">
                        <div>
                          Wachstumsdauer dieser Sorte: <strong className="text-zinc-200">Exakt {totalMin} Minuten</strong>
                        </div>
                        <div>
                          Ertrag bei Ernte: <strong className="text-emerald-300">{activePot.plant.yieldQty}x {yieldName}</strong> (${priceStr}/Stk.)
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!growth.ready || !isOwner}
                      onClick={() => onHarvestPot(session.houseId, activePot.instanceId)}
                      className={`min-h-[44px] w-full rounded-lg px-4 text-sm font-bold transition ${
                        growth.ready && isOwner
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'cursor-not-allowed bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {growth.ready
                        ? `Ernten (+${activePot.plant.yieldQty}x ${yieldName})`
                        : 'Ernte noch gesperrt (unter 100%)'}
                    </button>
                  </div>
                );
              })()
            ) : !activePot.soilItemId ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-amber-600/50 bg-amber-950/30 p-3 text-xs text-amber-100">
                  <strong>Schritt 1: Erde einfüllen.</strong> Dieser Blumentopf ist noch leer. Fülle zuerst Erde aus dem Gartenshop „Grüner Daumen“ ein, bevor du einen Samen pflanzen kannst.
                </div>
                {availableSoils.length === 0 ? (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-center text-xs text-zinc-400">
                    Keine Erde im Rucksack. Besuche den <strong>Gartenshop „Grüner Daumen“</strong> in der Vorstadt!
                  </div>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto">
                    {availableSoils.map(({ id, qty, item }) => (
                      <button
                        key={id}
                        type="button"
                        disabled={!isOwner}
                        onClick={() => onFillPotSoil(session.houseId, activePot.instanceId, id)}
                        className="flex min-h-[44px] w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-left transition hover:border-amber-500/60 hover:bg-zinc-800 disabled:opacity-50"
                      >
                        <div>
                          <div className="text-xs font-bold text-white">
                            {item?.name ?? id} ({qty}x im Rucksack)
                          </div>
                          <div className="text-[11px] text-zinc-400">{item?.description}</div>
                        </div>
                        <span className="rounded bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white">
                          Einfüllen
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded-lg border border-emerald-700/50 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200">
                  Erde gefüllt: <strong>{ITEMS[activePot.soilItemId]?.name ?? activePot.soilItemId}</strong> · Jetzt Samen vom illegalen Händler einpflanzen!
                </div>
                {activePot.lastHarvest && (
                  <div className="text-[11px] text-zinc-400">
                    Letzte Ernte: {activePot.lastHarvest.qty}x {ITEMS[activePot.lastHarvest.fruitItemId]?.name ?? activePot.lastHarvest.fruitItemId}
                  </div>
                )}
                {availableSeeds.length === 0 ? (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-center text-xs text-zinc-400">
                    Keine Samen im Rucksack. Samen gibt es <strong>ausschließlich beim illegalen Händler</strong> (z. B. Bruno „Ecke“ Vogt in Downtown)!
                  </div>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {availableSeeds.map(({ id, qty, cfg }) => {
                      const durMin = Math.round(cfg.baseGrowSec / 60);
                      const yQty = cfg.baseYieldQty + (activePotDef.potYieldBonus ?? 0);
                      const priceStr = cfg.fruitUnitPrice.toLocaleString('de-DE', {
                        minimumFractionDigits: Number.isInteger(cfg.fruitUnitPrice) ? 0 : 2,
                        maximumFractionDigits: 2,
                      });
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={!isOwner}
                          onClick={() => onPlantSeed(session.houseId, activePot.instanceId, id)}
                          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-left transition hover:border-emerald-500/60 hover:bg-zinc-800 disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-white">
                              <span>{cfg.plantName} Samen ({qty}x)</span>
                              <span
                                className="rounded border px-1.5 py-0.5 text-[10px]"
                                style={{ borderColor: `${cfg.color}80`, color: cfg.color }}
                              >
                                {cfg.rarity}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Exakt {durMin} Min. · Ertrag: {yQty}x {cfg.fruitName} (${priceStr}/Stk.)
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
                            Pflanzen
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Labor-Mixer Modal */}
      {activeMixerInstanceId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-zinc-700 bg-[#0d121d] p-5 text-zinc-100 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-cyan-400" />
                <h3 className="text-base font-bold text-white">Labor-Mixer im Haus</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMixSelection([]);
                  onCloseMixerModal();
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-3 text-xs text-zinc-400">
              Wähle bis zu 4 Sorten oder Zusätze aus deinem Rucksack, um exklusive Mischungen herzustellen.
            </p>

            {/* Selected Slots */}
            <div className="mb-3 grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((slot) => {
                const sid = mixSelection[slot];
                const it = sid ? ITEMS[sid] : null;
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={!sid}
                    onClick={() => setMixSelection((prev) => prev.filter((_, idx) => idx !== slot))}
                    className={`flex h-14 flex-col items-center justify-center rounded-lg border px-1.5 text-center text-[11px] ${
                      it
                        ? 'border-cyan-500/60 bg-cyan-500/15 font-semibold text-white'
                        : 'border-dashed border-zinc-700 bg-zinc-900/60 text-zinc-500'
                    }`}
                  >
                    <span className="line-clamp-2">{it ? it.name : `Slot ${slot + 1}`}</span>
                  </button>
                );
              })}
            </div>

            {/* Available Backpack Ingredients */}
            <div className="mb-3 max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-2">
              {mixableItems.length === 0 ? (
                <div className="p-3 text-center text-xs text-zinc-400">
                  Keine Sorten oder Misch-Zusätze im Rucksack.
                </div>
              ) : (
                mixableItems.map(({ id, qty, item }) => {
                  const usedCount = mixSelection.filter((s) => s === id).length;
                  const canAdd = mixSelection.length < 4 && qty - usedCount > 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={!canAdd}
                      onClick={() => setMixSelection((prev) => [...prev, id])}
                      className="flex min-h-[38px] w-full items-center justify-between rounded border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs hover:bg-zinc-800 disabled:opacity-45"
                    >
                      <span className="font-semibold text-white">
                        {item.name} ({qty - usedCount} verfügbar)
                      </span>
                      <Plus className="h-3.5 w-3.5 text-cyan-400" />
                    </button>
                  );
                })
              )}
            </div>

            {/* Mix Output Preview & Craft */}
            {mixPreview && (
              <div className="mb-3 rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{mixPreview.name}</span>
                  <span
                    className="rounded border px-2 py-0.5 text-[10px] font-bold"
                    style={{ borderColor: mixPreview.color, color: mixPreview.color }}
                  >
                    {mixPreview.rarity} · Qual. {mixPreview.qualityScore}%
                  </span>
                </div>
                <p className="mt-1 text-zinc-400">{mixPreview.description}</p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMixSelection([])}
                className="flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-300"
              >
                <ArrowDownUp className="h-3.5 w-3.5" />
                Leeren
              </button>
              <button
                type="button"
                disabled={mixSelection.length === 0}
                onClick={() => {
                  onRunMixer(mixSelection);
                  setMixSelection([]);
                }}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 text-sm font-bold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
              >
                <FlaskConical className="h-4 w-4" />
                Mischen starten
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
