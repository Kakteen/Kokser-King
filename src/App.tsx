import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Compass,
  EyeOff,
  Globe2,
  Info,
  Landmark,
  ShieldAlert,
  Smartphone,
  Star,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { CreateWorldModal } from './components/CreateWorldModal';
import { FriendsDrawer } from './components/FriendsDrawer';
import { HouseInteriorHud } from './components/HouseInteriorHud';
import { HouseModal } from './components/HouseModal';
import { InteractionModal } from './components/InteractionModal';
import { MainMenuWorlds } from './components/MainMenuWorlds';
import { SaveControlBar, type SaveButtonStatus } from './components/SaveControlBar';
import { SaveSlotsModal } from './components/SaveSlotsModal';
import { DealershipModal } from './components/DealershipModal';
import { GarageModal } from './components/GarageModal';
import { ShopModal } from './components/ShopModal';
import { Minimap } from './components/Minimap';
import {
  getActiveSlotIndex,
  saveSlot,
  setActiveSlotIndex,
} from './game/saveManager';
import {
  LiveInvitePopup,
  MultiplayerTopBar,
  PlayerTradeModal,
  WorldChatBox,
} from './components/MultiplayerHudOverlays';
import { SimulatorTablet, TabletTab } from './components/SimulatorTablet';
import { TouchControlsOverlay } from './components/TouchControlsOverlay';
import { WorldLobbyModal } from './components/WorldLobbyModal';
import { GameWorldCanvas, type PlacementToolState } from './game/GameWorldCanvas';
import {
  createInitialTouchInputState,
  useAdaptiveControlMode,
  type TouchInputState,
} from './game/touchControls';
import { soundEngine } from './game/audio';
import {
  CARTEL_NPCS,
  DISTRICTS,
  FACTIONS,
  ITEMS,
  MISSIONS,
  NPC_CUSTOMERS,
  PROPERTIES,
  RECIPES,
  SUPPLIERS,
  UPGRADES,
  computeMixingResult,
  createInitialGameState,
  getBackpackCapacity,
  getBackpackCount,
  getDistrictAt,
  getRankTitle,
  xpForLevel,
} from './game/gameData';
import {
  FURNITURE_CATALOG,
  HOUSE_BY_ID,
  SEED_GROW_CONFIG,
  clampInsideHouse,
  computePlantGrowthStatus,
  createInitialPlayerHouses,
  formatGrowthRemaining,
  isIllegalDealerSeed,
  isSoilItem,
  validateFurniturePlacement,
} from './game/housesData';
import { SHOP_BY_ID } from './game/shopsData';
import {
  LOCKED_VEHICLE_MESSAGE,
  VEHICLE_CATALOG_BY_ID,
  calculateResalePrice,
  findAvailableSpawnPad,
  formatLicensePlate,
  generateKeyCode,
  isValidPaintHex,
  isVehicleAccessAllowed,
  resolveVehicleStats,
  type OwnedVehicleRecord,
} from './game/vehiclesData';
import {
  addItemToBackpack,
  awardXp,
  clearSaveStorage,
  computeDealAcceptance,
  defeatDistrictBenzie,
  evaluateBenzieStory,
  evaluateDistrictQuests,
  evaluateDistrictUnlocks,
  evaluateMissions,
  generateDynamicOrder,
  getDistrictNoInfluenceMessage,
  getMissionProgress,
  getOwnedPropertyTotalIncome,
  getUnlockedDistrictCount,
  isDistrictBusinessUnlocked,
  loadGameFromStorage,
  removeItemFromBackpack,
  saveGameToStorage,
  shiftDistrictInfluence,
  startDistrictQuest,
} from './game/gameLogic';
import {
  cancelMarketListing,
  completeOrderDelivery,
  createDefaultMarketDemand,
  createMarketListing,
  generateCustomerOrderThread,
  markCustomerThreadsRead,
  negotiateCustomerThread,
  simulateMarketplaceTick,
  updateMarketListing,
} from './game/phoneApps';
import {
  multiplayerClient,
  type ChatMessageEntry,
  type FriendEntry,
  type FriendRequestEntry,
  type PlayerWorldState,
  type RemotePlayerPresence,
  type SharedWorldState,
  type TradeOfferPayload,
  type UserAccount,
  type WorldInviteEntry,
  type WorldLobbySnapshot,
  type WorldSummary,
} from './game/multiplayerClient';
import type { WorldHouseInstance, WorldMemberSummary, WorldVehicleState } from './game/multiplayerTypes';
import {
  DistrictId,
  GameState,
  HouseSessionState,
  InteractionTarget,
  PlacedFurnitureItem,
  RuntimeHudSnapshot,
} from './game/types';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'warn' | 'info';
}

const COMPASS_MARKS: { deg: number; label: string; major: boolean }[] = [
  { deg: 0, label: 'N', major: true },
  { deg: 22.5, label: '|', major: false },
  { deg: 45, label: 'NO', major: true },
  { deg: 67.5, label: '|', major: false },
  { deg: 90, label: 'O', major: true },
  { deg: 112.5, label: '|', major: false },
  { deg: 135, label: 'SO', major: true },
  { deg: 157.5, label: '|', major: false },
  { deg: 180, label: 'S', major: true },
  { deg: 202.5, label: '|', major: false },
  { deg: 225, label: 'SW', major: true },
  { deg: 247.5, label: '|', major: false },
  { deg: 270, label: 'W', major: true },
  { deg: 292.5, label: '|', major: false },
  { deg: 315, label: 'NW', major: true },
  { deg: 337.5, label: '|', major: false },
];

function CompassStrip({ yaw }: { yaw: number }) {
  const rawDeg = ((-yaw * 180) / Math.PI) % 360;
  const headingDeg = rawDeg < 0 ? rawDeg + 360 : rawDeg;

  return (
    <div className="pointer-events-none fixed left-1/2 top-3 z-20 flex h-8 w-80 -translate-x-1/2 items-center justify-center overflow-hidden rounded-md bg-gradient-to-r from-transparent via-zinc-950/65 to-transparent">
      <div className="relative h-full w-full">
        {COMPASS_MARKS.map((m) => {
          let diff = m.deg - headingDeg;
          while (diff > 180) diff -= 360;
          while (diff < -180) diff += 360;
          if (Math.abs(diff) > 85) return null;
          const leftPct = 50 + (diff / 85) * 46;
          return (
            <span
              key={m.deg}
              style={{ left: `${leftPct}%` }}
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 select-none ${
                m.major
                  ? Math.abs(diff) < 12
                    ? 'text-sm font-bold text-white'
                    : 'text-xs font-semibold text-zinc-300'
                  : 'text-[10px] text-zinc-500'
              }`}
            >
              {m.label}
            </span>
          );
        })}
      </div>
      <div className="absolute bottom-0 left-1/2 h-1 w-0.5 -translate-x-1/2 bg-amber-400" />
    </div>
  );
}

function HotbarItemIcon({ itemId, color }: { itemId: string; color: string }) {
  if (itemId === 'gruenes_kraut' || itemId === 'samen_gruen') {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <rect
          x="9"
          y="6"
          width="18"
          height="24"
          rx="3"
          fill="rgba(228,228,231,0.18)"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.5"
        />
        <path d="M10 11 H26" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" />
        <circle cx="15" cy="20" r="4" fill={color} />
        <circle cx="21" cy="21" r="3.8" fill={color} />
        <circle cx="18" cy="17" r="3.6" fill="#16a34a" />
      </svg>
    );
  }
  if (itemId === 'gold_harz' || itemId === 'harz_roh') {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <rect
          x="11"
          y="9"
          width="14"
          height="20"
          rx="2"
          fill="rgba(255,255,255,0.16)"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="1.5"
        />
        <rect x="10" y="6" width="16" height="4" rx="1" fill="#d4d4d8" />
        <rect x="13" y="15" width="10" height="10" rx="1" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
      <polygon
        points="18,6 28,15 24,29 12,29 8,15"
        fill={color}
        stroke="rgba(255,255,255,0.5)"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function mergeWorldToGameState(
  prev: GameState,
  shared: SharedWorldState,
  player: PlayerWorldState
): GameState {
  const nextDistrictQuests = player.districtQuests ?? prev.districtQuests;
  const mergedTerritoryControl = { ...shared.territoryControl };
  for (const key of Object.keys(mergedTerritoryControl) as DistrictId[]) {
    const unlocked = key === 'downtown' || Boolean(nextDistrictQuests?.[key]?.unlocked);
    mergedTerritoryControl[key] = {
      ...mergedTerritoryControl[key],
      unlocked,
    };
  }
  return {
    ...prev,
    cash: player.cash,
    bank: player.bank,
    xp: player.xp,
    level: player.level,
    heat: player.heat,
    wantedStars: player.wantedStars,
    stamina: player.stamina,
    backpack: player.backpack,
    upgrades: player.upgrades,
    districtQuests: nextDistrictQuests,
    houses: player.houses ?? prev.houses ?? createInitialPlayerHouses(),
    ownedVehicles: player.ownedVehicles ?? prev.ownedVehicles ?? [],
    day: shared.day,
    timeOfDay: shared.timeOfDay,
    properties: shared.properties,
    activeBatches: shared.activeBatches,
    orders: shared.orders,
    completedMissionIds: shared.completedMissionIds,
    activeMissionIndex: shared.activeMissionIndex,
    benzieRep: shared.benzieRep,
    benzieStoryChapter: shared.benzieStoryChapter,
    completedStoryChapters: shared.completedStoryChapters,
    factionRelations: shared.factionRelations,
    territoryControl: mergedTerritoryControl,
    marketMultiplier: shared.marketMultiplier,
    marketDemand: shared.marketDemand ?? prev.marketDemand ?? createDefaultMarketDemand(),
    customerChats: player.customerChats ?? prev.customerChats ?? [],
    marketListings: player.marketListings ?? prev.marketListings ?? [],
    marketSales: player.marketSales ?? prev.marketSales ?? [],
    npcLoyalty: shared.npcLoyalty,
    npcLastDealTime: shared.npcLastDealTime,
    stats: shared.stats,
  };
}

export default function App() {
  // Navigation & Account State
  const [screen, setScreen] = useState<'auth' | 'worlds' | 'playing_solo' | 'playing_multiplayer'>('auth');
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [myWorlds, setMyWorlds] = useState<WorldSummary[]>([]);
  const [publicWorlds, setPublicWorlds] = useState<WorldSummary[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestEntry[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestEntry[]>([]);
  const [worldInvites, setWorldInvites] = useState<WorldInviteEntry[]>([]);

  const [worldModalMode, setWorldModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingWorld, setEditingWorld] = useState<WorldSummary | undefined>(undefined);
  const [lobbySnapshot, setLobbySnapshot] = useState<WorldLobbySnapshot | null>(null);

  // Active Multiplayer Session State
  const [activeWorld, setActiveWorld] = useState<WorldSummary | null>(null);
  const activeWorldRef = useRef<WorldSummary | null>(null);
  activeWorldRef.current = activeWorld;

  const [initialPlayerPos, setInitialPlayerPos] = useState<{
    x: number;
    y: number;
    z: number;
    yaw: number;
  }>(() => {
    const loaded = loadGameFromStorage();
    if (loaded?.playerPosition) {
      return {
        x: loaded.playerPosition.x,
        y: loaded.playerPosition.y ?? 0,
        z: loaded.playerPosition.z,
        yaw: loaded.playerPosition.yaw ?? Math.PI / 2 - 0.04,
      };
    }
    return { x: -13, y: 0, z: -39.6, yaw: Math.PI / 2 - 0.04 };
  });

  // Save & Slots System State
  const [saveStatus, setSaveStatus] = useState<SaveButtonStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number>(() => {
    const loaded = loadGameFromStorage();
    return loaded?.lastSavedAt || Date.now();
  });
  const [activeSlotIndex, setActiveSlotIndexState] = useState<number>(() => getActiveSlotIndex());
  const [activeSlotName, setActiveSlotName] = useState<string>(() => {
    const loaded = loadGameFromStorage();
    return loaded?.slotName || `Speicherplatz ${getActiveSlotIndex()}`;
  });
  const [slotsModalOpen, setSlotsModalOpen] = useState<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const playTimeTrackerRef = useRef<number>(0);
  const triggerAutoSaveRef = useRef<((reason?: string) => Promise<void>) | null>(null);

  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerPresence[]>([]);
  const remotePlayersRef = useRef<RemotePlayerPresence[]>([]);
  const vehiclesRef = useRef<WorldVehicleState[]>([]);
  const activeVehicleIdRef = useRef<string | null>(null);
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [nearestMultiplayer, setNearestMultiplayer] = useState<{
    nearestVehicle: WorldVehicleState | null;
    nearestPlayer: RemotePlayerPresence | null;
  }>({ nearestVehicle: null, nearestPlayer: null });

  const [chatMessages, setChatMessages] = useState<ChatMessageEntry[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [inGameFriendsOpen, setInGameFriendsOpen] = useState(false);
  const [tradeTarget, setTradeTarget] = useState<RemotePlayerPresence | null>(null);
  const [incomingTrade, setIncomingTrade] = useState<TradeOfferPayload | null>(null);

  // Shared GameState (used by both Solo and Server-Synced Multiplayer)
  const [gameState, setGameState] = useState<GameState>(() => {
    const loaded = loadGameFromStorage();
    const initial = loaded ?? createInitialGameState();
    soundEngine.setEnabled(initial.soundEnabled);
    return initial;
  });
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;

  const sharedWorldRef = useRef<SharedWorldState | null>(null);
  const myPlayerWorldRef = useRef<PlayerWorldState | null>(null);

  const teleportTargetRef = useRef<{ x: number; z: number } | null>(null);
  const suspiciousPulseRef = useRef<{ at: number; severity: number; label: string } | null>(null);

  const [hud, setHud] = useState<RuntimeHudSnapshot>(() => {
    const loaded = loadGameFromStorage();
    const px = loaded?.playerPosition?.x ?? -13;
    const pz = loaded?.playerPosition?.z ?? -39.6;
    const pyaw = loaded?.playerPosition?.yaw ?? Math.PI / 2 - 0.04;
    const pdist = loaded?.playerPosition?.district ?? 'downtown';
    return {
      playerX: px,
      playerZ: pz,
      playerYaw: pyaw,
      district: pdist,
      pointerLocked: false,
      cameraMode: 'third',
      nearestInteraction: null,
      policeAlerted: false,
      policeState: 'patrol',
      spottedByPolice: false,
      suspicionLevel: 0,
      chasingCount: 0,
      minimapEntities: [],
      fps: 60,
    };
  });
  const hudDistrictRef = useRef<DistrictId>('downtown');
  hudDistrictRef.current = hud.district;

  const [hudVisible, setHudVisible] = useState(true);
  const [tabletOpen, setTabletOpen] = useState(false);
  const [tabletTab, setTabletTab] = useState<TabletTab>('orders');
  const [activeInteraction, setActiveInteraction] = useState<InteractionTarget | null>(null);
  const [timeScale, setTimeScale] = useState<number>(1);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Houses & Interiors State
  const [worldMembers, setWorldMembers] = useState<WorldMemberSummary[]>([]);
  const [worldHouses, setWorldHouses] = useState<WorldHouseInstance[]>([]);
  const [activeHouseModalId, setActiveHouseModalId] = useState<string | null>(null);
  const [activeShopModalId, setActiveShopModalId] = useState<string | null>(null);
  const [dealershipOpen, setDealershipOpen] = useState<boolean>(false);
  const [garageOpen, setGarageOpen] = useState<boolean>(false);
  const soloProcessedBuyIdsRef = useRef<Set<string>>(new Set());
  const [activeHouseSession, setActiveHouseSession] = useState<HouseSessionState | null>(null);
  const activeHouseSessionRef = useRef<HouseSessionState | null>(null);
  activeHouseSessionRef.current = activeHouseSession;
  const [placementTool, setPlacementTool] = useState<PlacementToolState>({
    itemId: null,
    rotY: 0,
    deleteMode: false,
    movingInstanceId: null,
  });
  const placementToolRef = useRef<PlacementToolState>(placementTool);
  placementToolRef.current = placementTool;
  const placeBeforeMeTriggerRef = useRef<number>(0);
  const teleportInteriorFloorRef = useRef<number | null>(null);
  const [activePotId, setActivePotId] = useState<string | null>(null);
  const [activeMixerId, setActiveMixerId] = useState<string | null>(null);

  const activeHouseFurniture: PlacedFurnitureItem[] = (() => {
    if (!activeHouseSession) return [];
    const isOwn =
      activeHouseSession.ownerUserId === 'solo' ||
      (currentUser && activeHouseSession.ownerUserId === currentUser.id);
    if (activeHouseSession.isPreviewOnly) {
      const own = gameState.houses?.[activeHouseSession.houseId];
      return own?.owned ? own.furniture : [];
    }
    if (isOwn) {
      return gameState.houses?.[activeHouseSession.houseId]?.furniture ?? [];
    }
    const remoteHouse = worldHouses.find(
      (wh) =>
        wh.houseId === activeHouseSession.houseId &&
        wh.ownerUserId === activeHouseSession.ownerUserId
    );
    return remoteHouse?.furniture ?? [];
  })();
  const activeHouseFurnitureRef = useRef<PlacedFurnitureItem[]>(activeHouseFurniture);
  activeHouseFurnitureRef.current = activeHouseFurniture;

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshHubData = useCallback(async () => {
    if (!multiplayerClient.getToken()) return;
    try {
      const [mine, pub, fr, invs] = await Promise.all([
        multiplayerClient.getMyWorlds(),
        multiplayerClient.getPublicWorlds(),
        multiplayerClient.getFriends(),
        multiplayerClient.getInvites(),
      ]);
      setMyWorlds(mine);
      setPublicWorlds(pub);
      setFriends(fr.friends);
      setIncomingRequests(fr.incoming);
      setOutgoingRequests(fr.outgoing);
      setWorldInvites(invs);
    } catch {
      // Ignore transient refresh errors
    }
  }, []);

  const refreshLobbySnapshot = useCallback(async (worldId: string) => {
    try {
      const snap = await multiplayerClient.getWorldLobby(worldId);
      setLobbySnapshot(snap);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Lobby konnte nicht geladen werden.', 'warn');
    }
  }, [pushToast]);

  // Connect Socket.IO and bind real-time multiplayer listeners when logged in
  useEffect(() => {
    if (!currentUser) return;
    const socket = multiplayerClient.connectSocket();

    const onFriendsRefresh = () => {
      refreshHubData();
    };
    const onFriendRequest = (req: FriendRequestEntry) => {
      pushToast(`Neue Freundschaftsanfrage von ${req.fromUser.displayName}!`, 'info');
      refreshHubData();
    };
    const onWorldInvite = (inv: WorldInviteEntry) => {
      pushToast(`${inv.fromUser.displayName} lädt dich in „${inv.worldName}“ ein!`, 'info');
      refreshHubData();
    };
    const onLobbyUpdated = ({ worldId }: { worldId: string }) => {
      refreshHubData();
      if (activeWorldRef.current?.id === worldId) {
        multiplayerClient
          .getWorldLobby(worldId)
          .then((snap) => setWorldMembers(snap.members))
          .catch(() => undefined);
      }
      setLobbySnapshot((cur) => {
        if (cur && cur.world.id === worldId) {
          refreshLobbySnapshot(worldId);
        }
        return cur;
      });
    };
    const onWorldJoined = (payload: {
      world: WorldSummary;
      sharedState: SharedWorldState;
      myPlayerState: PlayerWorldState;
      remotePlayers: RemotePlayerPresence[];
      chatHistory: ChatMessageEntry[];
    }) => {
      sharedWorldRef.current = payload.sharedState;
      setWorldHouses(payload.sharedState.worldHouses ?? []);
      myPlayerWorldRef.current = payload.myPlayerState;
      vehiclesRef.current = payload.sharedState.vehicles ?? [];
      activeVehicleIdRef.current = payload.myPlayerState.vehicleId;
      setActiveVehicleId(payload.myPlayerState.vehicleId);
      setActiveHouseSession(null);
      setActiveHouseModalId(null);
      setActivePotId(null);
      setActiveMixerId(null);
      remotePlayersRef.current = payload.remotePlayers;
      setRemotePlayers(payload.remotePlayers);
      setChatMessages(payload.chatHistory);
      setInitialPlayerPos({
        x: payload.myPlayerState.x,
        y: payload.myPlayerState.y,
        z: payload.myPlayerState.z,
        yaw: payload.myPlayerState.yaw,
      });
      setActiveWorld(payload.world);
      setLobbySnapshot(null);
      setGameState((prev) => mergeWorldToGameState(prev, payload.sharedState, payload.myPlayerState));
      setScreen('playing_multiplayer');
      multiplayerClient
        .getWorldLobby(payload.world.id)
        .then((snap) => setWorldMembers(snap.members))
        .catch(() => undefined);
    };
    const onWorldState = ({ worldId, sharedState }: { worldId: string; sharedState: SharedWorldState }) => {
      if (activeWorldRef.current?.id !== worldId) return;
      sharedWorldRef.current = sharedState;
      setWorldHouses(sharedState.worldHouses ?? []);
      // Preserve local active vehicle coordinates if currently driving
      const activeVehId = activeVehicleIdRef.current;
      vehiclesRef.current = (sharedState.vehicles ?? []).map((sv) => {
        if (activeVehId && sv.id === activeVehId) {
          const localVeh = vehiclesRef.current.find((v) => v.id === sv.id);
          if (localVeh) {
            return { ...sv, x: localVeh.x, z: localVeh.z, yaw: localVeh.yaw };
          }
        }
        return sv;
      });
      if (myPlayerWorldRef.current) {
        setGameState((prev) => mergeWorldToGameState(prev, sharedState, myPlayerWorldRef.current!));
      }
    };
    const onPlayerSync = ({
      worldId,
      playerState,
    }: {
      worldId: string;
      playerState: PlayerWorldState;
    }) => {
      if (activeWorldRef.current?.id !== worldId) return;
      myPlayerWorldRef.current = playerState;
      activeVehicleIdRef.current = playerState.vehicleId;
      setActiveVehicleId(playerState.vehicleId);
      setActiveWorld((w) => (w ? { ...w, myRole: playerState.role } : w));
      if (!playerState.houseSession && activeHouseSessionRef.current && !activeHouseSessionRef.current.isPreviewOnly) {
        setActiveHouseSession(null);
        setActivePotId(null);
        setActiveMixerId(null);
        setPlacementTool({ itemId: null, rotY: 0, deleteMode: false, movingInstanceId: null });
      }
      if (sharedWorldRef.current) {
        setGameState((prev) => mergeWorldToGameState(prev, sharedWorldRef.current!, playerState));
      }
    };
    const onPresence = ({
      worldId,
      players,
    }: {
      worldId: string;
      players: RemotePlayerPresence[];
    }) => {
      if (activeWorldRef.current?.id !== worldId) return;
      remotePlayersRef.current = players;
      setRemotePlayers(players);
    };
    const onPlayerMoved = (rp: RemotePlayerPresence) => {
      const list = remotePlayersRef.current;
      const idx = list.findIndex((p) => p.userId === rp.userId);
      if (idx >= 0) {
        list[idx] = rp;
      } else {
        list.push(rp);
      }
    };
    const onVehicleMoved = (v: {
      vehicleId: string;
      x: number;
      z: number;
      yaw: number;
      driverUserId: string;
    }) => {
      if (v.driverUserId === currentUser.id) return;
      const veh = vehiclesRef.current.find((item) => item.id === v.vehicleId);
      if (veh) {
        veh.x = v.x;
        veh.z = v.z;
        veh.yaw = v.yaw;
      }
    };
    const onToast = (payload: { text: string; tone: 'success' | 'warn' | 'info' }) => {
      if (payload.tone === 'success') soundEngine.playCash();
      else if (payload.tone === 'warn') soundEngine.playAlert();
      pushToast(payload.text, payload.tone);
    };
    const onSuspiciousPulse = (payload: { severity: number; label: string }) => {
      suspiciousPulseRef.current = {
        at: performance.now(),
        severity: payload.severity,
        label: payload.label,
      };
    };
    const onTeleport = (payload: { x: number; z: number }) => {
      teleportTargetRef.current = { x: payload.x, z: payload.z };
    };
    const onChatMessage = (entry: ChatMessageEntry) => {
      setChatMessages((prev) => [...prev.slice(-80), entry]);
    };
    const onTradeIncoming = (trade: TradeOfferPayload) => {
      soundEngine.playClick();
      setIncomingTrade(trade);
    };
    const onWorldRemoved = ({ worldId }: { worldId: string }) => {
      if (activeWorldRef.current?.id === worldId) {
        setActiveWorld(null);
        setScreen('worlds');
      }
      setLobbySnapshot((cur) => (cur?.world.id === worldId ? null : cur));
      pushToast('Die Welt wurde geschlossen oder du wurdest entfernt.', 'warn');
      refreshHubData();
    };

    socket.on('friends:refresh', onFriendsRefresh);
    socket.on('friend:request', onFriendRequest);
    socket.on('world:invite', onWorldInvite);
    socket.on('world:lobby_updated', onLobbyUpdated);
    socket.on('world:joined', onWorldJoined);
    socket.on('world:state', onWorldState);
    socket.on('world:player_sync', onPlayerSync);
    socket.on('world:presence', onPresence);
    socket.on('player:moved', onPlayerMoved);
    socket.on('vehicle:moved', onVehicleMoved);
    socket.on('world:toast', onToast);
    socket.on('world:suspicious_pulse', onSuspiciousPulse);
    socket.on('world:teleport', onTeleport);
    socket.on('chat:message', onChatMessage);
    socket.on('trade:incoming', onTradeIncoming);
    socket.on('world:kicked', onWorldRemoved);
    socket.on('world:deleted', onWorldRemoved);

    refreshHubData();

    return () => {
      socket.off('friends:refresh', onFriendsRefresh);
      socket.off('friend:request', onFriendRequest);
      socket.off('world:invite', onWorldInvite);
      socket.off('world:lobby_updated', onLobbyUpdated);
      socket.off('world:joined', onWorldJoined);
      socket.off('world:state', onWorldState);
      socket.off('world:player_sync', onPlayerSync);
      socket.off('world:presence', onPresence);
      socket.off('player:moved', onPlayerMoved);
      socket.off('vehicle:moved', onVehicleMoved);
      socket.off('world:toast', onToast);
      socket.off('world:suspicious_pulse', onSuspiciousPulse);
      socket.off('world:teleport', onTeleport);
      socket.off('chat:message', onChatMessage);
      socket.off('trade:incoming', onTradeIncoming);
      socket.off('world:kicked', onWorldRemoved);
      socket.off('world:deleted', onWorldRemoved);
    };
  }, [currentUser, pushToast, refreshHubData, refreshLobbySnapshot]);

  // Solo Mode Commit State & 1Hz Tick (kept intact for local single-player)
  const commitState = useCallback(
    (updater: (prev: GameState) => GameState) => {
      setGameState((prev) => {
        let current = updater(prev);
        for (let pass = 0; pass < 2; pass++) {
          const missionRes = evaluateMissions(current);
          current = missionRes.next;
          if (missionRes.completedNow.length > 0) {
            soundEngine.playLevelUp();
            missionRes.completedNow.forEach((m) => {
              pushToast(`Mission erfüllt: ${m.title} (+$${m.rewardCash}, +${m.rewardXp} XP)`, 'success');
            });
            window.setTimeout(() => triggerAutoSaveRef.current?.('Mission erfüllt'), 100);
          }

          const storyRes = evaluateBenzieStory(current);
          current = storyRes.next;
          if (storyRes.completedChapters.length > 0) {
            soundEngine.playLevelUp();
            storyRes.completedChapters.forEach((c) => {
              pushToast(
                `Benzie-Story ${c.title} abgeschlossen! (+$${c.rewardCash}, +${c.rewardRep} Ruf)`,
                'success'
              );
            });
            window.setTimeout(() => triggerAutoSaveRef.current?.('Story abgeschlossen'), 100);
          }

          const dqRes = evaluateDistrictQuests(current, hudDistrictRef.current);
          current = dqRes.next;

          const unlockRes = evaluateDistrictUnlocks(current);
          current = unlockRes.next;
          if (unlockRes.unlockedNow.length > 0) {
            soundEngine.playLevelUp();
            unlockRes.unlockedNow.forEach((did) => {
              pushToast(`Neues Gebiet freigeschaltet: ${DISTRICTS[did].name}!`, 'success');
            });
            window.setTimeout(() => triggerAutoSaveRef.current?.('Gebiet freigeschaltet'), 100);
          }
        }

        if (current.level > prev.level) {
          soundEngine.playLevelUp();
          pushToast(`Level ${current.level} erreicht: ${getRankTitle(current.level)}!`, 'success');
        }
        gameStateRef.current = current;
        return current;
      });
    },
    [pushToast]
  );

  // Track free district exploration whenever entering a new district
  useEffect(() => {
    if (screen !== 'playing_solo' && screen !== 'playing_multiplayer') return;
    const distId = hud.district;
    const curDq = gameStateRef.current.districtQuests?.[distId];
    if (curDq && !curDq.visited) {
      if (screen === 'playing_multiplayer') {
        multiplayerClient.sendWorldAction({ type: 'visit_district', districtId: distId });
      } else {
        commitState((prev) => evaluateDistrictQuests(prev, distId).next);
      }
      if (distId !== 'downtown' && !curDq.unlocked) {
        pushToast(
          `Gebiet erkundet: ${DISTRICTS[distId].name}. Erkundung frei – schließe die Gebietsquest ab & besiege die Benzies für Geschäfte.`,
          'info'
        );
      }
    }
  }, [commitState, hud.district, pushToast, screen]);

  // Solo-only 1Hz Simulation Loop
  useEffect(() => {
    if (screen !== 'playing_solo') return;
    let autosaveTick = 0;
    const interval = window.setInterval(() => {
      const now = Date.now();
      autosaveTick += 1;

      commitState((prev) => {
        let next = { ...prev };
        if (timeScale > 0) {
          const prevHour = next.timeOfDay;
          let newHour = prevHour + (1 / 22) * timeScale;
          if (newHour >= 24) {
            newHour -= 24;
            next.day += 1;
            const { passiveIncome, dealerIncome, territoryTribute } = getOwnedPropertyTotalIncome(next);
            const totalDaily = passiveIncome + dealerIncome + territoryTribute;
            const nextProps = { ...next.properties };
            for (const key of Object.keys(nextProps)) {
              nextProps[key] = { ...nextProps[key], launderedToday: 0 };
            }
            next.properties = nextProps;
            if (totalDaily > 0) {
              next.bank += passiveIncome;
              next.cash += dealerIncome + territoryTribute;
              next.stats = {
                ...next.stats,
                totalCashEarned: next.stats.totalCashEarned + totalDaily,
              };
              pushToast(
                `Tag ${next.day}: +$${passiveIncome} Bank, +$${dealerIncome} Dealer & +$${territoryTribute} Gebiets-Tribut`,
                'success'
              );
            }
          }
          next.timeOfDay = newHour;
        }

        if (next.activeBatches.length > 0) {
          const remaining = [];
          for (const batch of next.activeBatches) {
            const elapsed = (now - batch.startedAt) / 1000;
            if (elapsed >= batch.durationSec) {
              const addedRes = addItemToBackpack(next, batch.outputItemId, batch.outputQty);
              next = addedRes.next;
              if (addedRes.added < batch.outputQty) {
                const overflow = batch.outputQty - addedRes.added;
                const propState = next.properties[batch.propertyId];
                if (propState) {
                  next = {
                    ...next,
                    properties: {
                      ...next.properties,
                      [batch.propertyId]: {
                        ...propState,
                        storedItems: {
                          ...propState.storedItems,
                          [batch.outputItemId]:
                            (propState.storedItems[batch.outputItemId] ?? 0) + overflow,
                        },
                      },
                    },
                  };
                }
              }
              const xpRes = awardXp(next, batch.xpReward);
              next = xpRes.next;
              next.stats = { ...next.stats, batchesCrafted: next.stats.batchesCrafted + 1 };
              soundEngine.playCash();
              pushToast(`Produktion fertig: +${batch.outputQty}x ${ITEMS[batch.outputItemId]?.name}`, 'success');
            } else {
              remaining.push(batch);
            }
          }
          next.activeBatches = remaining;
        }

        if (autosaveTick % 35 === 0) {
          const totalChemists = Object.values(next.properties).reduce(
            (s, p) => s + (p.owned ? p.staffChemists : 0),
            0
          );
          if (totalChemists > 0) {
            const prodId = next.level >= 3 ? 'gold_harz' : 'gruenes_kraut';
            const res = addItemToBackpack(next, prodId, totalChemists);
            next = res.next;
            if (res.added > 0) {
              pushToast(`Deine Chemiker haben +${res.added}x ${ITEMS[prodId]?.name} geliefert.`, 'info');
            }
          }
        }

        if (next.orders.length < 3 && Math.random() < 0.14) {
          const ord = generateDynamicOrder(next);
          if (ord) {
            next.orders = [...next.orders, ord];
            pushToast(`Neue SMS-Bestellung von ${ord.npcName} ($${ord.offerTotal})`, 'info');
          }
        }

        // Simulate dynamic customer marketplace purchases & demand fluctuations
        if (autosaveTick % 10 === 0) {
          const mktRes = simulateMarketplaceTick(next, now, {
            fluctuateDemand: autosaveTick % 30 === 0,
          });
          next = mktRes.next;
          if (mktRes.salesMade.length > 0) {
            soundEngine.playCash();
            for (const sale of mktRes.salesMade) {
              pushToast(
                `Verkaufsmarkt: ${sale.quantitySold}× ${ITEMS[sale.itemId]?.name ?? sale.itemId} an ${sale.buyerName} verkauft (+$${sale.totalEarned})!`,
                'success'
              );
            }
          }
        }

        // Generate dynamic incoming customer messages with orders & price expectations
        if (autosaveTick % 16 === 0) {
          const curChats = next.customerChats ?? [];
          const openCount = curChats.filter(
            (c) => c.status === 'pending' || c.status === 'negotiating'
          ).length;
          if (openCount < 4 && Math.random() < 0.45) {
            const generated = generateCustomerOrderThread(next, now);
            if (generated) {
              next.customerChats = [generated, ...curChats].slice(0, 20);
              soundEngine.playClick();
              pushToast(
                `Neue Kunden-Nachricht von ${generated.npcName} (${generated.quantity}× ${ITEMS[generated.itemId]?.name ?? generated.itemId})`,
                'info'
              );
            }
          }
        }

        next.wantedStars = Math.min(5, Math.floor(next.heat / 20));
        return next;
      });

      playTimeTrackerRef.current += 1;

      if (autosaveTick % 120 === 0) {
        triggerAutoSaveRef.current?.('Auto-Save (2 Minuten)');
      } else if (autosaveTick % 15 === 0) {
        saveGameToStorage({
          ...gameStateRef.current,
          playTimeSec: playTimeTrackerRef.current,
        });
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [commitState, pushToast, screen, timeScale]);

  // Multiplayer Time-Of-Day smooth client interpolation (clock stays synced every second via server)
  useEffect(() => {
    if (screen !== 'playing_multiplayer') return;
    const interval = window.setInterval(() => {
      const speed =
        activeWorldRef.current?.difficulty === 'kartell'
          ? 1 / 16
          : activeWorldRef.current?.difficulty === 'schwer'
            ? 1 / 18
            : activeWorldRef.current?.difficulty === 'leicht'
              ? 1 / 25
              : 1 / 22;
      setGameState((prev) => {
        let h = prev.timeOfDay + speed;
        let d = prev.day;
        if (h >= 24) {
          h -= 24;
          d += 1;
        }
        return { ...prev, timeOfDay: h, day: d };
      });
      playTimeTrackerRef.current += 1;
    }, 1000);
    return () => window.clearInterval(interval);
  }, [screen]);

  // Periodic 2-minute auto-save in multiplayer
  useEffect(() => {
    if (screen !== 'playing_multiplayer') return;
    const interval = window.setInterval(() => {
      triggerAutoSaveRef.current?.('Multiplayer Auto-Save');
    }, 120_000);
    return () => window.clearInterval(interval);
  }, [screen]);

  const isMultiplayer = screen === 'playing_multiplayer';

  // Hybrid Gameplay Action Handlers (Multiplayer routes to authoritative Node server)
  const handleExecuteDeal = useCallback(
    (npcId: string, itemId: string, qty: number, totalOffer: number) => {
      const npc = NPC_CUSTOMERS.find((n) => n.id === npcId);
      const item = ITEMS[itemId];
      if (!npc || !item) return;
      if (!isDistrictBusinessUnlocked(gameStateRef.current, npc.district)) {
        soundEngine.playAlert();
        pushToast(getDistrictNoInfluenceMessage(npc.district), 'warn');
        return;
      }
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'execute_deal', npcId, itemId, qty, totalOffer });
        setActiveInteraction(null);
        return;
      }

      const chance = computeDealAcceptance(itemId, totalOffer / qty, npc, gameStateRef.current);
      if (Math.random() * 100 <= chance) {
        soundEngine.playCash();
        commitState((prev) => {
          let next = removeItemFromBackpack(prev, itemId, qty);
          const sealRank = next.upgrades['verpackung'] ?? 0;
          const heatAdd = Math.max(2, Math.round(item.heatImpact * qty * (1 - sealRank * 0.22)));
          const newHeat = Math.min(100, next.heat + heatAdd);
          next = {
            ...next,
            cash: next.cash + totalOffer,
            heat: newHeat,
            wantedStars: Math.min(5, Math.floor(newHeat / 20)),
            npcLoyalty: { ...next.npcLoyalty, [npcId]: Math.min(100, (next.npcLoyalty[npcId] ?? npc.loyalty) + 4) },
            stats: {
              ...next.stats,
              dealsCompleted: next.stats.dealsCompleted + 1,
              totalCashEarned: next.stats.totalCashEarned + totalOffer,
            },
          };
          const xpRes = awardXp(next, 24 * qty);
          const shifted = shiftDistrictInfluence(xpRes.next, npc.district, 'player', 6 * qty);
          if (shifted.newDominant === 'player') {
            pushToast(`Gebiet übernommen: Dein Syndikat kontrolliert ${DISTRICTS[npc.district].name}!`, 'success');
          }
          return shifted.next;
        });
        pushToast(`Deal mit ${npc.name} abgeschlossen: +$${totalOffer}`, 'success');
        suspiciousPulseRef.current = {
          at: performance.now(),
          severity: 26,
          label: 'Polizei hat deinen Straßendeal beobachtet!',
        };
        window.setTimeout(() => triggerAutoSaveRef.current?.('Deal abgeschlossen'), 100);
        setActiveInteraction(null);
      } else {
        soundEngine.playAlert();
        commitState((prev) => {
          const newHeat = Math.min(100, prev.heat + 22);
          return {
            ...prev,
            heat: newHeat,
            wantedStars: Math.min(5, Math.floor(newHeat / 20)),
            npcLoyalty: { ...prev.npcLoyalty, [npcId]: Math.max(0, (prev.npcLoyalty[npcId] ?? npc.loyalty) - 6) },
          };
        });
        suspiciousPulseRef.current = {
          at: performance.now(),
          severity: 30,
          label: 'Gescheiterter Deal — Streife nimmt Verfolgung auf!',
        };
        pushToast(`${npc.name} hat den Preis abgelehnt! Polizei alarmiert (+Heat).`, 'warn');
        setActiveInteraction(null);
      }
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleBuyWholesale = useCallback(
    (itemId: string, qty: number, surcharge: number, supplierId?: string) => {
      if (supplierId) {
        const sup = SUPPLIERS.find((s) => s.id === supplierId);
        if (sup && !isDistrictBusinessUnlocked(gameStateRef.current, sup.district)) {
          soundEngine.playAlert();
          pushToast(getDistrictNoInfluenceMessage(sup.district), 'warn');
          return;
        }
      }
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'buy_wholesale', itemId, qty, surcharge, supplierId });
        return;
      }
      const item = ITEMS[itemId];
      if (!item) return;
      if (item.category === 'product') {
        soundEngine.playAlert();
        pushToast('Verkaufbare Ware kann nur selbst angebaut und geerntet werden!', 'warn');
        return;
      }
      if (isIllegalDealerSeed(itemId)) {
        const sup = supplierId ? SUPPLIERS.find((s) => s.id === supplierId) : undefined;
        if (!sup || surcharge > 0 || !sup.itemIds.includes(itemId)) {
          soundEngine.playAlert();
          pushToast('Samen sind ausschließlich beim illegalen Händler erhältlich!', 'warn');
          return;
        }
      }
      const totalCost = Math.round(item.buyPrice * (1 + surcharge)) * qty;
      const prev = gameStateRef.current;
      if (prev.cash < totalCost) {
        pushToast('Nicht genug Bargeld!', 'warn');
        return;
      }
      const space = getBackpackCapacity(prev) - getBackpackCount(prev.backpack);
      if (space < qty) {
        pushToast('Rucksack ist voll!', 'warn');
        return;
      }
      soundEngine.playCash();
      commitState((cur) => {
        const res = addItemToBackpack(cur, itemId, qty);
        return {
          ...res.next,
          cash: res.next.cash - totalCost,
          stats: { ...res.next.stats, rawBought: res.next.stats.rawBought + (item.category === 'raw' ? qty : 0) },
        };
      });
      pushToast(`Gekauft: ${qty}x ${item.name} (-$${totalCost})`, 'info');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Großhandel-Kauf'), 100);
      if (surcharge === 0 && item.category === 'raw') {
        suspiciousPulseRef.current = {
          at: performance.now(),
          severity: 22,
          label: 'Verdächtiger Rohstoff-Handel von Streife gesichtet!',
        };
      }
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleBuyProperty = useCallback(
    (propertyId: string) => {
      const prop = PROPERTIES.find((p) => p.id === propertyId);
      if (!prop) return;
      if (!isDistrictBusinessUnlocked(gameStateRef.current, prop.district)) {
        soundEngine.playAlert();
        pushToast(getDistrictNoInfluenceMessage(prop.district), 'warn');
        return;
      }
      if (isMultiplayer) {
        soundEngine.playLevelUp();
        multiplayerClient.sendWorldAction({ type: 'buy_property', propertyId });
        return;
      }
      const cur = gameStateRef.current;
      if (cur.properties[propertyId]?.owned || cur.bank < prop.price || cur.level < prop.minLevel) return;
      soundEngine.playLevelUp();
      commitState((prev) => {
        const xpRes = awardXp(
          {
            ...prev,
            bank: prev.bank - prop.price,
            properties: { ...prev.properties, [propertyId]: { ...prev.properties[propertyId], owned: true } },
          },
          120
        );
        return shiftDistrictInfluence(xpRes.next, prop.district, 'player', 14).next;
      });
      pushToast(`Geschäft erworben: ${prop.name}!`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Geschäft erworben'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleStartCraft = useCallback(
    (propertyId: string, recipeId: string) => {
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({ type: 'start_craft', propertyId, recipeId });
        return;
      }
      const rec = RECIPES.find((r) => r.id === recipeId);
      const prop = PROPERTIES.find((p) => p.id === propertyId);
      if (!rec || !prop) return;
      const cur = gameStateRef.current;
      if ((cur.backpack[rec.inputItemId] ?? 0) < rec.inputQty) return;
      if (rec.secondaryItemId && (cur.backpack[rec.secondaryItemId] ?? 0) < (rec.secondaryQty ?? 1)) return;
      if (cur.activeBatches.filter((b) => b.propertyId === propertyId).length >= prop.workbenches) return;

      soundEngine.playClick();
      const speedRank = cur.upgrades['labor_speed'] ?? 0;
      const durationSec = Math.max(3, Math.round(rec.durationSec * Math.pow(0.8, speedRank)));
      commitState((prev) => {
        let next = removeItemFromBackpack(prev, rec.inputItemId, rec.inputQty);
        if (rec.secondaryItemId) next = removeItemFromBackpack(next, rec.secondaryItemId, rec.secondaryQty ?? 1);
        return {
          ...next,
          activeBatches: [
            ...next.activeBatches,
            {
              id: `batch_${Date.now()}_${Math.random()}`,
              recipeId: rec.id,
              propertyId,
              startedAt: Date.now(),
              durationSec,
              outputItemId: rec.outputItemId,
              outputQty: rec.outputQty,
              xpReward: rec.xpReward,
            },
          ],
        };
      });
      pushToast(`Verarbeitung gestartet: ${rec.name} (${durationSec}s)`, 'info');
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleTransferItem = useCallback(
    (propertyId: string, itemId: string, qty: number, toStorage: boolean) => {
      soundEngine.playClick();
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'transfer_item', propertyId, itemId, qty, toStorage });
        return;
      }
      commitState((prev) => {
        const propState = prev.properties[propertyId];
        if (!propState?.owned) return prev;
        if (toStorage) {
          if ((prev.backpack[itemId] ?? 0) < qty) return prev;
          const next = removeItemFromBackpack(prev, itemId, qty);
          return {
            ...next,
            properties: {
              ...next.properties,
              [propertyId]: {
                ...propState,
                storedItems: { ...propState.storedItems, [itemId]: (propState.storedItems[itemId] ?? 0) + qty },
              },
            },
          };
        }
        const inStore = propState.storedItems[itemId] ?? 0;
        if (inStore < qty) return prev;
        const res = addItemToBackpack(prev, itemId, qty);
        if (res.added === 0) return prev;
        const nextStore = { ...propState.storedItems };
        if (inStore - res.added <= 0) delete nextStore[itemId];
        else nextStore[itemId] = inStore - res.added;
        return {
          ...res.next,
          properties: { ...res.next.properties, [propertyId]: { ...propState, storedItems: nextStore } },
        };
      });
    },
    [commitState, isMultiplayer]
  );

  const handleHireStaff = useCallback(
    (propertyId: string, role: 'dealer' | 'chemist') => {
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'hire_staff', propertyId, role });
        return;
      }
      const cost = role === 'dealer' ? 650 : 850;
      const prop = PROPERTIES.find((p) => p.id === propertyId);
      if (!prop) return;
      const cur = gameStateRef.current;
      const ps = cur.properties[propertyId];
      if (!ps?.owned || cur.bank < cost || ps.staffDealers + ps.staffChemists >= prop.maxStaff) return;
      soundEngine.playCash();
      commitState((prev) => ({
        ...prev,
        bank: prev.bank - cost,
        properties: {
          ...prev.properties,
          [propertyId]: {
            ...prev.properties[propertyId],
            staffDealers: prev.properties[propertyId].staffDealers + (role === 'dealer' ? 1 : 0),
            staffChemists: prev.properties[propertyId].staffChemists + (role === 'chemist' ? 1 : 0),
          },
        },
      }));
      pushToast(`${role === 'dealer' ? 'Dealer' : 'Chemiker'} für ${prop.name} eingestellt!`, 'success');
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleLaunderCash = useCallback(
    (propertyId: string, amount: number) => {
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'launder_cash', propertyId, amount });
        return;
      }
      const prop = PROPERTIES.find((p) => p.id === propertyId);
      if (!prop || amount <= 0) return;
      const cur = gameStateRef.current;
      const ps = cur.properties[propertyId];
      if (!ps?.owned || cur.cash < amount || ps.launderedToday + amount > prop.dailyLaunderCap) return;
      const cleanBank = Math.round(amount * 0.95);
      soundEngine.playCash();
      commitState((prev) => ({
        ...prev,
        cash: prev.cash - amount,
        bank: prev.bank + cleanBank,
        properties: {
          ...prev.properties,
          [propertyId]: { ...prev.properties[propertyId], launderedToday: prev.properties[propertyId].launderedToday + amount },
        },
        stats: { ...prev.stats, totalLaundered: prev.stats.totalLaundered + amount },
      }));
      pushToast(`$${amount} gewaschen → +$${cleanBank} aufs Bankkonto`, 'success');
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleAtmTransfer = useCallback(
    (amount: number, toBank: boolean) => {
      if (amount <= 0) return;
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'atm_transfer', amount, toBank });
        return;
      }
      const cur = gameStateRef.current;
      if (toBank && cur.cash < amount) return;
      if (!toBank && cur.bank < amount) return;
      soundEngine.playCash();
      commitState((prev) =>
        toBank
          ? { ...prev, cash: prev.cash - amount, bank: prev.bank + Math.round(amount * 0.9) }
          : { ...prev, bank: prev.bank - amount, cash: prev.cash + amount }
      );
      pushToast(toBank ? `$${amount} eingezahlt` : `$${amount} abgehoben`, 'info');
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleDeliverOrder = useCallback(
    (orderId: string) => {
      const cur = gameStateRef.current;
      const ord = cur.orders.find((o) => o.id === orderId);
      if (!ord) {
        pushToast('Dieser Auftrag wurde bereits ausgeliefert.', 'info');
        setActiveInteraction(null);
        return;
      }
      if (!isDistrictBusinessUnlocked(cur, ord.district)) {
        soundEngine.playAlert();
        pushToast(getDistrictNoInfluenceMessage(ord.district), 'warn');
        return;
      }
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'deliver_order', orderId });
        setActiveInteraction(null);
        return;
      }
      if ((cur.backpack[ord.itemId] ?? 0) < ord.quantity) {
        soundEngine.playAlert();
        pushToast(`Du benötigst ${ord.quantity}× ${ITEMS[ord.itemId]?.name ?? ord.itemId}.`, 'warn');
        return;
      }
      soundEngine.playCash();
      commitState((prev) => completeOrderDelivery(prev, orderId, Date.now()).next);
      pushToast(`Auftrag für ${ord.npcName} geliefert: +$${ord.offerTotal}!`, 'success');
      suspiciousPulseRef.current = { at: performance.now(), severity: 28, label: 'Polizei hat die Übergabe beobachtet!' };
      window.setTimeout(() => triggerAutoSaveRef.current?.('Auftrag geliefert'), 100);
      setActiveInteraction(null);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleRespondCustomerChat = useCallback(
    (
      threadId: string,
      action: 'accept' | 'counter' | 'decline',
      proposedTotal?: number,
      proposedHour?: number
    ) => {
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({
          type: 'respond_customer_chat',
          threadId,
          action,
          proposedTotal,
          proposedHour,
        });
        return;
      }
      const res = negotiateCustomerThread(
        gameStateRef.current,
        threadId,
        { action, proposedTotal, proposedHour },
        Date.now()
      );
      if (!res.ok) {
        soundEngine.playAlert();
        pushToast(res.feedback, 'warn');
        return;
      }
      if (res.outcome === 'accepted') soundEngine.playCash();
      else if (res.outcome === 'failed') soundEngine.playAlert();
      else soundEngine.playClick();
      commitState((prev) =>
        negotiateCustomerThread(prev, threadId, { action, proposedTotal, proposedHour }, Date.now()).next
      );
      pushToast(
        res.feedback,
        res.outcome === 'accepted' ? 'success' : res.outcome === 'failed' ? 'warn' : 'info'
      );
      if (res.outcome === 'accepted') {
        window.setTimeout(() => triggerAutoSaveRef.current?.('Kundenauftrag angenommen'), 100);
      }
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleMarkCustomerChatsRead = useCallback(
    (threadId?: string) => {
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'mark_customer_chats_read', threadId });
        return;
      }
      commitState((prev) => markCustomerThreadsRead(prev, threadId));
    },
    [commitState, isMultiplayer]
  );

  const handleCreateMarketListing = useCallback(
    (itemId: string, quantity: number, unitPrice: number) => {
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({
          type: 'create_market_listing',
          itemId,
          quantity,
          unitPrice,
        });
        return;
      }
      const res = createMarketListing(gameStateRef.current, itemId, quantity, unitPrice, Date.now());
      if (!res.ok) {
        soundEngine.playAlert();
        pushToast(res.error ?? 'Angebot konnte nicht erstellt werden.', 'warn');
        return;
      }
      soundEngine.playClick();
      commitState((prev) => createMarketListing(prev, itemId, quantity, unitPrice, Date.now()).next);
      pushToast(
        `Im Verkaufsmarkt eingestellt: ${quantity}× ${ITEMS[itemId]?.name ?? itemId} für $${unitPrice}/Stk.`,
        'success'
      );
      window.setTimeout(() => triggerAutoSaveRef.current?.('Angebot erstellt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleUpdateMarketListing = useCallback(
    (listingId: string, remainingQuantity: number, unitPrice: number) => {
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({
          type: 'update_market_listing',
          listingId,
          remainingQuantity,
          unitPrice,
        });
        return;
      }
      const res = updateMarketListing(
        gameStateRef.current,
        listingId,
        remainingQuantity,
        unitPrice,
        Date.now()
      );
      if (!res.ok) {
        soundEngine.playAlert();
        pushToast(res.error ?? 'Angebot konnte nicht aktualisiert werden.', 'warn');
        return;
      }
      soundEngine.playClick();
      commitState(
        (prev) => updateMarketListing(prev, listingId, remainingQuantity, unitPrice, Date.now()).next
      );
      pushToast('Marktangebot aktualisiert.', 'info');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Angebot bearbeitet'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleCancelMarketListing = useCallback(
    (listingId: string) => {
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({ type: 'cancel_market_listing', listingId });
        return;
      }
      const res = cancelMarketListing(gameStateRef.current, listingId, Date.now());
      if (!res.ok) {
        soundEngine.playAlert();
        pushToast(res.error ?? 'Angebot konnte nicht zurückgezogen werden.', 'warn');
        return;
      }
      soundEngine.playClick();
      commitState((prev) => cancelMarketListing(prev, listingId, Date.now()).next);
      pushToast('Angebot zurückgezogen — Restware wieder im Rucksack.', 'info');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Angebot zurückgezogen'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleBuyUpgrade = useCallback(
    (upgradeId: string) => {
      if (isMultiplayer) {
        soundEngine.playLevelUp();
        multiplayerClient.sendWorldAction({ type: 'buy_upgrade', upgradeId });
        return;
      }
      const upg = UPGRADES.find((u) => u.id === upgradeId);
      if (!upg) return;
      const cur = gameStateRef.current;
      const rank = cur.upgrades[upgradeId] ?? 0;
      const price = Math.round(upg.price * Math.pow(1.45, rank));
      if (rank >= upg.maxRank || cur.level < upg.minLevel || cur.bank < price) return;
      soundEngine.playLevelUp();
      commitState((prev) => ({
        ...prev,
        bank: prev.bank - price,
        upgrades: { ...prev.upgrades, [upgradeId]: rank + 1 },
      }));
      pushToast(`Upgrade installiert: ${upg.name} (Stufe ${rank + 1})`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Upgrade installiert'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleCartelAction = useCallback(
    (npcId: string, action: 'talk' | 'tribute' | 'deliver_pack') => {
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({ type: 'cartel_action', npcId, action });
        return;
      }
      const npc = CARTEL_NPCS.find((c) => c.id === npcId);
      if (!npc) return;
      if (action === 'talk') {
        soundEngine.playClick();
        commitState((prev) => {
          const nextRep = Math.min(100, prev.benzieRep + (prev.stats.talkedToBenzie ? 4 : 8));
          return {
            ...prev,
            benzieRep: nextRep,
            factionRelations: { ...prev.factionRelations, benzie: nextRep },
            stats: { ...prev.stats, talkedToBenzie: true },
          };
        });
        pushToast(`Gespräch mit ${npc.name}: Benzie-Ruf gestiegen!`, 'info');
      } else if (action === 'tribute') {
        if (gameStateRef.current.cash < 300) {
          pushToast('Nicht genug Bargeld ($300 benötigt).', 'warn');
          return;
        }
        soundEngine.playCash();
        commitState((prev) => {
          const nextRep = Math.min(100, prev.benzieRep + 12);
          let next: GameState = {
            ...prev,
            cash: prev.cash - 300,
            benzieRep: nextRep,
            factionRelations: {
              ...prev.factionRelations,
              benzie: nextRep,
              westside_crew: Math.max(-100, (prev.factionRelations.westside_crew ?? 0) - 4),
            },
            stats: { ...prev.stats, cartelTasksCompleted: prev.stats.cartelTasksCompleted + 1 },
          };
          next = shiftDistrictInfluence(next, npc.district, 'benzie', 8).next;
          return awardXp(next, 35).next;
        });
        pushToast(`Tribut an ${npc.name} gezahlt (+12 Benzie-Ruf).`, 'success');
      } else {
        const firstProd = Object.entries(gameStateRef.current.backpack).find(
          ([id, qty]) => qty > 0 && ITEMS[id]?.category === 'product'
        );
        if (!firstProd) return;
        const [itemId] = firstProd;
        const payout = Math.round((ITEMS[itemId]?.baseStreetPrice ?? 80) * 2.2);
        soundEngine.playCash();
        commitState((prev) => {
          let next = removeItemFromBackpack(prev, itemId, 1);
          const nextRep = Math.min(100, next.benzieRep + 18);
          next = {
            ...next,
            cash: next.cash + payout,
            benzieRep: nextRep,
            factionRelations: { ...next.factionRelations, benzie: nextRep },
            stats: { ...next.stats, totalCashEarned: next.stats.totalCashEarned + payout, cartelTasksCompleted: next.stats.cartelTasksCompleted + 1 },
          };
          next = shiftDistrictInfluence(next, npc.district, 'benzie', 10).next;
          return awardXp(next, 60).next;
        });
        pushToast(`Kartell-Paket an ${npc.name} geliefert: +$${payout} & +18 Ruf!`, 'success');
      }
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleTerritoryCampaign = useCallback(
    (districtId: DistrictId, mode: 'player' | 'benzie') => {
      if (!isDistrictBusinessUnlocked(gameStateRef.current, districtId)) {
        soundEngine.playAlert();
        pushToast(getDistrictNoInfluenceMessage(districtId), 'warn');
        return;
      }
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'territory_campaign', districtId, mode });
        return;
      }
      const cost = mode === 'player' ? 450 : 300;
      if (gameStateRef.current.cash < cost) {
        pushToast(`Nicht genug Bargeld ($${cost} benötigt).`, 'warn');
        return;
      }
      soundEngine.playCash();
      commitState((prev) => {
        let next: GameState = { ...prev, cash: prev.cash - cost };
        if (mode === 'benzie') {
          const nextRep = Math.min(100, next.benzieRep + 8);
          next = { ...next, benzieRep: nextRep, factionRelations: { ...next.factionRelations, benzie: nextRep } };
        } else {
          next = { ...next, factionRelations: { ...next.factionRelations, westside_crew: Math.max(-100, (next.factionRelations.westside_crew ?? 0) - 5) } };
        }
        const shifted = shiftDistrictInfluence(next, districtId, mode, mode === 'player' ? 18 : 15);
        if (shifted.newDominant) {
          pushToast(`${DISTRICTS[districtId].name} wird jetzt von ${FACTIONS[shifted.newDominant].name} kontrolliert!`, 'success');
        }
        return awardXp(shifted.next, 45).next;
      });
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleStartDistrictQuest = useCallback(
    (districtId: DistrictId) => {
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({ type: 'start_district_quest', districtId });
        return;
      }
      const res = startDistrictQuest(gameStateRef.current, districtId);
      if (!res.ok) {
        pushToast(res.error ?? 'Gebietsquest konnte nicht gestartet werden.', 'warn');
        return;
      }
      soundEngine.playLevelUp();
      commitState(() => res.next);
      pushToast(`Gebietsquest in ${DISTRICTS[districtId].name} gestartet!`, 'info');
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleDefeatDistrictBenzie = useCallback(
    (districtId: DistrictId) => {
      if (isMultiplayer) {
        soundEngine.playLevelUp();
        multiplayerClient.sendWorldAction({ type: 'defeat_district_benzie', districtId });
        return;
      }
      const res = defeatDistrictBenzie(gameStateRef.current, districtId);
      if (!res.ok) {
        pushToast(res.error ?? 'Benzie-Boss konnte noch nicht besiegt werden.', 'warn');
        return;
      }
      soundEngine.playLevelUp();
      soundEngine.playCash();
      commitState(() => res.next);
      pushToast(
        `Benzies in ${DISTRICTS[districtId].name} besiegt! Dealen & Geschäfte freigeschaltet!`,
        'success'
      );
      window.setTimeout(() => triggerAutoSaveRef.current?.('Benzie besiegt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleBlockedByDistrict = useCallback((_districtId: DistrictId) => {}, []);

  // ==========================================
  // UNIFIED PERSISTENT SAVE & SLOTS HANDLERS
  // ==========================================
  const buildCurrentSnapshot = useCallback((): GameState => {
    return {
      ...gameStateRef.current,
      playerPosition: {
        x: hud.playerX,
        y: 0,
        z: hud.playerZ,
        yaw: hud.playerYaw,
        district: hudDistrictRef.current,
      },
      playerName: currentUser?.displayName || 'Spieler',
      playTimeSec: playTimeTrackerRef.current,
      activeSlotIndex,
      slotName: activeSlotName,
      lastSavedAt: Date.now(),
    };
  }, [activeSlotIndex, activeSlotName, currentUser?.displayName, hud.playerX, hud.playerYaw, hud.playerZ]);

  const handleManualSave = useCallback(async () => {
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    setSaveStatus('saving');

    try {
      const now = Date.now();
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'manual_save' });
        setLastSavedAt(now);
        setSaveStatus('saved');
        soundEngine.playCash();
        pushToast('Spielstand dauerhaft auf dem Server gespeichert!', 'success');
        setTimeout(() => {
          setSaveStatus('idle');
          isSavingRef.current = false;
        }, 2200);
        return;
      }

      const snapshot = buildCurrentSnapshot();
      const res = await saveSlot(activeSlotIndex, snapshot, activeSlotName);
      if (res.ok) {
        gameStateRef.current = snapshot;
        setGameState(snapshot);
        setLastSavedAt(res.meta.updatedAt);
        setSaveStatus('saved');
        soundEngine.playCash();
        pushToast(`Spielstand gespeichert (${res.meta.name})!`, 'success');
        setTimeout(() => {
          setSaveStatus('idle');
          isSavingRef.current = false;
        }, 2200);
      } else {
        setSaveStatus('error');
        pushToast('Speichern fehlgeschlagen – bitte erneut versuchen', 'warn');
        setTimeout(() => {
          setSaveStatus('idle');
          isSavingRef.current = false;
        }, 2600);
      }
    } catch {
      setSaveStatus('error');
      pushToast('Speichern fehlgeschlagen – bitte erneut versuchen', 'warn');
      setTimeout(() => {
        setSaveStatus('idle');
        isSavingRef.current = false;
      }, 2600);
    }
  }, [activeSlotIndex, activeSlotName, buildCurrentSnapshot, isMultiplayer, pushToast]);

  const triggerAutoSave = useCallback(
    async (_reason?: string) => {
      if (isSavingRef.current) return;
      const now = Date.now();
      try {
        if (isMultiplayer) {
          multiplayerClient.sendWorldAction({ type: 'manual_save' });
          setLastSavedAt(now);
          return;
        }
        const snapshot = buildCurrentSnapshot();
        const res = await saveSlot(activeSlotIndex, snapshot, activeSlotName);
        if (res.ok) {
          setLastSavedAt(res.meta.updatedAt);
        }
      } catch {
        // Ignore background auto-save network errors
      }
    },
    [activeSlotIndex, activeSlotName, buildCurrentSnapshot, isMultiplayer]
  );

  useEffect(() => {
    triggerAutoSaveRef.current = triggerAutoSave;
  }, [triggerAutoSave]);

  const handleLoadSlotState = useCallback(
    (loadedState: GameState, slotIndex: number) => {
      setActiveHouseSession(null);
      setActiveHouseModalId(null);
      setActiveShopModalId(null);
      setActivePotId(null);
      setActiveMixerId(null);
      setTabletOpen(false);
      setActiveInteraction(null);

      gameStateRef.current = loadedState;
      setGameState(loadedState);
      setActiveSlotIndexState(slotIndex);
      setActiveSlotIndex(slotIndex);
      setActiveSlotName(loadedState.slotName || `Speicherplatz ${slotIndex}`);
      setLastSavedAt(loadedState.lastSavedAt || Date.now());
      playTimeTrackerRef.current = loadedState.playTimeSec || 0;

      if (loadedState.playerPosition) {
        teleportTargetRef.current = {
          x: loadedState.playerPosition.x,
          z: loadedState.playerPosition.z,
        };
      }
    },
    []
  );

  // ==========================================
  // HOUSE OWNERSHIP, INTERIOR & FURNISHING HANDLERS
  // ==========================================
  const handleBuyShopItem = useCallback(
    (shopId: string, itemId: string, quantity: number) => {
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'buy_shop_item', shopId, itemId, quantity });
        return;
      }
      const shop = SHOP_BY_ID[shopId];
      const item = shop?.items.find((i) => i.id === itemId);
      if (!shop || !item) return;
      if (isIllegalDealerSeed(itemId) || ITEMS[itemId]?.category === 'product') {
        soundEngine.playAlert();
        pushToast('Samen und verkaufbare Früchte gibt es nicht im normalen Shop!', 'warn');
        return;
      }
      const totalCost = item.price * quantity;
      const cur = gameStateRef.current;
      const totalFunds = cur.bank + cur.cash;
      if (totalFunds < totalCost) {
        soundEngine.playAlert();
        pushToast('Nicht genug Geld (Bank + Bargeld)!', 'warn');
        return;
      }
      const space = getBackpackCapacity(cur) - getBackpackCount(cur.backpack);
      if (space < quantity) {
        pushToast('Rucksack ist voll!', 'warn');
        return;
      }
      soundEngine.playCash();
      commitState((prev) => {
        let nextBank = prev.bank;
        let nextCash = prev.cash;
        let rem = totalCost;
        if (nextBank >= rem) nextBank -= rem;
        else {
          rem -= nextBank;
          nextBank = 0;
          nextCash = Math.max(0, nextCash - rem);
        }
        const added = addItemToBackpack({ ...prev, bank: nextBank, cash: nextCash }, itemId, quantity);
        return added.next;
      });
      pushToast(`Gekauft: ${quantity}x ${item.name} (-$${totalCost.toLocaleString('de-DE')})`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Shop-Einkauf'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  // Sync Solo owned vehicles into vehiclesRef so GameWorldCanvas renders & drives them seamlessly
  useEffect(() => {
    if (isMultiplayer) return;
    const owned = gameState.ownedVehicles ?? [];
    const activeVehId = activeVehicleIdRef.current;
    vehiclesRef.current = owned
      .filter((v) => v.isSpawned)
      .map((v) => {
        const stats = resolveVehicleStats(v.model);
        const existing = vehiclesRef.current.find((ev) => ev.id === v.id);
        return {
          id: v.id,
          catalogId: v.catalogId,
          name: v.name,
          model: v.model,
          color: v.color,
          x: activeVehId === v.id && existing ? existing.x : v.posX,
          z: activeVehId === v.id && existing ? existing.z : v.posZ,
          yaw: activeVehId === v.id && existing ? existing.yaw : v.yaw,
          driverUserId: activeVehId === v.id ? 'local' : null,
          driverName: activeVehId === v.id ? 'Du' : null,
          ownerUserId: 'local',
          ownerName: 'Du',
          condition: v.condition,
          plate: v.plate,
          keyCode: v.keyCode,
          isSpawned: true,
          topSpeed: stats.topSpeed,
          acceleration: stats.acceleration,
          handling: stats.handling,
          permissions: v.permissions,
          purchasedAt: v.purchasedAt,
        };
      });
  }, [gameState.ownedVehicles, isMultiplayer]);

  const handleBuyVehicle = useCallback(
    (catalogId: string, color: string, requestId: string) => {
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'buy_vehicle', catalogId, color, requestId });
        return;
      }
      if (soloProcessedBuyIdsRef.current.has(requestId)) return;
      const cat = VEHICLE_CATALOG_BY_ID[catalogId];
      if (!cat) return;
      const safeColor = isValidPaintHex(catalogId, color) ? color : cat.defaultColor;
      const cur = gameStateRef.current;
      if (cur.bank + cur.cash < cat.price) {
        soundEngine.playAlert();
        pushToast(`Nicht genug Geld ($${cat.price.toLocaleString('de-DE')} benötigt).`, 'warn');
        return;
      }
      soloProcessedBuyIdsRef.current.add(requestId);
      const pad = findAvailableSpawnPad(vehiclesRef.current);
      const vid = `veh_solo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newVeh: OwnedVehicleRecord = {
        id: vid,
        catalogId: cat.id,
        name: cat.name,
        model: cat.model,
        ownerUserId: 'local',
        ownerName: 'Du',
        color: safeColor,
        condition: 100,
        plate: formatLicensePlate(vid),
        keyCode: generateKeyCode(vid),
        isSpawned: true,
        posX: pad.x,
        posZ: pad.z,
        yaw: pad.yaw,
        purchasedAt: Date.now(),
        permissions: [],
      };
      commitState((prev) => {
        let nextBank = prev.bank;
        let nextCash = prev.cash;
        let rem = cat.price;
        if (nextBank >= rem) nextBank -= rem;
        else {
          rem -= nextBank;
          nextBank = 0;
          nextCash = Math.max(0, nextCash - rem);
        }
        return awardXp(
          {
            ...prev,
            bank: nextBank,
            cash: nextCash,
            ownedVehicles: [newVeh, ...(prev.ownedVehicles ?? [])],
          },
          60
        ).next;
      });
      pushToast(`${cat.name} gekauft! Kennzeichen ${newVeh.plate} · Schlüssel ${newVeh.keyCode}`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Fahrzeugkauf'), 120);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleSpawnVehicle = useCallback(
    (vehicleId: string) => {
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'spawn_vehicle', vehicleId });
        return;
      }
      const pad = findAvailableSpawnPad(vehiclesRef.current.filter((v) => v.id !== vehicleId));
      commitState((prev) => ({
        ...prev,
        ownedVehicles: (prev.ownedVehicles ?? []).map((v) =>
          v.id === vehicleId ? { ...v, isSpawned: true, posX: pad.x, posZ: pad.z, yaw: pad.yaw } : v
        ),
      }));
      pushToast('Fahrzeug vor dem Apex Autohaus bereitgestellt!', 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Fahrzeug gespawnt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleStoreVehicle = useCallback(
    (vehicleId: string) => {
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'store_vehicle', vehicleId });
        return;
      }
      if (activeVehicleIdRef.current === vehicleId) {
        activeVehicleIdRef.current = null;
        setActiveVehicleId(null);
      }
      commitState((prev) => ({
        ...prev,
        ownedVehicles: (prev.ownedVehicles ?? []).map((v) =>
          v.id === vehicleId ? { ...v, isSpawned: false } : v
        ),
      }));
      pushToast('Fahrzeug sicher in deiner Garage eingelagert.', 'info');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Fahrzeug eingelagert'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handlePaintVehicle = useCallback(
    (vehicleId: string, color: string) => {
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'paint_vehicle', vehicleId, color });
        return;
      }
      commitState((prev) => ({
        ...prev,
        ownedVehicles: (prev.ownedVehicles ?? []).map((v) =>
          v.id === vehicleId && isValidPaintHex(v.catalogId, color) ? { ...v, color } : v
        ),
      }));
      pushToast('Fahrzeuglackierung geändert!', 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Fahrzeug lackiert'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleSellVehicle = useCallback(
    (vehicleId: string) => {
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'sell_vehicle', vehicleId });
        return;
      }
      const cur = gameStateRef.current;
      const target = (cur.ownedVehicles ?? []).find((v) => v.id === vehicleId);
      if (!target) return;
      if (activeVehicleIdRef.current === vehicleId) {
        activeVehicleIdRef.current = null;
        setActiveVehicleId(null);
      }
      const payout = calculateResalePrice(target.catalogId, target.condition);
      commitState((prev) => ({
        ...prev,
        bank: prev.bank + payout,
        ownedVehicles: (prev.ownedVehicles ?? []).filter((v) => v.id !== vehicleId),
      }));
      pushToast(`${target.name} verkauft (+$${payout.toLocaleString('de-DE')}).`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Fahrzeug verkauft'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleGrantVehicleKey = useCallback(
    (vehicleId: string, granteeUserId: string, durationMs: number | null) => {
      if (!isMultiplayer) {
        pushToast('Schlüssel-Freigabe ist im Multiplayer-Modus verfügbar.', 'info');
        return;
      }
      multiplayerClient.sendWorldAction({
        type: 'grant_vehicle_key',
        vehicleId,
        granteeUserId,
        durationMs,
      });
    },
    [isMultiplayer, pushToast]
  );

  const handleRevokeVehicleKey = useCallback(
    (vehicleId: string, granteeUserId: string) => {
      if (!isMultiplayer) return;
      multiplayerClient.sendWorldAction({ type: 'revoke_vehicle_key', vehicleId, granteeUserId });
    },
    [isMultiplayer]
  );

  const handleBuyHouse = useCallback(
    (houseId: string) => {
      const house = HOUSE_BY_ID[houseId];
      if (!house) return;
      const cur = gameStateRef.current;
      if (house.isStarterHouse || cur.houses?.[houseId]?.owned) {
        pushToast('Dieses Haus gehört dir bereits.', 'info');
        return;
      }
      if (!isDistrictBusinessUnlocked(cur, house.district)) {
        soundEngine.playAlert();
        pushToast(getDistrictNoInfluenceMessage(house.district), 'warn');
        return;
      }
      if (cur.level < house.minLevel) {
        pushToast(`Benötigt mindestens Level ${house.minLevel}.`, 'warn');
        return;
      }
      if (cur.bank + cur.cash < house.price) {
        soundEngine.playAlert();
        pushToast(`Nicht genug Geld ($${house.price.toLocaleString('de-DE')} benötigt).`, 'warn');
        return;
      }
      if (isMultiplayer) {
        soundEngine.playLevelUp();
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({ type: 'buy_house', houseId });
        return;
      }
      soundEngine.playLevelUp();
      soundEngine.playCash();
      commitState((prev) => {
        let nextBank = prev.bank;
        let nextCash = prev.cash;
        let rem = house.price;
        if (nextBank >= rem) nextBank -= rem;
        else {
          rem -= nextBank;
          nextBank = 0;
          nextCash = Math.max(0, nextCash - rem);
        }
        const houses = { ...(prev.houses ?? createInitialPlayerHouses()) };
        const existing = houses[houseId] ?? {
          houseId,
          owned: false,
          furniture: [],
          allowedVisitors: [],
          isPublicToWorld: false,
        };
        houses[houseId] = { ...existing, owned: true, purchasedAt: Date.now() };
        const xpRes = awardXp({ ...prev, bank: nextBank, cash: nextCash, houses }, 150);
        return shiftDistrictInfluence(xpRes.next, house.district, 'player', 12).next;
      });
      pushToast(`Haus gekauft: ${house.name}!`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Haus gekauft'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleEnterOwnHouse = useCallback(
    (houseId: string, previewOnly = false) => {
      const house = HOUSE_BY_ID[houseId];
      if (!house) return;
      const ownerId = isMultiplayer && currentUser ? currentUser.id : 'solo';
      const ownerName = isMultiplayer && currentUser ? currentUser.displayName : 'Du';
      setActiveHouseModalId(null);
      setActiveInteraction(null);
      setTabletOpen(false);
      setActivePotId(null);
      setActiveMixerId(null);
      setPlacementTool({ itemId: null, rotY: 0, deleteMode: false, movingInstanceId: null });
      if (isMultiplayer && !previewOnly) {
        multiplayerClient.sendWorldAction({
          type: 'enter_house',
          houseId,
          ownerUserId: ownerId,
        });
      }
      setActiveHouseSession({
        houseId,
        ownerUserId: ownerId,
        ownerName,
        isPreviewOnly: previewOnly,
      });
    },
    [currentUser, isMultiplayer]
  );

  const handleVisitPlayerHouse = useCallback(
    (houseId: string, ownerUserId: string, ownerName: string) => {
      if (!isMultiplayer) return;
      setActiveHouseModalId(null);
      setActiveInteraction(null);
      setTabletOpen(false);
      setActivePotId(null);
      setActiveMixerId(null);
      setPlacementTool({ itemId: null, rotY: 0, deleteMode: false, movingInstanceId: null });
      multiplayerClient.sendWorldAction({ type: 'enter_house', houseId, ownerUserId });
      setActiveHouseSession({
        houseId,
        ownerUserId,
        ownerName,
        isPreviewOnly: false,
      });
    },
    [isMultiplayer]
  );

  const handleExitHouse = useCallback(() => {
    const wasPreview = activeHouseSessionRef.current?.isPreviewOnly;
    setActiveHouseSession(null);
    setActivePotId(null);
    setActiveMixerId(null);
    setPlacementTool({ itemId: null, rotY: 0, deleteMode: false, movingInstanceId: null });
    if (isMultiplayer && !wasPreview) {
      multiplayerClient.sendWorldAction({ type: 'leave_house' });
    }
  }, [isMultiplayer]);

  const handlePlaceFurnitureAt = useCallback(
    (itemId: string, x: number, y: number, z: number, rotY: number, floor: number) => {
      const sess = activeHouseSessionRef.current;
      if (!sess || sess.isPreviewOnly) return;
      const house = HOUSE_BY_ID[sess.houseId];
      const itemDef = FURNITURE_CATALOG[itemId];
      if (!house || !itemDef) return;

      const cur = gameStateRef.current;
      const useFromInventory = Boolean(itemDef.isPot && (cur.backpack[itemId] ?? 0) >= 1);

      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({
          type: 'place_furniture',
          houseId: sess.houseId,
          itemId,
          x,
          y,
          z,
          rotY,
          floor,
          fromInventory: useFromInventory,
        });
        return;
      }

      const ph = cur.houses?.[sess.houseId];
      if (!ph?.owned) return;
      if (ph.furniture.length >= house.maxFurniture) {
        pushToast(`Möbel-Limit (${house.maxFurniture}) erreicht.`, 'warn');
        return;
      }
      const safeFloor = Math.max(0, Math.min(house.floors - 1, Math.round(floor)));
      const check = validateFurniturePlacement(house, ph.furniture, itemId, x, z, rotY, safeFloor);
      if (!check.valid) {
        soundEngine.playAlert();
        pushToast(check.reason ?? 'Hier kann das Objekt nicht platziert werden.', 'warn');
        return;
      }
      const charge = useFromInventory ? 0 : itemDef.price;
      if (cur.bank + cur.cash < charge) {
        soundEngine.playAlert();
        pushToast(`Nicht genug Geld ($${charge} benötigt).`, 'warn');
        return;
      }
      soundEngine.playCash();
      const clamped = clampInsideHouse(house, x, z, 0.45);
      const placed: PlacedFurnitureItem = {
        instanceId: `furn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        itemId,
        x: clamped.x,
        y: safeFloor * house.floorHeight,
        z: clamped.z,
        rotY,
        floor: safeFloor,
      };
      commitState((prev) => {
        let nextState = useFromInventory ? removeItemFromBackpack(prev, itemId, 1) : prev;
        let nextBank = nextState.bank;
        let nextCash = nextState.cash;
        let rem = charge;
        if (nextBank >= rem) nextBank -= rem;
        else {
          rem -= nextBank;
          nextBank = 0;
          nextCash = Math.max(0, nextCash - rem);
        }
        const houses = { ...(nextState.houses ?? createInitialPlayerHouses()) };
        const prevHouse = houses[sess.houseId];
        houses[sess.houseId] = {
          ...prevHouse,
          furniture: [...prevHouse.furniture, placed],
        };
        return { ...nextState, bank: nextBank, cash: nextCash, houses };
      });
      pushToast(
        useFromInventory
          ? `${itemDef.name} aus dem Rucksack platziert (0 $).`
          : `${itemDef.name} platziert (-$${charge}).`,
        'success'
      );
      if (useFromInventory && (cur.backpack[itemId] ?? 0) <= 1) {
        setPlacementTool((p) => (p.itemId === itemId ? { ...p, itemId: null } : p));
      }
      window.setTimeout(() => triggerAutoSaveRef.current?.('Möbel platziert'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleMoveFurnitureAt = useCallback(
    (instanceId: string, x: number, y: number, z: number, rotY: number, floor: number) => {
      const sess = activeHouseSessionRef.current;
      if (!sess || sess.isPreviewOnly) return;
      const house = HOUSE_BY_ID[sess.houseId];
      if (!house) return;
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({
          type: 'move_furniture',
          houseId: sess.houseId,
          instanceId,
          x,
          y,
          z,
          rotY,
          floor,
        });
      } else {
        const cur = gameStateRef.current;
        const ph = cur.houses?.[sess.houseId];
        const target = ph?.furniture.find((f) => f.instanceId === instanceId);
        if (!ph?.owned || !target) return;
        const safeFloor = Math.max(0, Math.min(house.floors - 1, Math.round(floor)));
        const check = validateFurniturePlacement(
          house,
          ph.furniture,
          target.itemId,
          x,
          z,
          rotY,
          safeFloor,
          instanceId
        );
        if (!check.valid) {
          soundEngine.playAlert();
          pushToast(check.reason ?? 'Hier kann das Objekt nicht verschoben werden.', 'warn');
          return;
        }
        soundEngine.playClick();
        const clamped = clampInsideHouse(house, x, z, 0.45);
        commitState((prev) => {
          const houses = { ...(prev.houses ?? createInitialPlayerHouses()) };
          const curH = houses[sess.houseId];
          if (!curH?.owned) return prev;
          houses[sess.houseId] = {
            ...curH,
            furniture: curH.furniture.map((f) =>
              f.instanceId === instanceId
                ? { ...f, x: clamped.x, y: safeFloor * house.floorHeight, z: clamped.z, rotY, floor: safeFloor }
                : f
            ),
          };
          return { ...prev, houses };
        });
      }
      setPlacementTool((p) => ({ ...p, movingInstanceId: null }));
      window.setTimeout(() => triggerAutoSaveRef.current?.('Möbel verschoben'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleRemoveFurniture = useCallback(
    (instanceId: string, pickupToInventory?: boolean) => {
      const sess = activeHouseSessionRef.current;
      if (!sess || sess.isPreviewOnly) return;
      soundEngine.playClick();
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({
          type: 'remove_furniture',
          houseId: sess.houseId,
          instanceId,
          pickupToInventory,
        });
        return;
      }
      const cur = gameStateRef.current;
      const phCur = cur.houses?.[sess.houseId];
      const targetCur = phCur?.furniture.find((f) => f.instanceId === instanceId);
      if (!phCur?.owned || !targetCur) return;
      const def = FURNITURE_CATALOG[targetCur.itemId];
      if (pickupToInventory && def?.isPot) {
        const testAdd = addItemToBackpack(cur, targetCur.itemId, 1);
        if (testAdd.added < 1) {
          pushToast('Rucksack ist voll!', 'warn');
          return;
        }
        commitState((prev) => {
          const added = addItemToBackpack(prev, targetCur.itemId, 1);
          const houses = { ...(added.next.houses ?? createInitialPlayerHouses()) };
          const ph = houses[sess.houseId];
          if (!ph?.owned) return prev;
          houses[sess.houseId] = {
            ...ph,
            furniture: ph.furniture.filter((f) => f.instanceId !== instanceId),
          };
          return { ...added.next, houses };
        });
        pushToast(`${def.name} wieder in den Rucksack aufgenommen.`, 'info');
        window.setTimeout(() => triggerAutoSaveRef.current?.('Topf aufgenommen'), 100);
        return;
      }
      commitState((prev) => {
        const houses = { ...(prev.houses ?? createInitialPlayerHouses()) };
        const ph = houses[sess.houseId];
        if (!ph?.owned) return prev;
        const target = ph.furniture.find((f) => f.instanceId === instanceId);
        if (!target) return prev;
        const refund = Math.round((FURNITURE_CATALOG[target.itemId]?.price ?? 0) * 0.5);
        houses[sess.houseId] = {
          ...ph,
          furniture: ph.furniture.filter((f) => f.instanceId !== instanceId),
        };
        return { ...prev, bank: prev.bank + refund, houses };
      });
      pushToast('Möbelstück entfernt (50% Erstattung aufs Bankkonto).', 'info');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Möbel entfernt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleFillPotSoil = useCallback(
    (houseId: string, instanceId: string, soilItemId: string) => {
      const sess = activeHouseSessionRef.current;
      if (!sess) return;
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({
          type: 'fill_pot_soil',
          houseId,
          ownerUserId: sess.ownerUserId,
          instanceId,
          soilItemId,
        });
        return;
      }
      if (!isSoilItem(soilItemId)) return;
      const cur = gameStateRef.current;
      if ((cur.backpack[soilItemId] ?? 0) < 1) {
        pushToast('Keine passende Erde im Rucksack (im Gartenshop erhältlich).', 'warn');
        return;
      }
      const ph = cur.houses?.[houseId];
      const pot = ph?.furniture.find((f) => f.instanceId === instanceId);
      const potDef = pot ? FURNITURE_CATALOG[pot.itemId] : undefined;
      if (!pot || !potDef?.isPot || pot.plant) return;
      if (pot.soilItemId) {
        pushToast('Dieser Topf ist bereits mit Erde gefüllt.', 'info');
        return;
      }
      soundEngine.playClick();
      commitState((prev) => {
        const nextPack = removeItemFromBackpack(prev, soilItemId, 1);
        const houses = { ...(nextPack.houses ?? createInitialPlayerHouses()) };
        const curH = houses[houseId];
        houses[houseId] = {
          ...curH,
          furniture: curH.furniture.map((f) =>
            f.instanceId === instanceId
              ? { ...f, soilItemId, soilFilledAt: Date.now() }
              : f
          ),
        };
        return { ...nextPack, houses };
      });
      pushToast(`${ITEMS[soilItemId]?.name ?? 'Erde'} eingefüllt! Jetzt Samen einpflanzen.`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Erde eingefüllt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handlePlantHousePot = useCallback(
    (houseId: string, instanceId: string, seedId: string) => {
      const sess = activeHouseSessionRef.current;
      if (!sess) return;
      if (isMultiplayer) {
        soundEngine.playClick();
        multiplayerClient.sendWorldAction({
          type: 'plant_house_pot',
          houseId,
          ownerUserId: sess.ownerUserId,
          instanceId,
          seedId,
        });
        return;
      }
      if (!isIllegalDealerSeed(seedId)) {
        soundEngine.playAlert();
        pushToast('Nur Samen vom illegalen Händler dürfen eingepflanzt werden!', 'warn');
        return;
      }
      const seedCfg = SEED_GROW_CONFIG[seedId];
      const cur = gameStateRef.current;
      if (!seedCfg || (cur.backpack[seedId] ?? 0) < 1) return;
      const ph = cur.houses?.[houseId];
      const pot = ph?.furniture.find((f) => f.instanceId === instanceId);
      const potDef = pot ? FURNITURE_CATALOG[pot.itemId] : undefined;
      if (!pot || !potDef?.isPot) return;
      if (!pot.soilItemId) {
        soundEngine.playAlert();
        pushToast('Fülle zuerst Erde aus dem Gartenshop in diesen Topf!', 'warn');
        return;
      }
      if (pot.plant) {
        pushToast('Dieser Topf enthält bereits eine Pflanze.', 'warn');
        return;
      }

      // Exact fixed growth duration: 600s (10 min) or 900s (15 min) — never shortened or randomized
      const growDurationSec = seedCfg.baseGrowSec;
      const yieldQty = seedCfg.baseYieldQty + (potDef.potYieldBonus ?? 0);
      soundEngine.playClick();
      commitState((prev) => {
        const nextPack = removeItemFromBackpack(prev, seedId, 1);
        const houses = { ...(nextPack.houses ?? createInitialPlayerHouses()) };
        const curH = houses[houseId];
        houses[houseId] = {
          ...curH,
          furniture: curH.furniture.map((f) =>
            f.instanceId === instanceId
              ? {
                  ...f,
                  plant: {
                    seedId,
                    plantedAt: Date.now(),
                    growDurationSec,
                    yieldItemId: seedCfg.fruitItemId,
                    yieldQty,
                  },
                }
              : f
          ),
        };
        return { ...nextPack, houses };
      });
      pushToast(
        `${seedCfg.plantName} eingepflanzt · Exakte Reifezeit: ${formatGrowthRemaining(growDurationSec)} Min.!`,
        'success'
      );
      window.setTimeout(() => triggerAutoSaveRef.current?.('Samen eingepflanzt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleHarvestHousePot = useCallback(
    (houseId: string, instanceId: string) => {
      const sess = activeHouseSessionRef.current;
      if (!sess) return;
      if (isMultiplayer) {
        soundEngine.playCash();
        multiplayerClient.sendWorldAction({
          type: 'harvest_house_pot',
          houseId,
          ownerUserId: sess.ownerUserId,
          instanceId,
        });
        return;
      }
      const cur = gameStateRef.current;
      const ph = cur.houses?.[houseId];
      const pot = ph?.furniture.find((f) => f.instanceId === instanceId);
      if (!pot?.plant || pot.plant.harvestedAt) return;
      const status = computePlantGrowthStatus(pot.plant, Date.now());
      if (!status.ready) {
        soundEngine.playAlert();
        pushToast(
          `Noch nicht ausgewachsen (${status.pct}% · ${status.remainingText} verbleibend).`,
          'warn'
        );
        return;
      }
      const space = getBackpackCapacity(cur) - getBackpackCount(cur.backpack);
      if (space < pot.plant.yieldQty) {
        pushToast(`Rucksack hat zu wenig Platz (${pot.plant.yieldQty} Plätze nötig)!`, 'warn');
        return;
      }
      const harvestedName =
        ITEMS[pot.plant.yieldItemId]?.name ?? status.seedCfg?.fruitName ?? pot.plant.yieldItemId;
      const harvestedSeedId = pot.plant.seedId;
      const harvestedQty = pot.plant.yieldQty;
      const harvestedItemId = pot.plant.yieldItemId;
      const harvestedAt = Date.now();
      soundEngine.playCash();
      commitState((prev) => {
        const added = addItemToBackpack(prev, harvestedItemId, harvestedQty);
        const houses = { ...(added.next.houses ?? createInitialPlayerHouses()) };
        const curH = houses[houseId];
        houses[houseId] = {
          ...curH,
          furniture: curH.furniture.map((f) =>
            f.instanceId === instanceId
              ? {
                  ...f,
                  plant: undefined,
                  lastHarvest: {
                    seedId: harvestedSeedId,
                    fruitItemId: harvestedItemId,
                    qty: harvestedQty,
                    harvestedAt,
                  },
                }
              : f
          ),
        };
        return awardXp({ ...added.next, houses }, 35).next;
      });
      pushToast(`Geerntet: +${harvestedQty}x ${harvestedName} (+35 XP)! Topf & Erde bleiben erhalten.`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Ernte eingeholt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleRunHouseMixer = useCallback(
    (ingredientIds: string[]) => {
      if (ingredientIds.length === 0 || ingredientIds.length > 4) return;
      if (isMultiplayer) {
        soundEngine.playLevelUp();
        multiplayerClient.sendWorldAction({ type: 'execute_mix', ingredientIds });
        return;
      }
      const cur = gameStateRef.current;
      const counts: Record<string, number> = {};
      for (const id of ingredientIds) counts[id] = (counts[id] ?? 0) + 1;
      for (const [id, reqQty] of Object.entries(counts)) {
        if ((cur.backpack[id] ?? 0) < reqQty) {
          pushToast(`Nicht genug ${ITEMS[id]?.name ?? id} im Rucksack.`, 'warn');
          return;
        }
      }
      const res = computeMixingResult(ingredientIds);
      soundEngine.playLevelUp();
      commitState((prev) => {
        let next = prev;
        for (const [id, reqQty] of Object.entries(counts)) {
          next = removeItemFromBackpack(next, id, reqQty);
        }
        const addRes = addItemToBackpack(next, res.resultId, 1);
        if (addRes.added <= 0) {
          pushToast('Rucksack ist zu voll für das Mischergebnis!', 'warn');
          return prev;
        }
        return awardXp(addRes.next, 45).next;
      });
      pushToast(`Mixer: +1x ${res.name} (${res.rarity}) kreiert!`, 'success');
      window.setTimeout(() => triggerAutoSaveRef.current?.('Mixer ausgeführt'), 100);
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handleSetVisitPermission = useCallback(
    (houseId: string, allowedVisitors: string[], isPublicToWorld: boolean) => {
      if (!isMultiplayer) return;
      const prevList = gameStateRef.current.houses?.[houseId]?.allowedVisitors ?? [];
      // Send world toggle + diff per member cleanly
      multiplayerClient.sendWorldAction({
        type: 'set_house_visit_permission',
        houseId,
        isPublicToWorld,
      });
      for (const uid of allowedVisitors) {
        if (!prevList.includes(uid)) {
          multiplayerClient.sendWorldAction({
            type: 'set_house_visit_permission',
            houseId,
            targetUserId: uid,
            allowed: true,
            isPublicToWorld,
          });
        }
      }
      for (const uid of prevList) {
        if (!allowedVisitors.includes(uid)) {
          multiplayerClient.sendWorldAction({
            type: 'set_house_visit_permission',
            houseId,
            targetUserId: uid,
            allowed: false,
            isPublicToWorld,
          });
        }
      }
    },
    [isMultiplayer]
  );

  const handleArrest = useCallback(() => {
    soundEngine.playAlert();
    setActiveInteraction(null);
    setActiveHouseSession(null);
    setActiveHouseModalId(null);
    setActivePotId(null);
    setActiveMixerId(null);
    setTabletOpen(false);
    if (isMultiplayer) {
      multiplayerClient.sendWorldAction({ type: 'arrest' });
      return;
    }
    teleportTargetRef.current = { x: -24, z: -123 };
    commitState((prev) => {
      const fine = Math.min(prev.cash + prev.bank, 180 + prev.wantedStars * 90);
      let remFine = fine;
      let nextCash = prev.cash;
      let nextBank = prev.bank;
      if (nextCash >= remFine) nextCash -= remFine;
      else {
        remFine -= nextCash;
        nextCash = 0;
        nextBank = Math.max(0, nextBank - remFine);
      }
      const nextPack: Record<string, number> = {};
      for (const [id, qty] of Object.entries(prev.backpack)) {
        if (ITEMS[id]?.category !== 'product') nextPack[id] = qty;
      }
      return {
        ...prev,
        cash: nextCash,
        bank: nextBank,
        heat: 0,
        wantedStars: 0,
        backpack: nextPack,
        stats: { ...prev.stats, timesArrested: prev.stats.timesArrested + 1 },
      };
    });
    pushToast('Von der Polizei geschnappt! Ware beschlagnahmt & Bußgeld verhängt.', 'warn');
  }, [commitState, isMultiplayer, pushToast]);

  const handlePoliceSpotted = useCallback(
    (heatGain: number, reason: string) => {
      soundEngine.playSirenPulse();
      if (isMultiplayer) {
        multiplayerClient.sendWorldAction({ type: 'police_spotted', heatGain, reason });
        return;
      }
      commitState((prev) => {
        const nextHeat = Math.min(100, Math.max(24, prev.heat + heatGain));
        return { ...prev, heat: nextHeat, wantedStars: Math.min(5, Math.floor(nextHeat / 20)) };
      });
      pushToast(reason, 'warn');
    },
    [commitState, isMultiplayer, pushToast]
  );

  const handlePursuitEscaped = useCallback(() => {
    soundEngine.playLevelUp();
    if (isMultiplayer) {
      multiplayerClient.sendWorldAction({ type: 'pursuit_escaped' });
      return;
    }
    commitState((prev) => awardXp(prev, 35).next);
    pushToast('Fahndung abgeschüttelt! (+35 XP)', 'success');
  }, [commitState, isMultiplayer, pushToast]);

  const handleStaminaUpdate = useCallback((stamina: number) => {
    gameStateRef.current.stamina = stamina;
    setGameState((prev) => (Math.abs(prev.stamina - stamina) > 2 ? { ...prev, stamina } : prev));
  }, []);

  const heatSyncTimerRef = useRef(0);
  const handleHeatDecay = useCallback(
    (newHeat: number) => {
      gameStateRef.current.heat = newHeat;
      const newStars = Math.min(5, Math.floor(newHeat / 20));
      gameStateRef.current.wantedStars = newStars;
      setGameState((prev) =>
        Math.abs(prev.heat - newHeat) > 1.5 ? { ...prev, heat: newHeat, wantedStars: newStars } : prev
      );
      if (isMultiplayer) {
        const now = Date.now();
        if (now - heatSyncTimerRef.current > 1000 || newHeat === 0) {
          heatSyncTimerRef.current = now;
          multiplayerClient.sendWorldAction({ type: 'heat_decay', newHeat });
        }
      }
    },
    [isMultiplayer]
  );

  const handleEnterWorld = useCallback(
    async (worldId: string) => {
      try {
        await multiplayerClient.joinWorldSocket(worldId);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Konnte Welt nicht betreten.', 'warn');
      }
    },
    [pushToast]
  );

  const handleExitToLobby = useCallback(async () => {
    const wid = activeWorld?.id;
    multiplayerClient.leaveWorldSocket();
    activeVehicleIdRef.current = null;
    setActiveVehicleId(null);
    setActiveHouseSession(null);
    setActiveHouseModalId(null);
    setActivePotId(null);
    setActiveMixerId(null);
    setWorldHouses([]);
    setWorldMembers([]);
    setTabletOpen(false);
    setActiveInteraction(null);
    setChatOpen(false);
    setTradeTarget(null);
    setIncomingTrade(null);
    setInGameFriendsOpen(false);
    setActiveWorld(null);
    setScreen('worlds');
    await refreshHubData();
    if (wid) {
      await refreshLobbySnapshot(wid);
    }
  }, [activeWorld?.id, refreshHubData, refreshLobbySnapshot]);

  const isModalOpen =
    tabletOpen ||
    Boolean(activeInteraction) ||
    Boolean(activeHouseModalId) ||
    Boolean(activeShopModalId) ||
    dealershipOpen ||
    garageOpen ||
    Boolean(activePotId) ||
    Boolean(activeMixerId) ||
    slotsModalOpen ||
    chatOpen ||
    inGameFriendsOpen ||
    Boolean(tradeTarget) ||
    Boolean(incomingTrade);

  const { inputMode, viewport } = useAdaptiveControlMode();
  const isTouchMode = inputMode === 'touch';
  const touchInputRef = useRef<TouchInputState>(createInitialTouchInputState());

  useEffect(() => {
    if (isModalOpen || inputMode === 'desktop') {
      touchInputRef.current = createInitialTouchInputState();
    }
  }, [isModalOpen, inputMode]);

  const carriedList = Object.entries(gameState.backpack).filter(([, qty]) => qty > 0);
  const [selectedSlot, setSelectedSlot] = useState<number>(1);

  const handleInteractTarget = useCallback(
    (target: InteractionTarget) => {
      soundEngine.playClick();
      if (target.kind === 'shop' && target.id) {
        if (document.pointerLockElement) document.exitPointerLock();
        setActiveShopModalId(target.id);
        return;
      }
      if (target.kind === 'dealership') {
        if (document.pointerLockElement) document.exitPointerLock();
        setDealershipOpen(true);
        return;
      }
      if (target.kind === 'house' && target.id) {
        if (document.pointerLockElement) document.exitPointerLock();
        if (HOUSE_BY_ID[target.id]?.isStarterHouse) {
          handleEnterOwnHouse(target.id, false);
        } else {
          setActiveHouseModalId(target.id);
        }
        return;
      }
      if (target.kind === 'house_exit') {
        handleExitHouse();
        return;
      }
      if (target.kind === 'house_pot' && target.id) {
        if (document.pointerLockElement) document.exitPointerLock();
        setActivePotId(target.id);
        return;
      }
      if (target.kind === 'house_mixer' && target.id) {
        if (document.pointerLockElement) document.exitPointerLock();
        setActiveMixerId(target.id);
        return;
      }
      setActiveInteraction(target);
    },
    [handleEnterOwnHouse, handleExitHouse]
  );

  useEffect(() => {
    if (screen !== 'playing_solo' && screen !== 'playing_multiplayer') return;
    const onKeyShortcuts = (e: KeyboardEvent) => {
      if (e.code === 'KeyT' && !isModalOpen && isMultiplayer) {
        e.preventDefault();
        if (document.pointerLockElement) document.exitPointerLock();
        setChatOpen(true);
        return;
      }
      if (isModalOpen) return;
      if (e.code >= 'Digit1' && e.code <= 'Digit8') {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        setSelectedSlot(idx);
        if (idx === 0) {
          soundEngine.playClick();
          setTabletTab('orders');
          setTabletOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyShortcuts);
    return () => window.removeEventListener('keydown', onKeyShortcuts);
  }, [isModalOpen, isMultiplayer, screen]);

  const activeMission = MISSIONS[gameState.activeMissionIndex];
  const formattedClock = `${Math.floor(gameState.timeOfDay)
    .toString()
    .padStart(2, '0')}:${Math.floor((gameState.timeOfDay % 1) * 60)
    .toString()
    .padStart(2, '0')}`;
  const xpNext = xpForLevel(gameState.level);
  const xpPct = Math.min(100, Math.round((gameState.xp / Math.max(1, xpNext)) * 100));

  const contextTip = activeMission
    ? activeMission.id === 'm1_supply'
      ? 'Folge den lila Punkten auf der Karte zu Bruno in Downtown oder bestelle Rohstoffe über dein Handy [1].'
      : activeMission.id === 'm2_craft'
        ? 'Geh zur grünen Hinterhof-Garage auf der Minimap und verarbeite Rohstoffe an der Werkbank.'
        : 'Du kannst Produkte verkaufen, Gebiete übernehmen und im Multiplayer Fahrzeuge [F] nutzen.'
    : 'Dein Untergrund-Imperium wächst. Erweitere deine Geschäfte und meide Polizeistreifen.';

  const activeVehicleObj =
    activeVehicleId ? vehiclesRef.current.find((v) => v.id === activeVehicleId) ?? null : null;

  const isHouseOwner = Boolean(
    activeHouseSession &&
      !activeHouseSession.isPreviewOnly &&
      (activeHouseSession.ownerUserId === 'solo' ||
        (Boolean(currentUser?.id) && activeHouseSession.ownerUserId === currentUser?.id))
  );
  const selectedCarriedItemId =
    selectedSlot >= 1 ? carriedList[selectedSlot - 1]?.[0] ?? null : null;

  const availableSoilId =
    selectedCarriedItemId && isSoilItem(selectedCarriedItemId) && (gameState.backpack[selectedCarriedItemId] ?? 0) > 0
      ? selectedCarriedItemId
      : Object.keys(gameState.backpack).find((id) => isSoilItem(id) && (gameState.backpack[id] ?? 0) > 0) ?? null;

  const availableSeedId =
    selectedCarriedItemId && SEED_GROW_CONFIG[selectedCarriedItemId] && (gameState.backpack[selectedCarriedItemId] ?? 0) > 0
      ? selectedCarriedItemId
      : Object.keys(gameState.backpack).find((id) => Boolean(SEED_GROW_CONFIG[id]) && (gameState.backpack[id] ?? 0) > 0) ?? null;

  const touchUseAction: { label: string; run: () => void } | null = (() => {
    if (isHouseOwner && activeHouseSession && (placementTool.itemId || placementTool.movingInstanceId)) {
      return {
        label: 'Platzieren',
        run: () => {
          placeBeforeMeTriggerRef.current += 1;
        },
      };
    }
    if (
      activeHouseSession &&
      hud.nearbyPotOverlay?.isOwner &&
      !hud.nearbyPotOverlay.hasPlant &&
      !hud.nearbyPotOverlay.hasSoil &&
      availableSoilId
    ) {
      const potId = hud.nearbyPotOverlay.instanceId;
      const houseId = activeHouseSession.houseId;
      return {
        label: 'Erde füllen',
        run: () => handleFillPotSoil(houseId, potId, availableSoilId),
      };
    }
    if (
      activeHouseSession &&
      hud.nearbyPotOverlay?.isOwner &&
      !hud.nearbyPotOverlay.hasPlant &&
      hud.nearbyPotOverlay.hasSoil &&
      availableSeedId
    ) {
      const potId = hud.nearbyPotOverlay.instanceId;
      const houseId = activeHouseSession.houseId;
      return {
        label: 'Pflanzen',
        run: () => handlePlantHousePot(houseId, potId, availableSeedId),
      };
    }
    if (
      isHouseOwner &&
      selectedCarriedItemId &&
      FURNITURE_CATALOG[selectedCarriedItemId]?.isPot
    ) {
      return {
        label: 'Topf stellen',
        run: () =>
          setPlacementTool({
            itemId: selectedCarriedItemId,
            rotY: 0,
            deleteMode: false,
            movingInstanceId: null,
          }),
      };
    }
    return null;
  })();

  const touchViewerId = isMultiplayer ? currentUser?.id || 'local' : 'local';
  const canEnterNearestVehicle = Boolean(
    !activeHouseSession &&
      !activeVehicleObj &&
      nearestMultiplayer.nearestVehicle &&
      !nearestMultiplayer.nearestVehicle.driverUserId &&
      isVehicleAccessAllowed(nearestMultiplayer.nearestVehicle, touchViewerId, Date.now())
  );

  // ==========================================
  // RENDER AUTH OR WORLDS HUB
  // ==========================================
  if (screen === 'auth') {
    return (
      <AuthScreen
        onAuthenticated={(user) => {
          setCurrentUser(user);
          setScreen('worlds');
        }}
        onPlayOfflineSolo={() => {
          const loaded = loadGameFromStorage();
          const solo = loaded ?? createInitialGameState();
          gameStateRef.current = solo;
          setGameState(solo);
          vehiclesRef.current = [];
          remotePlayersRef.current = [];
          setInitialPlayerPos({ x: -13, y: 0, z: -39.6, yaw: Math.PI / 2 - 0.04 });
          setScreen('playing_solo');
        }}
      />
    );
  }

  if (screen === 'worlds' && currentUser) {
    return (
      <>
        <MainMenuWorlds
          user={currentUser}
          myWorlds={myWorlds}
          publicWorlds={publicWorlds}
          friends={friends}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          worldInvites={worldInvites}
          onOpenCreateWorld={() => {
            setEditingWorld(undefined);
            setWorldModalMode('create');
          }}
          onOpenLobby={refreshLobbySnapshot}
          onQuickEnterWorld={handleEnterWorld}
          onEditWorld={(w) => {
            setEditingWorld(w);
            setWorldModalMode('edit');
          }}
          onDeleteWorld={async (worldId) => {
            try {
              await multiplayerClient.deleteWorld(worldId);
              if (lobbySnapshot?.world.id === worldId) setLobbySnapshot(null);
              pushToast('Welt gelöscht.', 'info');
              await refreshHubData();
            } catch (err) {
              pushToast(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.', 'warn');
            }
          }}
          onJoinByCode={async (code) => {
            try {
              const world = await multiplayerClient.joinWorldByCode(code);
              pushToast(`Welt „${world.name}“ beigetreten!`, 'success');
              await refreshHubData();
              await refreshLobbySnapshot(world.id);
            } catch (err) {
              pushToast(err instanceof Error ? err.message : 'Ungültiger Code.', 'warn');
            }
          }}
          onRefreshAll={refreshHubData}
          onPlayOfflineSolo={() => {
            const loaded = loadGameFromStorage();
            const solo = loaded ?? createInitialGameState();
            gameStateRef.current = solo;
            setGameState(solo);
            vehiclesRef.current = [];
            remotePlayersRef.current = [];
            setInitialPlayerPos({ x: -13, y: 0, z: -39.6, yaw: Math.PI / 2 - 0.04 });
            setScreen('playing_solo');
          }}
          onLogout={async () => {
            await multiplayerClient.logout();
            setCurrentUser(null);
            setLobbySnapshot(null);
            setScreen('auth');
          }}
          onNotify={pushToast}
        />

        {lobbySnapshot && (
          <WorldLobbyModal
            lobby={lobbySnapshot}
            currentUserId={currentUser.id}
            friends={friends}
            onClose={() => setLobbySnapshot(null)}
            onEnterWorld={handleEnterWorld}
            onRefreshLobby={refreshLobbySnapshot}
            onEditWorld={() => {
              setEditingWorld(lobbySnapshot.world);
              setWorldModalMode('edit');
            }}
            onDeleteWorld={async (wid) => {
              await multiplayerClient.deleteWorld(wid);
              setLobbySnapshot(null);
              pushToast('Welt gelöscht.', 'info');
              await refreshHubData();
            }}
            onNotify={pushToast}
          />
        )}

        {worldModalMode && (
          <CreateWorldModal
            mode={worldModalMode}
            initialWorld={editingWorld}
            onClose={() => setWorldModalMode(null)}
            onSubmitCreate={async (payload) => {
              const created = await multiplayerClient.createWorld(payload);
              pushToast(`Welt „${created.name}“ erstellt!`, 'success');
              await refreshHubData();
              await refreshLobbySnapshot(created.id);
            }}
            onSubmitEdit={async (patch) => {
              if (!editingWorld) return;
              await multiplayerClient.updateWorld(editingWorld.id, patch);
              pushToast('Welteinstellungen aktualisiert.', 'success');
              await refreshHubData();
              if (lobbySnapshot?.world.id === editingWorld.id) {
                await refreshLobbySnapshot(editingWorld.id);
              }
            }}
          />
        )}

        <LiveInvitePopup
          invites={worldInvites}
          onAccept={async (inv) => {
            const res = await multiplayerClient.respondInvite(inv.id, true);
            await refreshHubData();
            if (res.accepted) await refreshLobbySnapshot(res.worldId);
          }}
          onDecline={async (id) => {
            await multiplayerClient.respondInvite(id, false);
            await refreshHubData();
          }}
        />

        {/* Toasts */}
        <div className="pointer-events-none fixed right-4 top-20 z-50 flex flex-col items-end gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`max-w-xs rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg ${
                t.tone === 'success'
                  ? 'border-emerald-600 bg-zinc-950/95 text-emerald-300'
                  : t.tone === 'warn'
                    ? 'border-red-600 bg-zinc-950/95 text-red-300'
                    : 'border-zinc-700 bg-zinc-950/95 text-zinc-200'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </>
    );
  }

  // ==========================================
  // RENDER 3D GAMEPLAY (SOLO OR MULTIPLAYER)
  // ==========================================
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-zinc-950">
      <GameWorldCanvas
        key={isMultiplayer ? activeWorld?.id ?? 'mp' : 'solo'}
        gameStateRef={gameStateRef}
        isModalOpen={isModalOpen}
        inputMode={inputMode}
        touchInputRef={touchInputRef}
        onHudUpdate={setHud}
        onInteract={handleInteractTarget}
        onToggleTablet={() => {
          soundEngine.playClick();
          setActiveInteraction(null);
          setTabletOpen((o) => !o);
        }}
        onToggleInventory={() => {
          soundEngine.playClick();
          setActiveInteraction(null);
          setTabletTab('inventory');
          setTabletOpen(true);
        }}
        onToggleMap={() => {
          soundEngine.playClick();
          setActiveInteraction(null);
          setTabletTab('map');
          setTabletOpen(true);
        }}
        onToggleHud={() => setHudVisible((v) => !v)}
        onArrest={handleArrest}
        onPoliceSpotted={handlePoliceSpotted}
        onPursuitEscaped={handlePursuitEscaped}
        onBlockedByDistrict={handleBlockedByDistrict}
        onStaminaUpdate={handleStaminaUpdate}
        onHeatDecay={handleHeatDecay}
        teleportTargetRef={teleportTargetRef}
        suspiciousPulseRef={suspiciousPulseRef}
        remotePlayersRef={isMultiplayer ? remotePlayersRef : undefined}
        vehiclesRef={vehiclesRef}
        activeVehicleIdRef={activeVehicleIdRef}
        currentUserId={isMultiplayer ? currentUser?.id : 'local'}
        localAvatarColor={isMultiplayer ? currentUser?.avatarColor : undefined}
        initialPlayerPos={initialPlayerPos}
        onPlayerMoveEmit={
          isMultiplayer ? (pos) => multiplayerClient.sendPlayerMove(pos) : undefined
        }
        onVehicleLocked={(msg) => {
          soundEngine.playAlert();
          pushToast(msg || LOCKED_VEHICLE_MESSAGE, 'warn');
        }}
        onVehicleToggle={(vehId, dropX, dropZ) => {
          if (isMultiplayer) {
            if (vehId) {
              multiplayerClient.enterVehicle(vehId).then((res) => {
                if (res.ok) {
                  activeVehicleIdRef.current = vehId;
                  setActiveVehicleId(vehId);
                } else {
                  soundEngine.playAlert();
                  pushToast(res.error || LOCKED_VEHICLE_MESSAGE, 'warn');
                }
              });
            } else {
              multiplayerClient.exitVehicle(dropX, dropZ);
              activeVehicleIdRef.current = null;
              setActiveVehicleId(null);
            }
          } else {
            if (vehId) {
              const target = (gameStateRef.current.ownedVehicles ?? []).find((v) => v.id === vehId);
              if (!target || target.ownerUserId !== 'local') {
                soundEngine.playAlert();
                pushToast(LOCKED_VEHICLE_MESSAGE, 'warn');
                return;
              }
              activeVehicleIdRef.current = vehId;
              setActiveVehicleId(vehId);
            } else {
              const prevId = activeVehicleIdRef.current;
              const live = prevId ? vehiclesRef.current.find((v) => v.id === prevId) : null;
              if (prevId && live) {
                commitState((prev) => ({
                  ...prev,
                  ownedVehicles: (prev.ownedVehicles ?? []).map((v) =>
                    v.id === prevId ? { ...v, posX: live.x, posZ: live.z, yaw: live.yaw } : v
                  ),
                }));
              }
              activeVehicleIdRef.current = null;
              setActiveVehicleId(null);
            }
          }
        }}
        onVehicleMoveEmit={
          isMultiplayer ? (payload) => multiplayerClient.sendVehicleMove(payload) : undefined
        }
        onTradeWithPlayer={
          isMultiplayer ? (rp) => setTradeTarget(rp) : undefined
        }
        onNearestMultiplayerChange={setNearestMultiplayer}
        activeHouseSessionRef={activeHouseSessionRef}
        activeHouseFurnitureRef={activeHouseFurnitureRef}
        placementToolRef={placementToolRef}
        placeBeforeMeTriggerRef={placeBeforeMeTriggerRef}
        teleportInteriorFloorRef={teleportInteriorFloorRef}
        onPlaceFurnitureAt={handlePlaceFurnitureAt}
        onMoveFurnitureAt={handleMoveFurnitureAt}
        onRemoveFurnitureAt={handleRemoveFurniture}
        onPlacementInvalid={(msg) => pushToast(msg, 'warn')}
      />

      {hudVisible && !isModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="h-1.5 w-1.5 rounded-full bg-white/90 ring-2 ring-black/40" />
        </div>
      )}

      {hudVisible && !activeHouseSession && <CompassStrip yaw={hud.playerYaw} />}

      {hudVisible && !activeHouseSession && isMultiplayer && activeWorld && (
        <MultiplayerTopBar
          world={activeWorld}
          remotePlayers={remotePlayers}
          activeVehicle={activeVehicleObj}
          nearestVehicle={nearestMultiplayer.nearestVehicle}
          nearestPlayer={nearestMultiplayer.nearestPlayer}
          currentUserId={currentUser?.id}
          isTouchMode={isTouchMode}
          onExitToLobby={handleExitToLobby}
          onOpenFriends={() => {
            if (document.pointerLockElement) document.exitPointerLock();
            setInGameFriendsOpen(true);
          }}
          onTradeWithPlayer={(rp) => setTradeTarget(rp)}
          onCheatAction={(cmd) =>
            multiplayerClient.sendWorldAction({ type: 'cheat_command', command: cmd })
          }
        />
      )}

      {hudVisible && !activeHouseSession && !isMultiplayer && (
        <button
          onClick={() => {
            saveGameToStorage(gameStateRef.current);
            setScreen(currentUser ? 'worlds' : 'auth');
          }}
          className={`fixed left-1/2 top-12 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-950/80 px-3 py-1 text-[11px] font-semibold text-amber-300 shadow-xl hover:bg-zinc-900 ${
            isTouchMode && viewport.isCompactPhone ? 'hidden sm:flex' : ''
          }`}
        >
          <Globe2 className="h-3.5 w-3.5" />
          MEINE WELTEN (Multiplayer)
        </button>
      )}

      {/* Top-Left Save Bar, Missions, Mobile Minimap & Police Strip */}
      {hudVisible && (
        <div
          className={`pointer-events-none fixed z-30 flex flex-col gap-2 ${
            isTouchMode && viewport.isCompactPhone
              ? 'left-2.5 top-2.5 max-w-[175px]'
              : 'left-4 top-4 max-w-[280px]'
          }`}
        >
          <SaveControlBar
            status={saveStatus}
            lastSavedAt={lastSavedAt}
            activeSlotIndex={activeSlotIndex}
            activeSlotName={activeSlotName}
            isMultiplayer={isMultiplayer}
            onSaveNow={handleManualSave}
            onOpenSlotsModal={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              setSlotsModalOpen(true);
            }}
          />

          {isTouchMode && !activeHouseSession && (
            <div className="pointer-events-none mt-0.5">
              <Minimap
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerYaw={hud.playerYaw}
                entities={hud.minimapEntities}
                territoryControl={gameState.territoryControl}
                size={viewport.isCompactPhone ? 86 : 110}
              />
            </div>
          )}

          {!activeHouseSession && activeMission && !(isTouchMode && viewport.isCompactPhone) && (
            <div className="rounded-lg border border-white/10 bg-zinc-950/78 px-3.5 py-2.5 shadow-xl">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Compass className="h-3.5 w-3.5 text-amber-400" />
                <span>Aktive Missionen:</span>
              </div>
              <div className="mt-1.5 flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-amber-200">{activeMission.title}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-zinc-200">
                    {activeMission.description}
                  </div>
                  <div className="font-mono-num mt-1 text-[11px] font-semibold text-zinc-300">
                    ({Math.min(getMissionProgress(gameState, activeMission), activeMission.targetValue)} /{' '}
                    {activeMission.targetValue})
                  </div>
                </div>
              </div>
            </div>
          )}

          {!activeHouseSession && !isTouchMode && (
            <div className="rounded-lg border border-white/10 bg-zinc-950/75 px-3.5 py-2.5 shadow-xl">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                <Info className="h-3.5 w-3.5 text-sky-400" />
                <span>Tipps:</span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-zinc-200">{contextTip}</p>
            </div>
          )}

          {!activeHouseSession &&
            (gameState.wantedStars > 0 ||
              gameState.heat > 5 ||
              hud.policeAlerted ||
              hud.suspicionLevel > 8 ||
              hud.policeState !== 'patrol') && (
              <div
                className={`flex flex-col gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-xl ${
                  hud.policeState === 'chase'
                    ? 'border-red-500 bg-red-950/92 text-red-200'
                    : 'border-amber-500/80 bg-zinc-950/88 text-amber-300'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
                  <span className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3.5 w-3.5 ${
                          s <= gameState.wantedStars ? 'fill-red-500 text-red-500' : 'text-zinc-700'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="font-mono-num ml-auto text-[11px] text-zinc-200">
                    {Math.round(gameState.heat)}%
                  </span>
                </div>
                <div className="text-[11px] font-medium">
                  {hud.policeState === 'chase'
                    ? hud.spottedByPolice
                      ? `Sichtkontakt! (${hud.chasingCount} Einheiten)`
                      : 'Verfolgung — außer Sichtweite bleiben'
                    : hud.policeState === 'investigate'
                      ? 'Streife untersucht Bereich'
                      : 'Heat sinkt'}
                </div>
              </div>
            )}
        </div>
      )}

      {/* Top-Right Cash, Bank & Level */}
      {hudVisible && (
        <div
          className={`pointer-events-none fixed z-20 flex flex-col items-end gap-1.5 ${
            isTouchMode && viewport.isCompactPhone ? 'right-2.5 top-2.5' : 'right-4 top-4 gap-2'
          }`}
        >
          <div
            className={`flex items-center gap-2 rounded-lg border border-white/15 bg-zinc-950/78 shadow-xl ${
              isTouchMode && viewport.isCompactPhone ? 'px-2.5 py-1' : 'gap-2.5 px-3.5 py-1.5'
            }`}
          >
            <span className="flex h-5 w-6 items-center justify-center rounded bg-emerald-600/90 text-[11px] font-extrabold text-white shadow">
              $
            </span>
            <strong
              className={`font-mono-num font-extrabold tracking-tight text-emerald-400 ${
                isTouchMode && viewport.isCompactPhone ? 'text-sm' : 'text-lg'
              }`}
            >
              ${gameState.cash.toLocaleString('de-DE')}
            </strong>
            <span className="ml-0.5 flex items-center gap-1 border-l border-white/15 pl-2 text-[11px] text-sky-300">
              <Landmark className="h-3 w-3" />
              <span className="font-mono-num">${gameState.bank.toLocaleString('de-DE')}</span>
            </span>
          </div>

          <div
            className={`flex items-center gap-2 rounded-lg border border-white/15 bg-zinc-950/78 shadow-xl ${
              isTouchMode && viewport.isCompactPhone
                ? 'min-w-[138px] px-2.5 py-1'
                : 'min-w-[168px] gap-2.5 px-3 py-1.5'
            }`}
          >
            <Star className="h-5 w-5 shrink-0 fill-amber-400 text-amber-300 drop-shadow" />
            <div className="flex-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
                <span>Lvl. {gameState.level}</span>
                <span className="font-mono-num text-[10px] font-medium text-zinc-300">
                  T{gameState.day} · {formattedClock}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full bg-amber-400" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded border border-white/10 bg-zinc-950/75 px-2 py-0.5 text-[10px] font-medium text-amber-200/90 sm:text-[11px]">
            <span>{DISTRICTS[hud.district].name}</span>
            <span className="text-zinc-500">·</span>
            <span className="text-red-300">
              Benzie {gameState.benzieRep >= 0 ? `+${gameState.benzieRep}` : gameState.benzieRep}
            </span>
            {!viewport.isCompactPhone && (
              <>
                <span className="text-zinc-500">·</span>
                <span className="font-mono-num text-emerald-300">
                  {getUnlockedDistrictCount(gameState)}/8 Gebiete
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="pointer-events-none fixed right-4 top-36 z-30 flex flex-col items-end gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`max-w-xs rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg ${
              t.tone === 'success'
                ? 'border-emerald-600 bg-zinc-950/92 text-emerald-300'
                : t.tone === 'warn'
                  ? 'border-red-600 bg-zinc-950/92 text-red-300'
                  : 'border-zinc-700 bg-zinc-950/92 text-zinc-200'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* Live Incoming Invite Popup even while playing */}
      {isMultiplayer && (
        <LiveInvitePopup
          invites={worldInvites}
          onAccept={async (inv) => {
            const res = await multiplayerClient.respondInvite(inv.id, true);
            await refreshHubData();
            if (res.accepted) {
              await handleEnterWorld(res.worldId);
            }
          }}
          onDecline={async (id) => {
            await multiplayerClient.respondInvite(id, false);
            await refreshHubData();
          }}
        />
      )}

      {/* Live World Chat */}
      {hudVisible && isMultiplayer && activeWorld && (
        <WorldChatBox
          messages={chatMessages}
          open={chatOpen}
          onToggleOpen={() => setChatOpen((o) => !o)}
          onSendMessage={(msg) => multiplayerClient.sendChatMessage(msg)}
          cheatsEnabled={activeWorld.cheatsEnabled}
          isAdmin={activeWorld.myRole === 'besitzer' || activeWorld.myRole === 'administrator'}
          isTouchMode={isTouchMode}
          isCompactPhone={viewport.isCompactPhone}
        />
      )}

      {/* Desktop Bottom-Left Minimap (hidden here in Touch mode; rendered cleanly top-left above joystick) */}
      {hudVisible && !activeHouseSession && !isTouchMode && (
        <div className="fixed bottom-4 left-4 z-20 flex flex-col items-start gap-1">
          <Minimap
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerYaw={hud.playerYaw}
            entities={hud.minimapEntities}
            territoryControl={gameState.territoryControl}
            size={156}
          />
          <div className="text-[10px] text-zinc-300/80 drop-shadow">
            {hud.pointerLocked ? 'Esc: Maus lösen · V: Kamera' : 'Klick ins Bild: Maussteuerung'}
          </div>
        </div>
      )}

      {/* Desktop [E] Prompt (Touch mode uses the dedicated bottom-right Interagieren button) */}
      {hudVisible && !isModalOpen && !isTouchMode && hud.nearestInteraction && (
        <div className="fixed bottom-28 left-1/2 z-20 -translate-x-1/2">
          <button
            onClick={() => handleInteractTarget(hud.nearestInteraction!)}
            className="flex items-center gap-3 rounded-lg border border-emerald-500/80 bg-zinc-950/90 px-4 py-2 text-left shadow-xl hover:bg-zinc-900"
          >
            <span className="font-mono-num rounded bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
              E
            </span>
            <div>
              <div className="text-xs font-bold text-white">{hud.nearestInteraction.label}</div>
              <div className="text-[11px] text-zinc-300">{hud.nearestInteraction.sublabel}</div>
            </div>
          </button>
        </div>
      )}

      {/* Hotbar (Adapts cleanly between Desktop and Phone/Tablet Touch layouts) */}
      {hudVisible && !activeHouseSession ? (
        <div
          className={`fixed left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5 ${
            isTouchMode
              ? viewport.isPortrait
                ? 'bottom-40 max-w-[94vw]'
                : 'bottom-3 max-w-[calc(100vw-310px)]'
              : 'bottom-4'
          }`}
        >
          <div
            className={`flex flex-wrap items-center justify-center gap-2 font-medium text-zinc-300 drop-shadow ${
              isTouchMode ? 'text-[10px]' : 'text-[10px]'
            }`}
          >
            <span>
              Rucksack {getBackpackCount(gameState.backpack)}/{getBackpackCapacity(gameState)}
            </span>
              {!viewport.isCompactPhone && (
              <>
                <span>·</span>
                <button
                  onClick={() => {
                    setTabletTab('messages');
                    setTabletOpen(true);
                  }}
                  className="text-emerald-300 underline decoration-emerald-400/50 hover:text-white"
                >
                  Nachrichten
                  {(gameState.customerChats ?? []).filter((c) => c.unread).length > 0
                    ? ` (${(gameState.customerChats ?? []).filter((c) => c.unread).length})`
                    : ''}
                </button>
                <span>·</span>
                <button
                  onClick={() => {
                    setTabletTab('marketplace');
                    setTabletOpen(true);
                  }}
                  className="text-sky-300 underline decoration-sky-400/50 hover:text-white"
                >
                  Verkaufsmarkt
                </button>
                <span>·</span>
                <button
                  onClick={() => {
                    setTabletTab('orders');
                    setTabletOpen(true);
                  }}
                  className="underline decoration-white/30 hover:text-white"
                >
                  Aufträge
                </button>
                <span>·</span>
                <button
                  onClick={() => {
                    setTabletTab('factions');
                    setTabletOpen(true);
                  }}
                  className="text-red-200 underline decoration-red-400/50 hover:text-white"
                >
                  Benzie-Kartell
                </button>
                <span>·</span>
                <button
                  onClick={() => {
                    setTabletTab('empire');
                    setTabletOpen(true);
                  }}
                  className="underline decoration-white/30 hover:text-white"
                >
                  Geschäfte
                </button>
                <span>·</span>
              </>
            )}
            <span>·</span>
            <button
              onClick={() => {
                if (document.pointerLockElement) document.exitPointerLock();
                setGarageOpen(true);
              }}
              className="font-bold text-amber-300 underline decoration-amber-400/50 hover:text-amber-200"
            >
              Garage ({(gameState.ownedVehicles ?? []).length})
            </button>
            {!isTouchMode && (
              <>
                <span>·</span>
                <button
                  onClick={() => {
                    setTabletTab('map');
                    setTabletOpen(true);
                  }}
                  className="underline decoration-white/30 hover:text-white"
                >
                  Karte [M]
                </button>
              </>
            )}
          </div>

          <div
            className={`flex items-end ${
              isTouchMode ? 'gap-1.5 overflow-x-auto px-1' : 'gap-2'
            }`}
          >
            {Array.from({ length: 8 }).map((_, slotIdx) => {
              const isSelected = selectedSlot === slotIdx;
              const slotSize = isTouchMode ? (viewport.isCompactPhone ? 'h-10 w-10' : 'h-11 w-11') : 'h-14 w-14';
              if (slotIdx === 0) {
                const unreadMsgs = (gameState.customerChats ?? []).filter((c) => c.unread).length;
                return (
                  <button
                    key={slotIdx}
                    onClick={() => {
                      setSelectedSlot(0);
                      setTabletTab(unreadMsgs > 0 ? 'messages' : 'orders');
                      setTabletOpen(true);
                    }}
                    title="Smartphone / Tablet öffnen (1 oder Tab)"
                    className="group flex shrink-0 flex-col items-center"
                  >
                    <div
                      className={`relative flex ${slotSize} items-center justify-center rounded-lg border-2 bg-zinc-950/78 shadow-lg transition-colors ${
                        isSelected ? 'border-white bg-zinc-900/90' : 'border-white/20 hover:border-white/50'
                      }`}
                    >
                      <Smartphone className={isTouchMode ? 'h-5 w-5 text-sky-400' : 'h-7 w-7 text-sky-400'} />
                      {unreadMsgs > 0 && (
                        <span className="font-mono-num absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded bg-emerald-500 px-1 text-[10px] font-bold text-zinc-950 shadow">
                          {unreadMsgs}
                        </span>
                      )}
                    </div>
                    {!isTouchMode && (
                      <span className="font-mono-num mt-0.5 text-[11px] font-bold text-white drop-shadow">
                        1
                      </span>
                    )}
                  </button>
                );
              }

              const carried = carriedList[slotIdx - 1];
              const item = carried ? ITEMS[carried[0]] : undefined;
              const qty = carried ? carried[1] : 0;

              return (
                <button
                  key={slotIdx}
                  onClick={() => {
                    setSelectedSlot(slotIdx);
                    if (item && !isTouchMode) {
                      setTabletTab('inventory');
                      setTabletOpen(true);
                    }
                  }}
                  title={item ? `${item.name} (${qty}x)` : `Leerer Slot ${slotIdx + 1}`}
                  className="group flex shrink-0 flex-col items-center"
                >
                  <div
                    className={`relative flex ${slotSize} items-center justify-center rounded-lg border-2 bg-zinc-950/75 shadow-lg transition-colors ${
                      isSelected ? 'border-white bg-zinc-900/88' : 'border-white/20 hover:border-white/45'
                    }`}
                  >
                    {item && <HotbarItemIcon itemId={item.id} color={item.color} />}
                    {qty > 0 && (
                      <span className="font-mono-num absolute bottom-0.5 right-1 text-[10px] font-bold text-white drop-shadow">
                        {qty}
                      </span>
                    )}
                  </div>
                  {!isTouchMode && (
                    <span className="font-mono-num mt-0.5 text-[11px] font-bold text-zinc-200 drop-shadow">
                      {slotIdx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : !hudVisible ? (
        <button
          onClick={() => setHudVisible(true)}
          className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-zinc-800 bg-zinc-950/90 px-3 py-1.5 text-xs text-zinc-300 hover:text-white"
        >
          HUD einblenden (H)
        </button>
      ) : null}

      {/* Desktop Keybind Hints (strictly hidden on Touch devices) */}
      {hudVisible && !isTouchMode && (
        <div className="fixed bottom-4 right-4 z-20 flex flex-col items-start gap-1.5 text-xs font-medium text-zinc-100">
          <div className="flex items-center gap-2">
            <span className="font-mono-num flex h-5 min-w-5 items-center justify-center rounded bg-zinc-900/90 px-1.5 text-[11px] font-bold text-white ring-1 ring-white/25">
              E
            </span>
            <span className={hud.nearestInteraction ? 'font-bold text-emerald-300' : 'text-zinc-200'}>
              Interagieren
            </span>
          </div>
          {isMultiplayer && (
            <div className="flex items-center gap-2">
              <span className="font-mono-num flex h-5 min-w-5 items-center justify-center rounded bg-zinc-900/90 px-1.5 text-[11px] font-bold text-white ring-1 ring-white/25">
                F
              </span>
              <span className="text-zinc-200">Fahrzeug</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="font-mono-num flex h-5 min-w-5 items-center justify-center rounded bg-zinc-900/90 px-1.5 text-[11px] font-bold text-white ring-1 ring-white/25">
              Tab
            </span>
            <span className="text-zinc-200">Karte &amp; Handy</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono-num flex h-5 min-w-5 items-center justify-center rounded bg-zinc-900/90 px-1.5 text-[11px] font-bold text-white ring-1 ring-white/25">
              V
            </span>
            <span className="text-zinc-200">Kamera</span>
            <button
              onClick={() => setHudVisible(false)}
              className="ml-1 rounded bg-zinc-900/80 p-1 text-zinc-400 hover:text-white"
              title="HUD ausblenden (H)"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Adaptive Touchscreen Overlay (Smartphones & Tablets) */}
      {isTouchMode && hudVisible && !isModalOpen && (
        <TouchControlsOverlay
          touchInputRef={touchInputRef}
          viewport={viewport}
          isInVehicle={Boolean(activeVehicleObj)}
          canEnterNearestVehicle={canEnterNearestVehicle}
          nearestVehicleName={nearestMultiplayer.nearestVehicle?.name ?? null}
          isInsideHouse={Boolean(activeHouseSession)}
          cameraMode={hud.cameraMode}
          nearestInteraction={hud.nearestInteraction}
          nearbyPotOverlay={hud.nearbyPotOverlay}
          useActionLabel={touchUseAction?.label ?? null}
          onInteract={handleInteractTarget}
          onHarvestPot={(instId) => {
            if (activeHouseSession) handleHarvestHousePot(activeHouseSession.houseId, instId);
          }}
          onPickupPot={(instId) => {
            handleRemoveFurniture(instId, true);
          }}
          onUseItem={() => {
            touchUseAction?.run();
          }}
          onOpenInventory={() => {
            soundEngine.playClick();
            setActiveInteraction(null);
            setTabletTab('inventory');
            setTabletOpen(true);
          }}
          onOpenTablet={() => {
            soundEngine.playClick();
            setActiveInteraction(null);
            setTabletTab('orders');
            setTabletOpen(true);
          }}
        />
      )}

      {/* Interaction Modal */}
      {activeInteraction && (
        <InteractionModal
          target={activeInteraction}
          state={gameState}
          onClose={() => setActiveInteraction(null)}
          onExecuteDeal={handleExecuteDeal}
          onBuyWholesale={handleBuyWholesale}
          onBuyProperty={handleBuyProperty}
          onStartCraft={handleStartCraft}
          onTransferItem={handleTransferItem}
          onHireStaff={handleHireStaff}
          onLaunderCash={handleLaunderCash}
          onAtmTransfer={handleAtmTransfer}
          onDeliverOrder={handleDeliverOrder}
          onCartelAction={handleCartelAction}
          onStartDistrictQuest={handleStartDistrictQuest}
          onDefeatDistrictBenzie={handleDefeatDistrictBenzie}
        />
      )}

      {/* Save Slots Modal (Slots 1–3) */}
      {slotsModalOpen && (
        <SaveSlotsModal
          currentGameState={buildCurrentSnapshot()}
          activeSlotIndex={activeSlotIndex}
          onClose={() => setSlotsModalOpen(false)}
          onLoadGameState={handleLoadSlotState}
          onSaveToSlotSuccess={(slotIdx, meta) => {
            setActiveSlotIndexState(slotIdx);
            setActiveSlotName(meta.name);
            setLastSavedAt(meta.updatedAt);
          }}
          onNotify={pushToast}
        />
      )}

      {/* Shop Modal */}
      {activeShopModalId && (
        <ShopModal
          shopId={activeShopModalId}
          gameState={gameState}
          isMultiplayer={isMultiplayer}
          onClose={() => setActiveShopModalId(null)}
          onBuyShopItem={handleBuyShopItem}
        />
      )}

      {/* Apex Autohaus Dealership Modal */}
      {dealershipOpen && (
        <DealershipModal
          bank={gameState.bank}
          cash={gameState.cash}
          ownedCount={(gameState.ownedVehicles ?? []).length}
          onClose={() => setDealershipOpen(false)}
          onOpenGarage={() => {
            setDealershipOpen(false);
            setGarageOpen(true);
          }}
          onBuyVehicle={handleBuyVehicle}
        />
      )}

      {/* Personal Vehicle Garage & Keys Modal */}
      {garageOpen && (
        <GarageModal
          vehicles={gameState.ownedVehicles ?? []}
          isMultiplayer={isMultiplayer}
          myUserId={currentUser?.id}
          worldMembers={worldMembers}
          onClose={() => setGarageOpen(false)}
          onOpenDealership={() => {
            setGarageOpen(false);
            setDealershipOpen(true);
          }}
          onSpawnVehicle={handleSpawnVehicle}
          onStoreVehicle={handleStoreVehicle}
          onPaintVehicle={handlePaintVehicle}
          onSellVehicle={handleSellVehicle}
          onGrantKey={handleGrantVehicleKey}
          onRevokeKey={handleRevokeVehicleKey}
        />
      )}

      {/* House Purchase & 3D Preview Modal */}
      {activeHouseModalId && (
        <HouseModal
          houseId={activeHouseModalId}
          gameState={gameState}
          isMultiplayer={isMultiplayer}
          currentUserId={currentUser?.id}
          worldMembers={worldMembers}
          worldHouses={worldHouses}
          onClose={() => setActiveHouseModalId(null)}
          onBuyHouse={handleBuyHouse}
          onEnterOwnHouse={handleEnterOwnHouse}
          onVisitPlayerHouse={handleVisitPlayerHouse}
          onSetVisitPermission={handleSetVisitPermission}
        />
      )}

      {/* House Interior HUD, Furnishing, Blumentopf & Mixer */}
      {activeHouseSession && (
        <HouseInteriorHud
          session={activeHouseSession}
          gameState={gameState}
          furniture={activeHouseFurniture}
          currentFloor={hud.houseFloor ?? 0}
          currentRoom={hud.houseRoom ?? 'Innenraum'}
          placementTool={placementTool}
          isOwner={
            activeHouseSession.ownerUserId === 'solo' ||
            (Boolean(currentUser?.id) && activeHouseSession.ownerUserId === currentUser?.id)
          }
          isMultiplayer={isMultiplayer}
          currentUserId={currentUser?.id}
          worldMembers={worldMembers}
          activePotInstanceId={activePotId}
          activeMixerInstanceId={activeMixerId}
          onExitHouse={handleExitHouse}
          onSelectFloor={(fl) => {
            teleportInteriorFloorRef.current = fl;
          }}
          onChangePlacementTool={setPlacementTool}
          onTriggerPlaceBeforeMe={() => {
            placeBeforeMeTriggerRef.current += 1;
          }}
          onRemoveFurniture={handleRemoveFurniture}
          onFillPotSoil={handleFillPotSoil}
          onClosePotModal={() => setActivePotId(null)}
          onCloseMixerModal={() => setActiveMixerId(null)}
          onPlantSeed={handlePlantHousePot}
          onHarvestPot={handleHarvestHousePot}
          onRunMixer={handleRunHouseMixer}
          onSetVisitPermission={handleSetVisitPermission}
          nearbyPotOverlay={hud.nearbyPotOverlay}
          isTouchMode={isTouchMode}
        />
      )}

      {/* Simulator Tablet OS */}
      {tabletOpen && (
        <SimulatorTablet
          activeTab={tabletTab}
          setActiveTab={setTabletTab}
          state={gameState}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerYaw={hud.playerYaw}
          currentDistrict={hud.district}
          minimapEntities={hud.minimapEntities}
          timeScale={timeScale}
          setTimeScale={setTimeScale}
          onClose={() => setTabletOpen(false)}
          onBuyProperty={handleBuyProperty}
          onBuyUpgrade={handleBuyUpgrade}
          onBuyWholesale={handleBuyWholesale}
          onStartCraft={handleStartCraft}
          onHireStaff={handleHireStaff}
          onLaunderCash={handleLaunderCash}
          onTerritoryCampaign={handleTerritoryCampaign}
          onStartDistrictQuest={handleStartDistrictQuest}
          onDefeatDistrictBenzie={handleDefeatDistrictBenzie}
          onOpenHouseModal={(hid) => setActiveHouseModalId(hid)}
          onRespondCustomerChat={handleRespondCustomerChat}
          onMarkCustomerChatsRead={handleMarkCustomerChatsRead}
          onCreateMarketListing={handleCreateMarketListing}
          onUpdateMarketListing={handleUpdateMarketListing}
          onCancelMarketListing={handleCancelMarketListing}
          onManualSave={handleManualSave}
          onResetSave={() => {
            if (isMultiplayer) {
              pushToast('Zurücksetzen ist nur über die Welt-Lobby für Admins verfügbar.', 'info');
              return;
            }
            clearSaveStorage();
            const fresh = createInitialGameState();
            gameStateRef.current = fresh;
            setGameState(fresh);
            setActiveHouseSession(null);
            teleportTargetRef.current = { x: -13, z: -39.6 };
            setTabletOpen(false);
            pushToast('Neues Imperium gestartet.', 'info');
          }}
          onToggleSound={() => {
            setGameState((prev) => {
              const nextSound = !prev.soundEnabled;
              soundEngine.setEnabled(nextSound);
              return { ...prev, soundEnabled: nextSound };
            });
          }}
          onFastTravel={(x, z) => {
            const targetDist = getDistrictAt(x, z);
            const businessUnlocked = isDistrictBusinessUnlocked(gameStateRef.current, targetDist);
            if (activeHouseSessionRef.current) {
              handleExitHouse();
            }
            teleportTargetRef.current = { x, z };
            pushToast(
              businessUnlocked
                ? `Schnellreise nach ${DISTRICTS[targetDist].name} abgeschlossen.`
                : `Schnellreise nach ${DISTRICTS[targetDist].name} (Erkundung frei · Handel noch gesperrt).`,
              'info'
            );
          }}
        />
      )}

      {/* In-Game Friends Modal */}
      {inGameFriendsOpen && isMultiplayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <h2 className="font-['Chakra_Petch'] text-lg font-bold text-white">
                Freunde &amp; Einladungen
              </h2>
              <button
                onClick={() => setInGameFriendsOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-6">
              <FriendsDrawer
                friends={friends}
                incomingRequests={incomingRequests}
                outgoingRequests={outgoingRequests}
                worldInvites={worldInvites}
                activeWorldIdForInvite={activeWorld?.id ?? null}
                activeWorldNameForInvite={activeWorld?.name ?? null}
                onRefreshAll={refreshHubData}
                onJoinWorldById={async (wid) => {
                  setInGameFriendsOpen(false);
                  await handleEnterWorld(wid);
                }}
                onNotify={pushToast}
              />
            </div>
          </div>
        </div>
      )}

      {/* Player-to-Player Trade Modal */}
      {(tradeTarget || incomingTrade) && (
        <PlayerTradeModal
          targetPlayer={tradeTarget}
          myCash={gameState.cash}
          myBackpack={gameState.backpack}
          incomingTrade={incomingTrade}
          onClose={() => setTradeTarget(null)}
          onSendOffer={(payload) => multiplayerClient.sendTradeOffer(payload)}
          onRespondIncoming={(tradeId, accept) => {
            multiplayerClient.respondTradeOffer(tradeId, accept);
            setIncomingTrade(null);
          }}
        />
      )}
    </div>
  );
}
