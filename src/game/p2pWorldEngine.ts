import {
  CARTEL_NPCS,
  DISTRICTS,
  DISTRICT_ORDER,
  FACTIONS,
  ITEMS,
  NPC_CUSTOMERS,
  PROPERTIES,
  RECIPES,
  SUPPLIERS,
  UPGRADES,
  WORLD_HALF_SIZE,
  computeMixingResult,
  createInitialDistrictQuests,
  createInitialGameState,
  getBackpackCapacity,
  getBackpackCount,
  getDistrictAt,
  getRankTitle,
} from './gameData';
import {
  addItemToBackpack,
  awardXp,
  computeDealAcceptance,
  defeatDistrictBenzie,
  evaluateBenzieStory,
  evaluateDistrictQuests,
  evaluateDistrictUnlocks,
  evaluateMissions,
  generateDynamicOrder,
  getDistrictNoInfluenceMessage,
  getOwnedPropertyTotalIncome,
  isDistrictBusinessUnlocked,
  removeItemFromBackpack,
  shiftDistrictInfluence,
  startDistrictQuest,
} from './gameLogic';
import {
  cancelMarketListing,
  completeOrderDelivery,
  createDefaultMarketDemand,
  createMarketListing,
  fluctuateMarketDemand,
  generateCustomerOrderThread,
  markCustomerThreadsRead,
  negotiateCustomerThread,
  simulateMarketplaceTick,
  updateMarketListing,
} from './phoneApps';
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
} from './housesData';
import { SHOP_BY_ID } from './shopsData';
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
} from './vehiclesData';
import type {
  DistrictId,
  GameState,
  PlacedFurnitureItem,
  PlayerHouseState,
  TerritoryControlState,
} from './types';
import type {
  ChatMessageEntry,
  CityProgressPreset,
  PlayerWorldState,
  RemotePlayerPresence,
  SharedWorldState,
  TradeOfferPayload,
  UserAccount,
  WorldActionPayload,
  WorldDifficulty,
  WorldHouseInstance,
  WorldMemberSummary,
  WorldPreviewTheme,
  WorldRole,
  WorldSummary,
  WorldVehicleState,
} from './multiplayerTypes';

const WORLD_DATA_PREFIX = 'syndicat_p2p_world_';
const WORLD_INDEX_KEY = 'syndicat_p2p_world_index_v2';

function makeId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    }
  } catch {
    // Fallback below
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function addPack(bp: Record<string, number>, itemId: string, qty: number): Record<string, number> {
  if (qty <= 0) return { ...bp };
  return { ...bp, [itemId]: (bp[itemId] ?? 0) + qty };
}

function removePack(bp: Record<string, number>, itemId: string, qty: number): Record<string, number> {
  const rem = Math.max(0, (bp[itemId] ?? 0) - qty);
  const next = { ...bp };
  if (rem === 0) delete next[itemId];
  else next[itemId] = rem;
  return next;
}

function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export interface PersistedP2PWorld {
  world: WorldSummary;
  members: WorldMemberSummary[];
  shared: SharedWorldState;
  players: Record<string, PlayerWorldState>;
  ownedVehicles: OwnedVehicleRecord[];
  chatHistory: ChatMessageEntry[];
  kickedUserIds: string[];
}

export interface P2PEngineCallbacks {
  emitWorldSnapshot: (worldId: string, shared: SharedWorldState) => void;
  emitPlayerSync: (worldId: string, userId: string, player: PlayerWorldState) => void;
  emitPresenceUpdated: (worldId: string, players: RemotePlayerPresence[]) => void;
  emitLobbyUpdated: (worldId: string) => void;
  emitToastToUser: (worldId: string, userId: string, text: string, tone: 'success' | 'warn' | 'info') => void;
  emitToastToRoom: (worldId: string, text: string, tone: 'success' | 'warn' | 'info') => void;
  emitSuspiciousPulse: (worldId: string, userId: string, severity: number, label: string) => void;
  emitTeleportUser: (worldId: string, userId: string, x: number, z: number) => void;
  emitChatMessage: (worldId: string, entry: ChatMessageEntry) => void;
  emitTradeIncoming: (worldId: string, toUserId: string, trade: TradeOfferPayload) => void;
  emitKicked: (worldId: string, userId: string) => void;
  emitWorldDeleted: (worldId: string) => void;
}

export function buildInitialSharedWorldState(preset: CityProgressPreset = 'neu'): SharedWorldState {
  const base = createInitialGameState();
  if (preset === 'erweitert') {
    base.day = 3;
    base.properties.kiosk_harbor = { ...base.properties.kiosk_harbor, owned: true };
  } else if (preset === 'voll') {
    base.day = 7;
    for (const k of Object.keys(base.properties)) {
      base.properties[k] = { ...base.properties[k], owned: true };
    }
    for (const id of DISTRICT_ORDER) {
      base.territoryControl[id] = {
        ...base.territoryControl[id],
        unlocked: true,
        dominantFaction: 'player',
        influences: { ...base.territoryControl[id].influences, player: 80, benzie: 10 },
      };
    }
  }
  return {
    day: base.day,
    timeOfDay: base.timeOfDay,
    properties: base.properties,
    worldHouses: [],
    activeBatches: base.activeBatches,
    orders: base.orders,
    completedMissionIds: base.completedMissionIds,
    activeMissionIndex: base.activeMissionIndex,
    benzieRep: base.benzieRep,
    benzieStoryChapter: base.benzieStoryChapter,
    completedStoryChapters: base.completedStoryChapters,
    factionRelations: base.factionRelations,
    territoryControl: base.territoryControl,
    marketMultiplier: base.marketMultiplier,
    marketDemand: base.marketDemand ?? createDefaultMarketDemand(),
    npcLoyalty: base.npcLoyalty,
    npcLastDealTime: base.npcLastDealTime,
    stats: base.stats,
    vehicles: [],
  };
}

export function buildInitialPlayerWorldState(
  user: UserAccount,
  role: WorldRole,
  startingCash: number,
  cityProgress: CityProgressPreset
): PlayerWorldState {
  const houses = createInitialPlayerHouses();
  const initialBase = createInitialGameState();
  return {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarColor: user.avatarColor,
    role,
    x: -13,
    y: 0,
    z: -39.6,
    yaw: Math.PI / 2 - 0.04,
    cash: Math.max(0, Math.round(startingCash)),
    bank: 450,
    xp: 0,
    level: 1,
    heat: 0,
    wantedStars: 0,
    stamina: 100,
    backpack: {},
    upgrades: {},
    districtQuests: createInitialDistrictQuests(cityProgress),
    houses,
    houseSession: null,
    vehicleId: null,
    ownedVehicles: [],
    customerChats: initialBase.customerChats ?? [],
    marketListings: [],
    marketSales: [],
  };
}

function buildSpawnedWorldVehicles(
  ownedVehicles: OwnedVehicleRecord[],
  existing: WorldVehicleState[]
): WorldVehicleState[] {
  const driverMap = new Map<string, { id: string | null; name: string | null }>();
  for (const v of existing) {
    driverMap.set(v.id, { id: v.driverUserId, name: v.driverName });
  }
  return ownedVehicles
    .filter((v) => v.isSpawned)
    .map((v) => {
      const stats = resolveVehicleStats(v.model);
      const drv = driverMap.get(v.id);
      return {
        id: v.id,
        catalogId: v.catalogId,
        name: v.name,
        model: v.model,
        color: v.color,
        x: v.posX,
        z: v.posZ,
        yaw: v.yaw,
        driverUserId: drv?.id ?? null,
        driverName: drv?.name ?? null,
        ownerUserId: v.ownerUserId,
        ownerName: v.ownerName,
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
}

function rebuildWorldHouses(players: Map<string, PlayerWorldState>): WorldHouseInstance[] {
  const out: WorldHouseInstance[] = [];
  for (const p of players.values()) {
    const houses = p.houses ?? {};
    for (const [houseId, h] of Object.entries(houses)) {
      if (!h.owned) continue;
      out.push({
        houseId,
        ownerUserId: p.userId,
        ownerName: p.displayName,
        furniture: h.furniture ?? [],
        allowedVisitors: h.allowedVisitors ?? [],
        isPublicToWorld: Boolean(h.isPublicToWorld),
      });
    }
  }
  return out;
}

export function composeGameState(shared: SharedWorldState, player: PlayerWorldState): GameState {
  const playerQuests = player.districtQuests ?? createInitialDistrictQuests('neu');
  const perPlayerTerritory = {} as Record<DistrictId, TerritoryControlState>;
  for (const id of DISTRICT_ORDER) {
    const tc = shared.territoryControl[id];
    const unlocked =
      id === 'downtown' || Boolean(playerQuests[id]?.unlocked && playerQuests[id]?.benzieDefeated);
    perPlayerTerritory[id] = {
      ...tc,
      unlocked,
    };
  }
  return {
    cash: player.cash,
    bank: player.bank,
    xp: player.xp,
    level: player.level,
    day: shared.day,
    timeOfDay: shared.timeOfDay,
    heat: player.heat,
    wantedStars: player.wantedStars,
    stamina: player.stamina,
    backpack: { ...player.backpack },
    upgrades: { ...player.upgrades },
    properties: shared.properties,
    activeBatches: shared.activeBatches,
    orders: shared.orders,
    completedMissionIds: shared.completedMissionIds,
    activeMissionIndex: shared.activeMissionIndex,
    benzieRep: shared.benzieRep,
    benzieStoryChapter: shared.benzieStoryChapter,
    completedStoryChapters: shared.completedStoryChapters,
    factionRelations: shared.factionRelations,
    territoryControl: perPlayerTerritory,
    districtQuests: playerQuests,
    houses: player.houses ?? createInitialPlayerHouses(),
    stats: shared.stats,
    marketMultiplier: shared.marketMultiplier,
    marketDemand: shared.marketDemand ?? createDefaultMarketDemand(),
    customerChats: player.customerChats ?? [],
    marketListings: player.marketListings ?? [],
    marketSales: player.marketSales ?? [],
    npcLoyalty: shared.npcLoyalty,
    npcLastDealTime: shared.npcLastDealTime,
    soundEnabled: true,
    lastSavedAt: Date.now(),
  };
}

export function listSavedP2PWorldSummaries(): WorldSummary[] {
  try {
    const raw = localStorage.getItem(WORLD_INDEX_KEY);
    if (!raw) return [];
    const ids = JSON.parse(raw) as string[];
    const list: WorldSummary[] = [];
    for (const id of ids) {
      const w = loadPersistedWorld(id);
      if (w) list.push(w.world);
    }
    return list.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  } catch {
    return [];
  }
}

export function loadPersistedWorld(worldId: string): PersistedP2PWorld | null {
  try {
    const raw = localStorage.getItem(`${WORLD_DATA_PREFIX}${worldId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedP2PWorld;
    if (!parsed?.world || !parsed?.shared) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedWorld(data: PersistedP2PWorld): void {
  try {
    localStorage.setItem(`${WORLD_DATA_PREFIX}${data.world.id}`, JSON.stringify(data));
    const idxRaw = localStorage.getItem(WORLD_INDEX_KEY);
    const ids: string[] = idxRaw ? (JSON.parse(idxRaw) as string[]) : [];
    if (!ids.includes(data.world.id)) {
      ids.push(data.world.id);
      localStorage.setItem(WORLD_INDEX_KEY, JSON.stringify(ids));
    }
  } catch (err) {
    console.warn('P2P world save failed:', err);
  }
}

export function deletePersistedWorld(worldId: string): void {
  try {
    localStorage.removeItem(`${WORLD_DATA_PREFIX}${worldId}`);
    const idxRaw = localStorage.getItem(WORLD_INDEX_KEY);
    if (idxRaw) {
      const ids = (JSON.parse(idxRaw) as string[]).filter((id) => id !== worldId);
      localStorage.setItem(WORLD_INDEX_KEY, JSON.stringify(ids));
    }
  } catch {
    // Ignore storage error
  }
}

export function findSavedWorldByInviteCode(code: string): PersistedP2PWorld | null {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  try {
    const idxRaw = localStorage.getItem(WORLD_INDEX_KEY);
    const ids: string[] = idxRaw ? (JSON.parse(idxRaw) as string[]) : [];
    for (const id of ids) {
      const data = loadPersistedWorld(id);
      if (data && data.world.inviteCode.toUpperCase() === clean) return data;
    }
  } catch {
    // Ignore
  }
  return null;
}

export class P2PWorldEngine {
  private callbacks: P2PEngineCallbacks;
  public active: {
    world: WorldSummary;
    members: Map<string, WorldMemberSummary>;
    shared: SharedWorldState;
    players: Map<string, PlayerWorldState>;
    onlineUserIds: Set<string>;
    movingFlags: Map<string, boolean>;
    pendingTrades: Map<string, TradeOfferPayload>;
    processedPurchaseRequestIds: Set<string>;
    ownedVehicles: OwnedVehicleRecord[];
    chatHistory: ChatMessageEntry[];
    kickedUserIds: Set<string>;
  } | null = null;

  private tickHandle: number | null = null;
  private saveTimer: number | null = null;

  constructor(callbacks: P2PEngineCallbacks) {
    this.callbacks = callbacks;
  }

  public createWorld(
    owner: UserAccount,
    opts: {
      name: string;
      description: string;
      visibility: 'public' | 'private';
      maxPlayers: number;
      difficulty: WorldDifficulty;
      startingCash: number;
      cityProgress: CityProgressPreset;
      cheatsEnabled: boolean;
      previewTheme: WorldPreviewTheme;
    }
  ): PersistedP2PWorld {
    const worldId = makeId('world');
    const inviteCode = makeInviteCode();
    const now = Date.now();
    const summary: WorldSummary = {
      id: worldId,
      name: opts.name.trim().slice(0, 42) || 'Syndicat Welt',
      description: opts.description.trim().slice(0, 180),
      ownerId: owner.id,
      ownerName: owner.displayName,
      visibility: opts.visibility,
      maxPlayers: Math.max(2, Math.min(16, Math.round(opts.maxPlayers || 8))),
      onlineCount: 1,
      memberCount: 1,
      difficulty: opts.difficulty,
      startingCash: Math.max(0, Math.round(opts.startingCash)),
      cityProgress: opts.cityProgress,
      cheatsEnabled: Boolean(opts.cheatsEnabled),
      previewTheme: opts.previewTheme,
      inviteCode,
      createdAt: now,
      lastPlayedAt: now,
      myRole: 'besitzer',
      isOnline: true,
    };
    const shared = buildInitialSharedWorldState(opts.cityProgress);
    const ownerPlayer = buildInitialPlayerWorldState(owner, 'besitzer', opts.startingCash, opts.cityProgress);
    const ownerMember: WorldMemberSummary = {
      userId: owner.id,
      username: owner.username,
      displayName: owner.displayName,
      avatarColor: owner.avatarColor,
      role: 'besitzer',
      online: true,
      joinedAt: now,
      level: 1,
    };
    const data: PersistedP2PWorld = {
      world: summary,
      members: [ownerMember],
      shared,
      players: { [owner.id]: ownerPlayer },
      ownedVehicles: [],
      chatHistory: [],
      kickedUserIds: [],
    };
    savePersistedWorld(data);
    return data;
  }

  public startHostRoom(worldId: string, hostUser: UserAccount): boolean {
    const persisted = loadPersistedWorld(worldId);
    if (!persisted) return false;

    const members = new Map<string, WorldMemberSummary>();
    for (const m of persisted.members) {
      members.set(m.userId, { ...m, online: m.userId === hostUser.id });
    }
    const players = new Map<string, PlayerWorldState>();
    for (const [uid, p] of Object.entries(persisted.players)) {
      const ownedForPlayer = (persisted.ownedVehicles ?? []).filter((v) => v.ownerUserId === uid);
      players.set(uid, { ...p, ownedVehicles: ownedForPlayer, vehicleId: null, houseSession: null });
    }
    if (!players.has(hostUser.id)) {
      players.set(
        hostUser.id,
        buildInitialPlayerWorldState(hostUser, 'besitzer', persisted.world.startingCash, persisted.world.cityProgress)
      );
    }
    if (!members.has(hostUser.id)) {
      members.set(hostUser.id, {
        userId: hostUser.id,
        username: hostUser.username,
        displayName: hostUser.displayName,
        avatarColor: hostUser.avatarColor,
        role: 'besitzer',
        online: true,
        joinedAt: Date.now(),
        level: players.get(hostUser.id)?.level ?? 1,
      });
    }

    const ownedVehicles = (persisted.ownedVehicles ?? []).map((v) => ({ ...v }));
    const shared: SharedWorldState = {
      ...persisted.shared,
      worldHouses: rebuildWorldHouses(players),
      vehicles: buildSpawnedWorldVehicles(ownedVehicles, []),
    };

    this.active = {
      world: { ...persisted.world, onlineCount: 1, isOnline: true, lastPlayedAt: Date.now() },
      members,
      shared,
      players,
      onlineUserIds: new Set([hostUser.id]),
      movingFlags: new Map(),
      pendingTrades: new Map(),
      processedPurchaseRequestIds: new Set(),
      ownedVehicles,
      chatHistory: [...(persisted.chatHistory ?? [])].slice(-60),
      kickedUserIds: new Set(persisted.kickedUserIds ?? []),
    };

    this.startTickLoop();
    this.scheduleSave(true);
    return true;
  }

  public stopHostRoom(): void {
    if (this.tickHandle !== null) {
      window.clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.active) {
      this.flushSave();
      this.active = null;
    }
  }

  private startTickLoop(): void {
    if (this.tickHandle !== null) window.clearInterval(this.tickHandle);
    let tickCount = 0;
    this.tickHandle = window.setInterval(() => {
      if (!this.active) return;
      tickCount++;
      const now = Date.now();
      const s = this.active.shared;

      // Advance world clock smoothly (1 real sec = ~0.015 in-game hours)
      s.timeOfDay += 0.015;
      if (s.timeOfDay >= 24) {
        s.timeOfDay -= 24;
        s.day += 1;
        // Daily passive income split among online members
        const incObj = getOwnedPropertyTotalIncome({
          ...composeGameState(s, Array.from(this.active.players.values())[0]),
          properties: s.properties,
        });
        const totalIncome = incObj.passiveIncome + incObj.dealerIncome + incObj.territoryTribute;
        if (totalIncome > 0) {
          const share = Math.round(totalIncome / Math.max(1, this.active.onlineUserIds.size));
          for (const uid of this.active.onlineUserIds) {
            const p = this.active.players.get(uid);
            if (p) {
              p.bank += share;
              this.callbacks.emitPlayerSync(this.active.world.id, uid, p);
              this.callbacks.emitToastToUser(
                this.active.world.id,
                uid,
                `Tag ${s.day}: Tageseinnahmen +$${share} aufs Bankkonto.`,
                'success'
              );
            }
          }
        }
      }

      // Complete ready crafting batches
      let sharedDirty = false;
      const remaining: typeof s.activeBatches = [];
      for (const batch of s.activeBatches) {
        if (now >= batch.startedAt + batch.durationSec * 1000) {
          const prop = s.properties[batch.propertyId];
          if (prop) {
            prop.storedItems[batch.outputItemId] =
              (prop.storedItems[batch.outputItemId] ?? 0) + batch.outputQty;
          }
          sharedDirty = true;
          this.callbacks.emitToastToRoom(
            this.active.world.id,
            `Produktion fertig: +${batch.outputQty}× ${ITEMS[batch.outputItemId]?.name ?? batch.outputItemId}`,
            'success'
          );
        } else {
          remaining.push(batch);
        }
      }
      if (sharedDirty) {
        s.activeBatches = remaining;
      }

      // Prune expired vehicle key permissions every 10s
      if (tickCount % 10 === 0) {
        let permChanged = false;
        for (const v of this.active.ownedVehicles) {
          const before = v.permissions.length;
          v.permissions = v.permissions.filter((perm) => perm.expiresAt === null || perm.expiresAt > now);
          if (v.permissions.length !== before) permChanged = true;
        }
        if (permChanged) {
          this.syncVehiclesToAll();
          sharedDirty = true;
        }
      }

      // Dynamic market demand + online players' marketplace sales & incoming customer messages
      if (tickCount % 8 === 0) {
        if (tickCount % 24 === 0) {
          s.marketDemand = fluctuateMarketDemand(s.marketDemand);
          sharedDirty = true;
        }
        for (const uid of this.active.onlineUserIds) {
          const p = this.active.players.get(uid);
          if (!p || p.role === 'besucher') continue;

          let playerDirty = false;
          const composed = composeGameState(s, p);
          const mktRes = simulateMarketplaceTick(composed, now);
          if (mktRes.salesMade.length > 0 || mktRes.next.marketListings !== composed.marketListings) {
            this.applyEvaluationsAndWriteBack(p, mktRes.next);
            playerDirty = true;
            if (mktRes.salesMade.length > 0) {
              sharedDirty = true;
              for (const sale of mktRes.salesMade) {
                this.callbacks.emitToastToUser(
                  this.active.world.id,
                  uid,
                  `Verkaufsmarkt: ${sale.quantitySold}× ${ITEMS[sale.itemId]?.name ?? sale.itemId} an ${sale.buyerName} verkauft (+$${sale.totalEarned})!`,
                  'success'
                );
              }
            }
          }

          if (tickCount % 16 === 0) {
            const curChats = p.customerChats ?? [];
            const activeChatsCount = curChats.filter(
              (c) => c.status === 'pending' || c.status === 'negotiating'
            ).length;
            if (activeChatsCount < 4 && Math.random() < 0.45) {
              const latestGs = composeGameState(s, p);
              const generated = generateCustomerOrderThread(latestGs, now);
              if (generated) {
                p.customerChats = [generated, ...curChats].slice(0, 20);
                playerDirty = true;
                this.callbacks.emitToastToUser(
                  this.active.world.id,
                  uid,
                  `Neue Kunden-Nachricht von ${generated.npcName} (${generated.quantity}× ${ITEMS[generated.itemId]?.name ?? generated.itemId})`,
                  'info'
                );
              }
            }
          }

          if (playerDirty) {
            this.callbacks.emitPlayerSync(this.active.world.id, uid, p);
          }
        }
      }

      // Broadcast world snapshot on changes or every 5s for clock sync
      if (sharedDirty || tickCount % 5 === 0) {
        this.callbacks.emitWorldSnapshot(this.active.world.id, s);
      }

      if (tickCount % 15 === 0) {
        this.flushSave();
      }
    }, 1000);
  }

  public scheduleSave(immediate = false): void {
    if (!this.active) return;
    if (immediate) {
      this.flushSave();
      return;
    }
    if (this.saveTimer !== null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      this.flushSave();
    }, 800);
  }

  public flushSave(): void {
    if (!this.active) return;
    const playersObj: Record<string, PlayerWorldState> = {};
    for (const [uid, p] of this.active.players.entries()) {
      playersObj[uid] = { ...p };
    }
    this.active.world.lastPlayedAt = Date.now();
    this.active.world.memberCount = this.active.members.size;
    this.active.world.onlineCount = this.active.onlineUserIds.size;
    savePersistedWorld({
      world: this.active.world,
      members: Array.from(this.active.members.values()),
      shared: this.active.shared,
      players: playersObj,
      ownedVehicles: this.active.ownedVehicles,
      chatHistory: this.active.chatHistory.slice(-60),
      kickedUserIds: Array.from(this.active.kickedUserIds),
    });
  }

  public joinPlayer(
    user: UserAccount,
    isReconnect = false
  ): { ok: true; player: PlayerWorldState; world: WorldSummary } | { ok: false; error: string } {
    if (!this.active) return { ok: false, error: 'Keine aktive Host-Welt.' };
    if (this.active.kickedUserIds.has(user.id) && user.id !== this.active.world.ownerId) {
      return { ok: false, error: 'Du wurdest aus dieser Welt entfernt.' };
    }
    if (!this.active.onlineUserIds.has(user.id) && this.active.onlineUserIds.size >= this.active.world.maxPlayers) {
      return { ok: false, error: 'Diese Welt ist bereits voll.' };
    }

    let player = this.active.players.get(user.id);
    const existingMember = this.active.members.get(user.id);
    const role: WorldRole =
      user.id === this.active.world.ownerId
        ? 'besitzer'
        : existingMember?.role ?? 'mitglied';

    if (!player) {
      player = buildInitialPlayerWorldState(
        user,
        role,
        this.active.world.startingCash,
        this.active.world.cityProgress
      );
      this.active.players.set(user.id, player);
    } else {
      player.displayName = user.displayName;
      player.username = user.username;
      player.avatarColor = user.avatarColor;
      player.role = role;
      player.ownedVehicles = this.active.ownedVehicles.filter((v) => v.ownerUserId === user.id);
    }

    this.active.members.set(user.id, {
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarColor: user.avatarColor,
      role,
      online: true,
      joinedAt: existingMember?.joinedAt ?? Date.now(),
      lastPos: { x: player.x, z: player.z },
      level: player.level,
    });
    this.active.onlineUserIds.add(user.id);
    this.active.world.onlineCount = this.active.onlineUserIds.size;
    this.active.world.memberCount = this.active.members.size;
    this.active.shared.worldHouses = rebuildWorldHouses(this.active.players);

    if (!isReconnect) {
      this.postSystemChat(`${user.displayName} ist der Welt beigetreten.`);
    }
    this.callbacks.emitPresenceUpdated(this.active.world.id, this.getRemotePresenceList());
    this.callbacks.emitLobbyUpdated(this.active.world.id);
    this.scheduleSave();

    return { ok: true, player, world: { ...this.active.world, myRole: role } };
  }

  public leavePlayer(userId: string): void {
    if (!this.active) return;
    const p = this.active.players.get(userId);
    if (p?.vehicleId) {
      this.exitVehicle(userId, p.x, p.z);
    }
    if (p) p.houseSession = null;
    this.active.onlineUserIds.delete(userId);
    this.active.movingFlags.delete(userId);
    const member = this.active.members.get(userId);
    if (member) {
      member.online = false;
      this.postSystemChat(`${member.displayName} hat die Welt verlassen.`);
    }
    this.active.world.onlineCount = this.active.onlineUserIds.size;
    this.callbacks.emitPresenceUpdated(this.active.world.id, this.getRemotePresenceList());
    this.callbacks.emitLobbyUpdated(this.active.world.id);
    this.scheduleSave();
  }

  public updatePlayerTransform(
    userId: string,
    payload: { x: number; y: number; z: number; yaw: number; stamina: number; moving: boolean }
  ): RemotePlayerPresence | null {
    if (!this.active) return null;
    const p = this.active.players.get(userId);
    if (!p) return null;
    const lim = WORLD_HALF_SIZE + 80;
    p.x = Math.max(-lim, Math.min(lim, Number(payload.x) || 0));
    p.y = Math.max(-5, Math.min(80, Number(payload.y) || 0));
    p.z = Math.max(-lim, Math.min(lim, Number(payload.z) || 0));
    p.yaw = Number(payload.yaw) || 0;
    p.stamina = Math.max(0, Math.min(100, Number(payload.stamina) || 0));
    this.active.movingFlags.set(userId, Boolean(payload.moving));
    const member = this.active.members.get(userId);
    if (member) member.lastPos = { x: p.x, z: p.z };

    return {
      userId: p.userId,
      username: p.username,
      displayName: p.displayName,
      avatarColor: p.avatarColor,
      role: p.role,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      level: p.level,
      wantedStars: p.wantedStars,
      vehicleId: p.vehicleId,
      houseSession: p.houseSession ?? null,
      moving: Boolean(payload.moving),
    };
  }

  public getRemotePresenceList(): RemotePlayerPresence[] {
    if (!this.active) return [];
    const out: RemotePlayerPresence[] = [];
    for (const uid of this.active.onlineUserIds) {
      const p = this.active.players.get(uid);
      if (!p) continue;
      out.push({
        userId: p.userId,
        username: p.username,
        displayName: p.displayName,
        avatarColor: p.avatarColor,
        role: p.role,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        level: p.level,
        wantedStars: p.wantedStars,
        vehicleId: p.vehicleId,
        houseSession: p.houseSession ?? null,
        moving: this.active.movingFlags.get(uid) ?? false,
      });
    }
    return out;
  }

  public enterVehicle(
    userId: string,
    vehicleId: string
  ): { ok: boolean; error?: string; vehicle?: WorldVehicleState } {
    if (!this.active) return { ok: false, error: 'Keine aktive Welt.' };
    const p = this.active.players.get(userId);
    const v = this.active.ownedVehicles.find((item) => item.id === vehicleId);
    const wv = this.active.shared.vehicles.find((item) => item.id === vehicleId);
    if (!p || !v || !wv || !v.isSpawned) {
      return { ok: false, error: LOCKED_VEHICLE_MESSAGE };
    }
    if (!isVehicleAccessAllowed(v, userId)) {
      this.callbacks.emitToastToUser(this.active.world.id, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
      return { ok: false, error: LOCKED_VEHICLE_MESSAGE };
    }
    if (wv.driverUserId && wv.driverUserId !== userId) {
      return { ok: false, error: `Dieses Fahrzeug wird gerade von ${wv.driverName} gefahren.` };
    }
    if (p.vehicleId && p.vehicleId !== vehicleId) {
      this.exitVehicle(userId, p.x, p.z);
    }
    wv.driverUserId = p.userId;
    wv.driverName = p.displayName;
    p.vehicleId = v.id;
    this.callbacks.emitPlayerSync(this.active.world.id, userId, p);
    this.callbacks.emitWorldSnapshot(this.active.world.id, this.active.shared);
    this.callbacks.emitPresenceUpdated(this.active.world.id, this.getRemotePresenceList());
    this.scheduleSave();
    return { ok: true, vehicle: wv };
  }

  public exitVehicle(userId: string, x?: number, z?: number): void {
    if (!this.active) return;
    const p = this.active.players.get(userId);
    if (!p || !p.vehicleId) return;
    const wv = this.active.shared.vehicles.find((v) => v.id === p.vehicleId);
    if (wv && wv.driverUserId === userId) {
      wv.driverUserId = null;
      wv.driverName = null;
    }
    p.vehicleId = null;
    if (typeof x === 'number' && Number.isFinite(x)) p.x = x;
    if (typeof z === 'number' && Number.isFinite(z)) p.z = z;
    this.callbacks.emitPlayerSync(this.active.world.id, userId, p);
    this.callbacks.emitWorldSnapshot(this.active.world.id, this.active.shared);
    this.callbacks.emitPresenceUpdated(this.active.world.id, this.getRemotePresenceList());
    this.scheduleSave();
  }

  public updateVehicleTransform(
    userId: string,
    vehicleId: string,
    x: number,
    z: number,
    yaw: number
  ): boolean {
    if (!this.active) return false;
    const rec = this.active.ownedVehicles.find((v) => v.id === vehicleId);
    const wv = this.active.shared.vehicles.find((v) => v.id === vehicleId);
    if (!rec || !wv || wv.driverUserId !== userId) return false;
    const lim = WORLD_HALF_SIZE + 60;
    const nx = Math.max(-lim, Math.min(lim, Number(x) || 0));
    const nz = Math.max(-lim, Math.min(lim, Number(z) || 0));
    const ny = Number(yaw) || 0;
    rec.posX = nx;
    rec.posZ = nz;
    rec.yaw = ny;
    wv.x = nx;
    wv.z = nz;
    wv.yaw = ny;
    const p = this.active.players.get(userId);
    if (p) {
      p.x = nx;
      p.z = nz;
      p.yaw = ny;
    }
    return true;
  }

  private syncVehiclesToAll(): void {
    if (!this.active) return;
    this.active.shared.vehicles = buildSpawnedWorldVehicles(
      this.active.ownedVehicles,
      this.active.shared.vehicles
    );
    for (const p of this.active.players.values()) {
      p.ownedVehicles = this.active.ownedVehicles.filter((v) => v.ownerUserId === p.userId);
    }
  }

  public postSystemChat(message: string): ChatMessageEntry | null {
    if (!this.active) return null;
    const entry: ChatMessageEntry = {
      id: makeId('msg'),
      worldId: this.active.world.id,
      userId: 'system',
      username: 'System',
      role: 'system',
      message,
      createdAt: Date.now(),
    };
    this.active.chatHistory.push(entry);
    if (this.active.chatHistory.length > 60) {
      this.active.chatHistory = this.active.chatHistory.slice(-60);
    }
    this.callbacks.emitChatMessage(this.active.world.id, entry);
    return entry;
  }

  public postPlayerChat(userId: string, message: string): ChatMessageEntry | null {
    if (!this.active) return null;
    const p = this.active.players.get(userId);
    const text = String(message ?? '').trim().slice(0, 400);
    if (!p || !text) return null;

    if (text.startsWith('/')) {
      const [cmd, arg] = text.split(/\s+/);
      if (cmd === '/givecash') {
        this.executeAction(userId, { type: 'cheat_command', command: 'give_cash', amount: Number(arg || 2500) });
        return null;
      }
      if (cmd === '/unlockall') {
        this.executeAction(userId, { type: 'cheat_command', command: 'unlock_all' });
        return null;
      }
      if (cmd === '/clearheat') {
        this.executeAction(userId, { type: 'cheat_command', command: 'clear_heat' });
        return null;
      }
    }

    const entry: ChatMessageEntry = {
      id: makeId('msg'),
      worldId: this.active.world.id,
      userId: p.userId,
      username: p.displayName,
      role: p.role,
      message: text,
      createdAt: Date.now(),
    };
    this.active.chatHistory.push(entry);
    if (this.active.chatHistory.length > 60) {
      this.active.chatHistory = this.active.chatHistory.slice(-60);
    }
    this.callbacks.emitChatMessage(this.active.world.id, entry);
    this.scheduleSave();
    return entry;
  }

  public setMemberRole(actorUserId: string, targetUserId: string, nextRole: WorldRole): boolean {
    if (!this.active) return false;
    const actor = this.active.members.get(actorUserId);
    const target = this.active.members.get(targetUserId);
    if (!actor || !target || target.role === 'besitzer') return false;
    if (actor.role !== 'besitzer' && actor.role !== 'administrator') return false;
    if (!(['administrator', 'moderator', 'mitglied', 'besucher'] as WorldRole[]).includes(nextRole)) return false;

    target.role = nextRole;
    const p = this.active.players.get(targetUserId);
    if (p) {
      p.role = nextRole;
      this.callbacks.emitPlayerSync(this.active.world.id, targetUserId, p);
    }
    this.callbacks.emitLobbyUpdated(this.active.world.id);
    this.callbacks.emitToastToUser(
      this.active.world.id,
      targetUserId,
      `Deine Rolle wurde auf „${nextRole}“ geändert.`,
      'info'
    );
    this.scheduleSave();
    return true;
  }

  public kickMember(actorUserId: string, targetUserId: string): boolean {
    if (!this.active) return false;
    const actor = this.active.members.get(actorUserId);
    const target = this.active.members.get(targetUserId);
    if (!actor || !target || target.role === 'besitzer') return false;
    if (actor.role !== 'besitzer' && actor.role !== 'administrator' && actor.role !== 'moderator') return false;
    if (actor.role === 'moderator' && (target.role === 'administrator' || target.role === 'moderator')) return false;

    this.active.kickedUserIds.add(targetUserId);
    this.leavePlayer(targetUserId);
    this.active.members.delete(targetUserId);
    this.callbacks.emitKicked(this.active.world.id, targetUserId);
    this.callbacks.emitLobbyUpdated(this.active.world.id);
    this.scheduleSave();
    return true;
  }

  public proposeTrade(
    fromUserId: string,
    payload: {
      toUserId: string;
      offerItemId: string | null;
      offerQty: number;
      offerCash: number;
      requestItemId: string | null;
      requestQty: number;
      requestCash: number;
    }
  ): TradeOfferPayload {
    if (!this.active) throw new Error('Keine aktive Welt.');
    const from = this.active.players.get(fromUserId);
    const to = this.active.players.get(payload.toUserId);
    if (!from || !to) throw new Error('Spieler nicht gefunden.');
    if (payload.offerCash < 0 || payload.offerQty < 0) throw new Error('Ungültige Handelswerte.');
    if (from.cash < payload.offerCash) throw new Error('Nicht genug Bargeld.');
    if (payload.offerItemId && (from.backpack[payload.offerItemId] ?? 0) < payload.offerQty) {
      throw new Error('Nicht genug Ware im Rucksack.');
    }

    const trade: TradeOfferPayload = {
      id: makeId('trd'),
      worldId: this.active.world.id,
      fromUserId: from.userId,
      fromName: from.displayName,
      toUserId: to.userId,
      toName: to.displayName,
      offerItemId: payload.offerItemId,
      offerQty: Math.max(0, Math.round(payload.offerQty)),
      offerCash: Math.max(0, Math.round(payload.offerCash)),
      requestItemId: payload.requestItemId,
      requestQty: Math.max(0, Math.round(payload.requestQty)),
      requestCash: Math.max(0, Math.round(payload.requestCash)),
      createdAt: Date.now(),
    };
    this.active.pendingTrades.set(trade.id, trade);
    this.callbacks.emitTradeIncoming(this.active.world.id, to.userId, trade);
    this.callbacks.emitToastToUser(
      this.active.world.id,
      from.userId,
      `Handelsangebot an ${to.displayName} gesendet.`,
      'info'
    );
    return trade;
  }

  public respondTrade(tradeId: string, responderUserId: string, accept: boolean): void {
    if (!this.active) return;
    const trade = this.active.pendingTrades.get(tradeId);
    if (!trade || trade.toUserId !== responderUserId) return;
    this.active.pendingTrades.delete(tradeId);

    if (!accept) {
      this.callbacks.emitToastToUser(this.active.world.id, trade.fromUserId, `${trade.toName} hat den Handel abgelehnt.`, 'info');
      return;
    }

    const from = this.active.players.get(trade.fromUserId);
    const to = this.active.players.get(trade.toUserId);
    if (!from || !to) return;

    if (
      from.cash < trade.offerCash ||
      to.cash < trade.requestCash ||
      (trade.offerItemId && (from.backpack[trade.offerItemId] ?? 0) < trade.offerQty) ||
      (trade.requestItemId && (to.backpack[trade.requestItemId] ?? 0) < trade.requestQty)
    ) {
      this.callbacks.emitToastToUser(this.active.world.id, responderUserId, 'Handel fehlgeschlagen: Zu wenig Bargeld oder Ware.', 'warn');
      return;
    }

    from.cash = from.cash - trade.offerCash + trade.requestCash;
    to.cash = to.cash + trade.offerCash - trade.requestCash;
    if (trade.offerItemId && trade.offerQty > 0) {
      from.backpack = removePack(from.backpack, trade.offerItemId, trade.offerQty);
      to.backpack = addPack(to.backpack, trade.offerItemId, trade.offerQty);
    }
    if (trade.requestItemId && trade.requestQty > 0) {
      to.backpack = removePack(to.backpack, trade.requestItemId, trade.requestQty);
      from.backpack = addPack(from.backpack, trade.requestItemId, trade.requestQty);
    }

    this.callbacks.emitPlayerSync(this.active.world.id, from.userId, from);
    this.callbacks.emitPlayerSync(this.active.world.id, to.userId, to);
    this.callbacks.emitToastToUser(this.active.world.id, from.userId, `Handel mit ${to.displayName} abgeschlossen!`, 'success');
    this.callbacks.emitToastToUser(this.active.world.id, to.userId, `Handel mit ${from.displayName} abgeschlossen!`, 'success');
    this.scheduleSave();
  }

  public updateWorldSettings(
    actorUserId: string,
    patch: {
      name?: string;
      description?: string;
      visibility?: 'public' | 'private';
      maxPlayers?: number;
      cheatsEnabled?: boolean;
    }
  ): WorldSummary | null {
    if (!this.active) return null;
    const role = this.active.members.get(actorUserId)?.role;
    if (role !== 'besitzer' && role !== 'administrator') return null;

    if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
      this.active.world.name = patch.name.trim().slice(0, 42);
    }
    if (typeof patch.description === 'string') {
      this.active.world.description = patch.description.trim().slice(0, 180);
    }
    if (patch.visibility === 'public' || patch.visibility === 'private') {
      this.active.world.visibility = patch.visibility;
    }
    if (typeof patch.maxPlayers === 'number') {
      this.active.world.maxPlayers = Math.max(2, Math.min(16, Math.round(patch.maxPlayers)));
    }
    if (typeof patch.cheatsEnabled === 'boolean') {
      this.active.world.cheatsEnabled = patch.cheatsEnabled;
    }
    this.callbacks.emitLobbyUpdated(this.active.world.id);
    this.scheduleSave(true);
    return { ...this.active.world };
  }

  public resetWorld(actorUserId: string): SharedWorldState | null {
    if (!this.active) return null;
    const role = this.active.members.get(actorUserId)?.role;
    if (role !== 'besitzer' && role !== 'administrator') return null;

    this.active.shared = buildInitialSharedWorldState(this.active.world.cityProgress);
    this.active.ownedVehicles = [];
    for (const [uid, p] of this.active.players.entries()) {
      const fresh = buildInitialPlayerWorldState(
        {
          id: uid,
          username: p.username,
          displayName: p.displayName,
          avatarColor: p.avatarColor,
          bio: '',
          createdAt: Date.now(),
          lastSeenAt: Date.now(),
        },
        p.role,
        this.active.world.startingCash,
        this.active.world.cityProgress
      );
      this.active.players.set(uid, fresh);
      this.callbacks.emitPlayerSync(this.active.world.id, uid, fresh);
      this.callbacks.emitTeleportUser(this.active.world.id, uid, fresh.x, fresh.z);
    }
    this.callbacks.emitWorldSnapshot(this.active.world.id, this.active.shared);
    this.callbacks.emitToastToRoom(this.active.world.id, 'Die Welt wurde zurückgesetzt.', 'warn');
    this.scheduleSave(true);
    return this.active.shared;
  }

  private applyEvaluationsAndWriteBack(player: PlayerWorldState, next: GameState): void {
    if (!this.active) return;
    let current = next;
    for (let pass = 0; pass < 2; pass++) {
      const missionRes = evaluateMissions(current);
      current = missionRes.next;
      for (const m of missionRes.completedNow) {
        this.callbacks.emitToastToRoom(
          this.active.world.id,
          `Mission erfüllt (${player.displayName}): ${m.title} (+$${m.rewardCash})`,
          'success'
        );
      }
      const storyRes = evaluateBenzieStory(current);
      current = storyRes.next;
      for (const c of storyRes.completedChapters) {
        this.callbacks.emitToastToRoom(
          this.active.world.id,
          `Benzie-Story ${c.title} abgeschlossen! (+$${c.rewardCash})`,
          'success'
        );
      }
      const unlockRes = evaluateDistrictUnlocks(current);
      current = unlockRes.next;
    }

    if (current.level > player.level) {
      this.callbacks.emitToastToUser(
        this.active.world.id,
        player.userId,
        `Level ${current.level} erreicht: ${getRankTitle(current.level)}!`,
        'success'
      );
    }

    const nextSharedControl = {} as Record<DistrictId, TerritoryControlState>;
    for (const id of DISTRICT_ORDER) {
      const prevUnlocked = this.active.shared.territoryControl[id]?.unlocked ?? id === 'downtown';
      nextSharedControl[id] = {
        ...current.territoryControl[id],
        unlocked: prevUnlocked,
      };
    }

    this.active.shared = {
      ...this.active.shared,
      day: current.day,
      timeOfDay: current.timeOfDay,
      properties: current.properties,
      activeBatches: current.activeBatches,
      orders: current.orders,
      completedMissionIds: current.completedMissionIds,
      activeMissionIndex: current.activeMissionIndex,
      benzieRep: current.benzieRep,
      benzieStoryChapter: current.benzieStoryChapter,
      completedStoryChapters: current.completedStoryChapters,
      factionRelations: current.factionRelations,
      territoryControl: nextSharedControl,
      marketMultiplier: current.marketMultiplier,
      marketDemand: current.marketDemand ?? this.active.shared.marketDemand,
      npcLoyalty: current.npcLoyalty,
      npcLastDealTime: current.npcLastDealTime,
      stats: current.stats,
    };
    player.cash = Math.max(0, Math.round(current.cash));
    player.bank = Math.max(0, Math.round(current.bank));
    player.xp = Math.max(0, Math.round(current.xp));
    player.level = Math.max(1, current.level);
    player.heat = Math.max(0, Math.min(100, current.heat));
    player.wantedStars = Math.max(0, Math.min(5, current.wantedStars));
    player.backpack = { ...current.backpack };
    player.upgrades = { ...current.upgrades };
    player.districtQuests = current.districtQuests ?? player.districtQuests;
    player.houses = current.houses ?? player.houses;
    player.customerChats = current.customerChats ?? player.customerChats ?? [];
    player.marketListings = current.marketListings ?? player.marketListings ?? [];
    player.marketSales = current.marketSales ?? player.marketSales ?? [];
    this.active.shared.worldHouses = rebuildWorldHouses(this.active.players);
    const m = this.active.members.get(player.userId);
    if (m) m.level = player.level;
  }

  public executeAction(userId: string, action: WorldActionPayload): void {
    if (!this.active || !action || typeof action !== 'object') return;
    const player = this.active.players.get(userId);
    if (!player) return;

    const wid = this.active.world.id;
    const s = this.active.shared;
    const notifyUser = (text: string, tone: 'success' | 'warn' | 'info') =>
      this.callbacks.emitToastToUser(wid, userId, text, tone);
    const syncBoth = () => {
      this.callbacks.emitPlayerSync(wid, userId, player);
      this.callbacks.emitWorldSnapshot(wid, this.active!.shared);
      this.scheduleSave();
    };
    const isVisitor = player.role === 'besucher';
    if (
      isVisitor &&
      action.type !== 'leave_house' &&
      action.type !== 'enter_house' &&
      action.type !== 'heat_decay' &&
      action.type !== 'visit_district'
    ) {
      notifyUser('Besucher haben nur Lesezugriff.', 'warn');
      return;
    }

    const gs = composeGameState(s, player);

    switch (action.type) {
      case 'execute_deal': {
        const npc = NPC_CUSTOMERS.find((n) => n.id === action.npcId);
        const item = ITEMS[action.itemId];
        if (!npc || !item || item.category !== 'product') return;
        const qty = Math.max(1, Math.floor(action.qty));
        if ((player.backpack[item.id] ?? 0) < qty) {
          notifyUser('Nicht genug Ware im Rucksack.', 'warn');
          return;
        }
        const totalOffer = Math.max(1, Math.round(action.totalOffer));
        const chance = computeDealAcceptance(item.id, totalOffer / qty, npc, gs);
        if (Math.random() * 100 <= chance) {
          let next: GameState = {
            ...gs,
            cash: gs.cash + totalOffer,
            backpack: removePack(gs.backpack, item.id, qty),
            heat: Math.min(100, gs.heat + 8),
            npcLoyalty: { ...gs.npcLoyalty, [npc.id]: Math.min(100, (gs.npcLoyalty[npc.id] ?? 50) + 6) },
            npcLastDealTime: { ...gs.npcLastDealTime, [npc.id]: Date.now() },
            stats: {
              ...gs.stats,
              dealsCompleted: gs.stats.dealsCompleted + 1,
              totalCashEarned: gs.stats.totalCashEarned + totalOffer,
            },
          };
          next = shiftDistrictInfluence(next, npc.district, 'player', 6).next;
          next = awardXp(next, 20 + qty * 5).next;
          this.applyEvaluationsAndWriteBack(player, next);
          notifyUser(`Deal erfolgreich: +$${totalOffer} bei ${npc.name}!`, 'success');
          this.callbacks.emitSuspiciousPulse(wid, userId, 0.45, 'Straßendeal');
        } else {
          player.heat = Math.min(100, player.heat + 12);
          player.wantedStars = Math.min(5, Math.floor(player.heat / 20));
          notifyUser(`${npc.name} hat das Angebot abgelehnt! (+Fahndung)`, 'warn');
        }
        syncBoth();
        break;
      }

      case 'buy_wholesale': {
        const item = ITEMS[action.itemId];
        if (!item) return;
        const sup = SUPPLIERS.find((sp) => sp.id === action.supplierId);
        // Only illegal dealer sells seeds; finished sellable products are NEVER directly buyable!
        if (item.category === 'product') {
          notifyUser('Verkaufbare Ware muss selbst angebaut und geerntet werden!', 'warn');
          return;
        }
        if (isIllegalDealerSeed(item.id) && sup && sup.id !== 'sup_downtown') {
          notifyUser('Samen gibt es nur beim illegalen Händler in Downtown!', 'warn');
          return;
        }
        const qty = Math.max(1, Math.min(50, Math.floor(action.qty)));
        const cost = Math.round(item.buyPrice * qty) + Math.max(0, Math.round(action.surcharge || 0));
        if (gs.cash < cost) {
          notifyUser(`Nicht genug Bargeld ($${cost} benötigt).`, 'warn');
          return;
        }
        const cap = getBackpackCapacity(gs);
        if (getBackpackCount(gs.backpack) + qty > cap) {
          notifyUser('Rucksack ist voll!', 'warn');
          return;
        }
        let next: GameState = {
          ...gs,
          cash: gs.cash - cost,
          backpack: addPack(gs.backpack, item.id, qty),
          stats: { ...gs.stats, rawBought: gs.stats.rawBought + qty },
        };
        next = awardXp(next, 6 * qty).next;
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`+${qty}× ${item.name} gekauft (-$${cost}).`, 'success');
        syncBoth();
        break;
      }

      case 'buy_shop_item': {
        const shop = SHOP_BY_ID[action.shopId];
        if (!shop) return;
        const offer = shop.items.find((i) => i.id === action.itemId);
        if (!offer) {
          notifyUser('Dieser Artikel ist in diesem Geschäft nicht verfügbar.', 'warn');
          return;
        }
        if (offer.isSeed && shop.id !== 'shop_seeds') {
          notifyUser('Samen gibt es ausschließlich beim illegalen Händler!', 'warn');
          return;
        }
        const targetItemId = offer.isFurniture && offer.furnitureItemId ? offer.furnitureItemId : offer.isSeed && offer.seedId ? offer.seedId : offer.id;
        const qty = Math.max(1, Math.min(20, Math.floor(action.quantity || 1)));
        const total = offer.price * qty;
        if (gs.cash < total) {
          notifyUser(`Nicht genug Bargeld ($${total} benötigt).`, 'warn');
          return;
        }
        const cap = getBackpackCapacity(gs);
        if (getBackpackCount(gs.backpack) + qty > cap) {
          notifyUser('Rucksack ist voll!', 'warn');
          return;
        }
        let next: GameState = {
          ...gs,
          cash: gs.cash - total,
          backpack: addPack(gs.backpack, targetItemId, qty),
        };
        next = awardXp(next, 4).next;
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`${qty}× ${offer.name} gekauft (-$${total}).`, 'success');
        syncBoth();
        break;
      }

      case 'buy_property': {
        const prop = PROPERTIES.find((pr) => pr.id === action.propertyId);
        if (!prop || gs.properties[prop.id]?.owned) return;
        if (!isDistrictBusinessUnlocked(gs, prop.district)) {
          notifyUser(getDistrictNoInfluenceMessage(prop.district), 'warn');
          return;
        }
        if (gs.cash < prop.price) {
          notifyUser(`Nicht genug Bargeld ($${prop.price}).`, 'warn');
          return;
        }
        let next: GameState = {
          ...gs,
          cash: gs.cash - prop.price,
          properties: {
            ...gs.properties,
            [prop.id]: { ...gs.properties[prop.id], owned: true },
          },
        };
        next = awardXp(next, 60).next;
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`Immobilie „${prop.name}“ erworben!`, 'success');
        syncBoth();
        break;
      }

      case 'start_craft': {
        const prop = gs.properties[action.propertyId];
        const recipe = RECIPES.find((r) => r.id === action.recipeId);
        if (!prop || !prop.owned || !recipe) return;
        const inputs: Array<{ itemId: string; qty: number }> = [
          { itemId: recipe.inputItemId, qty: recipe.inputQty },
        ];
        if (recipe.secondaryItemId && recipe.secondaryQty) {
          inputs.push({ itemId: recipe.secondaryItemId, qty: recipe.secondaryQty });
        }
        for (const ing of inputs) {
          const have = (player.backpack[ing.itemId] ?? 0) + (prop.storedItems[ing.itemId] ?? 0);
          if (have < ing.qty) {
            notifyUser(`Fehlt: ${ITEMS[ing.itemId]?.name ?? ing.itemId}.`, 'warn');
            return;
          }
        }
        let bp = { ...player.backpack };
        const stored = { ...prop.storedItems };
        for (const ing of inputs) {
          let rem = ing.qty;
          const fromBp = Math.min(bp[ing.itemId] ?? 0, rem);
          if (fromBp > 0) {
            bp = removePack(bp, ing.itemId, fromBp);
            rem -= fromBp;
          }
          if (rem > 0) {
            stored[ing.itemId] = Math.max(0, (stored[ing.itemId] ?? 0) - rem);
          }
        }
        const now = Date.now();
        const next: GameState = {
          ...gs,
          backpack: bp,
          properties: { ...gs.properties, [prop.id]: { ...prop, storedItems: stored } },
          activeBatches: [
            ...gs.activeBatches,
            {
              id: makeId('bat'),
              propertyId: prop.id,
              recipeId: recipe.id,
              outputItemId: recipe.outputItemId,
              outputQty: recipe.outputQty,
              startedAt: now,
              durationSec: recipe.durationSec,
              xpReward: recipe.xpReward,
            },
          ],
          stats: { ...gs.stats, batchesCrafted: gs.stats.batchesCrafted + 1 },
        };
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`Produktion gestartet: ${recipe.name}`, 'info');
        syncBoth();
        break;
      }

      case 'transfer_item': {
        const prop = gs.properties[action.propertyId];
        if (!prop || !prop.owned) return;
        const qty = Math.max(1, Math.floor(action.qty));
        const stored = { ...prop.storedItems };
        let bp = { ...player.backpack };
        if (action.toStorage) {
          if ((bp[action.itemId] ?? 0) < qty) return;
          bp = removePack(bp, action.itemId, qty);
          stored[action.itemId] = (stored[action.itemId] ?? 0) + qty;
        } else {
          if ((stored[action.itemId] ?? 0) < qty) return;
          stored[action.itemId] -= qty;
          bp = addPack(bp, action.itemId, qty);
        }
        player.backpack = bp;
        s.properties = { ...s.properties, [prop.id]: { ...prop, storedItems: stored } };
        syncBoth();
        break;
      }

      case 'hire_staff': {
        const prop = gs.properties[action.propertyId];
        if (!prop || !prop.owned) return;
        const cost = action.role === 'dealer' ? 650 : 900;
        if (gs.cash < cost) {
          notifyUser(`Nicht genug Bargeld ($${cost}).`, 'warn');
          return;
        }
        const nextProp = {
          ...prop,
          staffDealers: prop.staffDealers + (action.role === 'dealer' ? 1 : 0),
          staffChemists: prop.staffChemists + (action.role === 'chemist' ? 1 : 0),
        };
        player.cash -= cost;
        s.properties = { ...s.properties, [prop.id]: nextProp };
        notifyUser(`${action.role === 'dealer' ? 'Dealer' : 'Chemiker'} eingestellt!`, 'success');
        syncBoth();
        break;
      }

      case 'execute_mix': {
        const result = computeMixingResult(action.ingredientIds);
        if (!result) return;
        for (const id of action.ingredientIds) {
          if ((player.backpack[id] ?? 0) < 1) {
            notifyUser('Nicht genug Zutaten im Rucksack.', 'warn');
            return;
          }
        }
        let bp = { ...player.backpack };
        for (const id of action.ingredientIds) bp = removePack(bp, id, 1);
        bp = addPack(bp, result.resultId, 1);
        let next: GameState = { ...gs, backpack: bp };
        next = awardXp(next, 25).next;
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`Mix erstellt: 1× ${result.name}!`, 'success');
        syncBoth();
        break;
      }

      case 'launder_cash': {
        const prop = gs.properties[action.propertyId];
        const amt = Math.max(0, Math.round(action.amount));
        if (!prop || !prop.owned || amt <= 0 || player.cash < amt) return;
        const clean = Math.round(amt * 0.85);
        player.cash -= amt;
        player.bank += clean;
        s.stats.totalLaundered += amt;
        notifyUser(`$${amt} gewaschen → +$${clean} sauber aufs Konto.`, 'success');
        syncBoth();
        break;
      }

      case 'atm_transfer': {
        const amt = Math.max(0, Math.round(action.amount));
        if (amt <= 0) return;
        if (action.toBank) {
          if (player.cash < amt) return;
          player.cash -= amt;
          player.bank += amt;
        } else {
          if (player.bank < amt) return;
          player.bank -= amt;
          player.cash += amt;
        }
        notifyUser(`Überweisung über $${amt} ausgeführt.`, 'success');
        syncBoth();
        break;
      }

      case 'deliver_order': {
        const ord = s.orders.find((o) => o.id === action.orderId);
        if (!ord) {
          notifyUser('Auftrag existiert nicht mehr oder wurde bereits geliefert.', 'warn');
          return;
        }
        if (ord.ownerUserId && ord.ownerUserId !== userId) {
          notifyUser('Dieser persönliche Handy-Auftrag gehört einem anderen Spieler.', 'warn');
          return;
        }
        const delivRes = completeOrderDelivery(gs, action.orderId, Date.now());
        if (!delivRes.ok) {
          notifyUser(delivRes.error ?? 'Auftrag konnte nicht ausgeliefert werden.', 'warn');
          return;
        }
        const next = delivRes.next;
        if (next.orders.length < 3) {
          const generated = generateDynamicOrder(next);
          if (generated) next.orders.push(generated);
        }
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`Auftrag ausgeliefert: +$${ord.offerTotal}!`, 'success');
        syncBoth();
        break;
      }

      case 'buy_upgrade': {
        const upg = UPGRADES.find((u) => u.id === action.upgradeId);
        if (!upg) return;
        const curLvl = player.upgrades[upg.id] ?? 0;
        if (curLvl >= upg.maxRank) return;
        const cost = Math.round(upg.price * Math.pow(1.65, curLvl));
        if (player.cash < cost) {
          notifyUser(`Nicht genug Bargeld ($${cost}).`, 'warn');
          return;
        }
        player.cash -= cost;
        player.upgrades[upg.id] = curLvl + 1;
        notifyUser(`${upg.name} auf Stufe ${curLvl + 1} verbessert!`, 'success');
        syncBoth();
        break;
      }

      case 'cartel_action': {
        const npc = CARTEL_NPCS.find((c) => c.id === action.npcId);
        if (!npc) return;
        let next = { ...gs };
        if (action.action === 'talk') {
          next.stats = { ...next.stats, talkedToBenzie: true };
          next.benzieRep += 2;
        } else if (action.action === 'tribute') {
          if (player.cash < 250) {
            notifyUser('$250 für Tribut benötigt.', 'warn');
            return;
          }
          next.cash -= 250;
          next.benzieRep += 12;
          next.factionRelations = { ...next.factionRelations, benzie: Math.min(100, (next.factionRelations.benzie ?? 0) + 10) };
        } else if (action.action === 'deliver_pack') {
          next.benzieRep += 18;
          next.cash += 380;
          next.stats = { ...next.stats, cartelTasksCompleted: next.stats.cartelTasksCompleted + 1 };
        }
        next = awardXp(next, 25).next;
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`Kartell-Aktion bei ${npc.name} abgeschlossen.`, 'success');
        syncBoth();
        break;
      }

      case 'territory_campaign': {
        const cost = 400;
        if (player.cash < cost) {
          notifyUser(`$${cost} für Kampagne benötigt.`, 'warn');
          return;
        }
        let next = shiftDistrictInfluence(
          { ...gs, cash: gs.cash - cost },
          action.districtId,
          action.mode === 'player' ? 'player' : 'benzie',
          22
        ).next;
        next = awardXp(next, 30).next;
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(`Einfluss in ${DISTRICTS[action.districtId].name} gesteigert!`, 'success');
        syncBoth();
        break;
      }

      case 'start_district_quest': {
        const res = startDistrictQuest(gs, action.districtId);
        this.applyEvaluationsAndWriteBack(player, res.next);
        notifyUser(res.ok ? `Gebietsquest in ${DISTRICTS[action.districtId].name} gestartet!` : res.error ?? 'Fehler.', res.ok ? 'success' : 'warn');
        syncBoth();
        break;
      }

      case 'defeat_district_benzie': {
        const res = defeatDistrictBenzie(gs, action.districtId);
        this.applyEvaluationsAndWriteBack(player, res.next);
        notifyUser(res.ok ? `${DISTRICTS[action.districtId].name} freigeschaltet!` : res.error ?? 'Fehler.', res.ok ? 'success' : 'warn');
        syncBoth();
        break;
      }

      case 'visit_district': {
        const ev = evaluateDistrictQuests(gs, action.districtId);
        this.applyEvaluationsAndWriteBack(player, ev.next);
        this.callbacks.emitPlayerSync(wid, userId, player);
        break;
      }

      case 'arrest': {
        const fine = Math.min(player.cash, Math.max(150, Math.round(player.cash * 0.25)));
        player.cash -= fine;
        player.heat = 0;
        player.wantedStars = 0;
        player.x = -13;
        player.z = -39.6;
        s.stats.timesArrested += 1;
        this.callbacks.emitTeleportUser(wid, userId, player.x, player.z);
        notifyUser(`Verhaftet! Bußgeld: -$${fine}.`, 'warn');
        syncBoth();
        break;
      }

      case 'police_spotted': {
        player.heat = Math.min(100, player.heat + Math.max(1, action.heatGain));
        player.wantedStars = Math.min(5, Math.floor(player.heat / 20));
        this.callbacks.emitPlayerSync(wid, userId, player);
        break;
      }

      case 'pursuit_escaped': {
        player.heat = Math.max(0, player.heat - 25);
        player.wantedStars = Math.min(5, Math.floor(player.heat / 20));
        notifyUser('Verfolgung abgeschüttelt!', 'success');
        this.callbacks.emitPlayerSync(wid, userId, player);
        break;
      }

      case 'heat_decay': {
        player.heat = Math.max(0, Math.min(player.heat, Number(action.newHeat) || 0));
        player.wantedStars = Math.min(5, Math.floor(player.heat / 20));
        this.callbacks.emitPlayerSync(wid, userId, player);
        break;
      }

      case 'buy_house': {
        const house = HOUSE_BY_ID[action.houseId];
        if (!house) return;
        const cur = player.houses[house.id];
        if (cur?.owned) return;
        if (!isDistrictBusinessUnlocked(gs, house.district)) {
          notifyUser(getDistrictNoInfluenceMessage(house.district), 'warn');
          return;
        }
        if (player.cash < house.price) {
          notifyUser(`Nicht genug Bargeld ($${house.price.toLocaleString('de-DE')}).`, 'warn');
          return;
        }
        player.cash -= house.price;
        player.houses[house.id] = {
          ...(cur ?? { houseId: house.id, owned: false, furniture: [], allowedVisitors: [], isPublicToWorld: false }),
          owned: true,
          purchasedAt: Date.now(),
        };
        s.worldHouses = rebuildWorldHouses(this.active.players);
        notifyUser(`Haus „${house.name}“ gekauft!`, 'success');
        syncBoth();
        break;
      }

      case 'place_furniture': {
        const house = HOUSE_BY_ID[action.houseId];
        const hState = player.houses[action.houseId];
        const def = FURNITURE_CATALOG[action.itemId];
        if (!house || !hState?.owned || !def) return;
        const clamped = clampInsideHouse(house, action.x, action.z);
        const check = validateFurniturePlacement(
          house,
          hState.furniture,
          action.itemId,
          clamped.x,
          clamped.z,
          action.rotY,
          action.floor
        );
        if (!check.valid) {
          notifyUser(check.reason ?? 'Hier kann nicht platziert werden.', 'warn');
          return;
        }
        if (action.fromInventory) {
          if ((player.backpack[action.itemId] ?? 0) < 1) return;
          player.backpack = removePack(player.backpack, action.itemId, 1);
        } else {
          if (player.cash < def.price) {
            notifyUser(`Nicht genug Bargeld ($${def.price}).`, 'warn');
            return;
          }
          player.cash -= def.price;
        }
        const item: PlacedFurnitureItem = {
          instanceId: makeId('furn'),
          itemId: action.itemId,
          x: clamped.x,
          y: action.y,
          z: clamped.z,
          rotY: action.rotY,
          floor: action.floor,
        };
        hState.furniture = [...hState.furniture, item];
        s.worldHouses = rebuildWorldHouses(this.active.players);
        notifyUser(`${def.name} platziert.`, 'success');
        syncBoth();
        break;
      }

      case 'move_furniture': {
        const house = HOUSE_BY_ID[action.houseId];
        const hState = player.houses[action.houseId];
        if (!house || !hState?.owned) return;
        const target = hState.furniture.find((f) => f.instanceId === action.instanceId);
        if (!target) return;
        const clamped = clampInsideHouse(house, action.x, action.z);
        const check = validateFurniturePlacement(
          house,
          hState.furniture,
          target.itemId,
          clamped.x,
          clamped.z,
          action.rotY,
          action.floor,
          target.instanceId
        );
        if (!check.valid) {
          notifyUser(check.reason ?? 'Verschieben hier nicht möglich.', 'warn');
          return;
        }
        target.x = clamped.x;
        target.y = action.y;
        target.z = clamped.z;
        target.rotY = action.rotY;
        target.floor = action.floor;
        s.worldHouses = rebuildWorldHouses(this.active.players);
        syncBoth();
        break;
      }

      case 'remove_furniture': {
        const hState = player.houses[action.houseId];
        if (!hState?.owned) return;
        const target = hState.furniture.find((f) => f.instanceId === action.instanceId);
        if (!target) return;
        hState.furniture = hState.furniture.filter((f) => f.instanceId !== action.instanceId);
        if (action.pickupToInventory) {
          player.backpack = addPack(player.backpack, target.itemId, 1);
          notifyUser(`${FURNITURE_CATALOG[target.itemId]?.name ?? 'Objekt'} aufgenommen.`, 'info');
        } else {
          const refund = Math.round((FURNITURE_CATALOG[target.itemId]?.price ?? 0) * 0.5);
          player.cash += refund;
          notifyUser(`Objekt entfernt (+$${refund}).`, 'info');
        }
        s.worldHouses = rebuildWorldHouses(this.active.players);
        syncBoth();
        break;
      }

      case 'fill_pot_soil': {
        const owner = this.active.players.get(action.ownerUserId);
        if (!owner || owner.userId !== userId) return;
        const hState = owner.houses[action.houseId];
        const pot = hState?.furniture.find((f) => f.instanceId === action.instanceId);
        if (!pot || !FURNITURE_CATALOG[pot.itemId]?.isPot) return;
        if (!isSoilItem(action.soilItemId) || (player.backpack[action.soilItemId] ?? 0) < 1) {
          notifyUser('Du benötigst Blumenerde aus dem Gartenshop!', 'warn');
          return;
        }
        if (pot.soilItemId) {
          notifyUser('Dieser Topf ist bereits mit Erde gefüllt.', 'info');
          return;
        }
        player.backpack = removePack(player.backpack, action.soilItemId, 1);
        pot.soilItemId = action.soilItemId;
        pot.soilFilledAt = Date.now();
        s.worldHouses = rebuildWorldHouses(this.active.players);
        notifyUser('Topf mit Erde befüllt!', 'success');
        syncBoth();
        break;
      }

      case 'plant_house_pot': {
        const owner = this.active.players.get(action.ownerUserId);
        if (!owner || owner.userId !== userId) return;
        const hState = owner.houses[action.houseId];
        const pot = hState?.furniture.find((f) => f.instanceId === action.instanceId);
        const cfg = SEED_GROW_CONFIG[action.seedId];
        if (!pot || !FURNITURE_CATALOG[pot.itemId]?.isPot || !cfg || !isIllegalDealerSeed(action.seedId)) {
          notifyUser('Nur Samen vom illegalen Händler dürfen eingepflanzt werden.', 'warn');
          return;
        }
        if (!pot.soilItemId) {
          notifyUser('Fülle den Topf zuerst mit Erde!', 'warn');
          return;
        }
        if (pot.plant) {
          notifyUser('In diesem Topf wächst bereits eine Pflanze.', 'warn');
          return;
        }
        if ((player.backpack[action.seedId] ?? 0) < 1) {
          notifyUser('Du hast diesen Samen nicht im Inventar.', 'warn');
          return;
        }
        player.backpack = removePack(player.backpack, action.seedId, 1);
        const potDef = FURNITURE_CATALOG[pot.itemId];
        const yieldQty = cfg.baseYieldQty + (potDef?.potYieldBonus ?? 0);
        pot.plant = {
          seedId: action.seedId,
          plantedAt: Date.now(),
          growDurationSec: cfg.baseGrowSec,
          yieldItemId: cfg.fruitItemId,
          yieldQty,
        };
        s.worldHouses = rebuildWorldHouses(this.active.players);
        notifyUser(`${cfg.plantName} gepflanzt (${Math.round(cfg.baseGrowSec / 60)} Min. Wachstum).`, 'success');
        syncBoth();
        break;
      }

      case 'harvest_house_pot': {
        const owner = this.active.players.get(action.ownerUserId);
        if (!owner || owner.userId !== userId) return;
        const hState = owner.houses[action.houseId];
        const pot = hState?.furniture.find((f) => f.instanceId === action.instanceId);
        if (!pot?.plant) return;
        const status = computePlantGrowthStatus(pot.plant, Date.now());
        if (!status.ready) {
          notifyUser(`Noch nicht reif (${formatGrowthRemaining(status.remainingSec)} verbleibend).`, 'warn');
          return;
        }
        const cfg = SEED_GROW_CONFIG[pot.plant.seedId];
        const qty = pot.plant.yieldQty;
        const fruitItemId = pot.plant.yieldItemId;
        const cap = getBackpackCapacity(gs);
        if (getBackpackCount(player.backpack) + qty > cap) {
          notifyUser('Rucksack ist voll!', 'warn');
          return;
        }
        player.backpack = addPack(player.backpack, fruitItemId, qty);
        pot.lastHarvest = {
          seedId: pot.plant.seedId,
          fruitItemId,
          qty,
          harvestedAt: Date.now(),
        };
        delete pot.plant;
        delete pot.soilItemId;
        delete pot.soilFilledAt;
        s.worldHouses = rebuildWorldHouses(this.active.players);
        notifyUser(`Ernte: +${qty}× ${ITEMS[fruitItemId]?.name ?? cfg?.fruitName ?? 'Frucht'}!`, 'success');
        syncBoth();
        break;
      }

      case 'set_house_visit_permission': {
        const hState = player.houses[action.houseId];
        if (!hState?.owned) return;
        if (typeof action.isPublicToWorld === 'boolean') {
          hState.isPublicToWorld = action.isPublicToWorld;
        }
        if (action.targetUserId) {
          const list = new Set(hState.allowedVisitors ?? []);
          if (action.allowed) list.add(action.targetUserId);
          else list.delete(action.targetUserId);
          hState.allowedVisitors = Array.from(list);
        }
        s.worldHouses = rebuildWorldHouses(this.active.players);
        syncBoth();
        break;
      }

      case 'enter_house': {
        const owner = this.active.players.get(action.ownerUserId);
        const hState = owner?.houses[action.houseId];
        if (!owner || !hState?.owned) return;
        const allowed =
          owner.userId === userId ||
          hState.isPublicToWorld ||
          (hState.allowedVisitors ?? []).includes(userId);
        if (!allowed) {
          notifyUser('Du hast keine Zutrittsberechtigung für dieses Haus.', 'warn');
          return;
        }
        player.houseSession = { houseId: action.houseId, ownerUserId: action.ownerUserId };
        this.callbacks.emitPlayerSync(wid, userId, player);
        this.callbacks.emitPresenceUpdated(wid, this.getRemotePresenceList());
        break;
      }

      case 'leave_house': {
        player.houseSession = null;
        this.callbacks.emitPlayerSync(wid, userId, player);
        this.callbacks.emitPresenceUpdated(wid, this.getRemotePresenceList());
        break;
      }

      case 'buy_vehicle': {
        if (action.requestId && this.active.processedPurchaseRequestIds.has(action.requestId)) return;
        const cat = VEHICLE_CATALOG_BY_ID[action.catalogId];
        if (!cat) return;
        if (!isValidPaintHex(cat.id, action.color)) return;
        if (player.cash < cat.price) {
          notifyUser(`Nicht genug Bargeld ($${cat.price.toLocaleString('de-DE')}).`, 'warn');
          return;
        }
        if (action.requestId) this.active.processedPurchaseRequestIds.add(action.requestId);
        const pad = findAvailableSpawnPad(this.active.shared.vehicles);
        const vid = makeId('veh');
        const rec: OwnedVehicleRecord = {
          id: vid,
          catalogId: cat.id,
          name: cat.name,
          model: cat.model,
          ownerUserId: player.userId,
          ownerName: player.displayName,
          color: action.color,
          condition: cat.conditionMax,
          plate: formatLicensePlate(vid),
          keyCode: generateKeyCode(vid),
          isSpawned: true,
          posX: pad.x,
          posZ: pad.z,
          yaw: pad.yaw,
          purchasedAt: Date.now(),
          permissions: [],
        };
        player.cash -= cat.price;
        this.active.ownedVehicles.push(rec);
        this.syncVehiclesToAll();
        notifyUser(`Fahrzeug „${cat.name}“ gekauft & vor dem Autohaus bereitgestellt!`, 'success');
        syncBoth();
        break;
      }

      case 'spawn_vehicle': {
        const rec = this.active.ownedVehicles.find((v) => v.id === action.vehicleId && v.ownerUserId === userId);
        if (!rec) return;
        const pad = findAvailableSpawnPad(this.active.shared.vehicles);
        rec.isSpawned = true;
        rec.posX = action.x ?? pad.x;
        rec.posZ = action.z ?? pad.z;
        rec.yaw = action.yaw ?? pad.yaw;
        this.syncVehiclesToAll();
        notifyUser(`„${rec.name}“ wurde bereitgestellt.`, 'success');
        syncBoth();
        break;
      }

      case 'store_vehicle': {
        const rec = this.active.ownedVehicles.find((v) => v.id === action.vehicleId && v.ownerUserId === userId);
        if (!rec) return;
        if (player.vehicleId === rec.id) player.vehicleId = null;
        rec.isSpawned = false;
        this.syncVehiclesToAll();
        notifyUser(`„${rec.name}“ wurde eingelagert.`, 'info');
        syncBoth();
        break;
      }

      case 'paint_vehicle': {
        const rec = this.active.ownedVehicles.find((v) => v.id === action.vehicleId && v.ownerUserId === userId);
        if (!rec || !isValidPaintHex(rec.catalogId, action.color)) return;
        const paintCost = 250;
        if (player.cash < paintCost) {
          notifyUser(`Lackierung kostet $${paintCost}.`, 'warn');
          return;
        }
        player.cash -= paintCost;
        rec.color = action.color;
        this.syncVehiclesToAll();
        notifyUser(`„${rec.name}“ neu lackiert (-$${paintCost}).`, 'success');
        syncBoth();
        break;
      }

      case 'sell_vehicle': {
        const idx = this.active.ownedVehicles.findIndex((v) => v.id === action.vehicleId && v.ownerUserId === userId);
        if (idx < 0) return;
        const rec = this.active.ownedVehicles[idx];
        const resale = calculateResalePrice(rec.catalogId, rec.condition);
        if (player.vehicleId === rec.id) player.vehicleId = null;
        this.active.ownedVehicles.splice(idx, 1);
        player.cash += resale;
        this.syncVehiclesToAll();
        notifyUser(`„${rec.name}“ verkauft (+$${resale.toLocaleString('de-DE')}).`, 'success');
        syncBoth();
        break;
      }

      case 'grant_vehicle_key': {
        const rec = this.active.ownedVehicles.find((v) => v.id === action.vehicleId && v.ownerUserId === userId);
        const grantee = this.active.members.get(action.granteeUserId);
        if (!rec || !grantee) return;
        rec.permissions = rec.permissions.filter((perm) => perm.granteeUserId !== grantee.userId);
        rec.permissions.push({
          id: makeId('vkey'),
          vehicleId: rec.id,
          granteeUserId: grantee.userId,
          granteeName: grantee.displayName,
          canDrive: true,
          expiresAt: action.durationMs ? Date.now() + action.durationMs : null,
          createdAt: Date.now(),
        });
        this.syncVehiclesToAll();
        notifyUser(`Schlüssel für „${rec.name}“ an ${grantee.displayName} vergeben.`, 'success');
        this.callbacks.emitToastToUser(wid, grantee.userId, `${player.displayName} hat dir einen Fahrzeugschlüssel gegeben.`, 'info');
        syncBoth();
        break;
      }

      case 'revoke_vehicle_key': {
        const rec = this.active.ownedVehicles.find((v) => v.id === action.vehicleId && v.ownerUserId === userId);
        if (!rec) return;
        rec.permissions = rec.permissions.filter((perm) => perm.granteeUserId !== action.granteeUserId);
        this.syncVehiclesToAll();
        notifyUser(`Schlüsselfreigabe entzogen.`, 'info');
        syncBoth();
        break;
      }

      case 'respond_customer_chat': {
        const res = negotiateCustomerThread(
          gs,
          action.threadId,
          {
            action: action.action,
            proposedTotal: action.proposedTotal,
            proposedHour: action.proposedHour,
          },
          Date.now()
        );
        if (!res.ok) {
          notifyUser(res.feedback, 'warn');
          return;
        }
        const next = res.next;
        if (res.order) {
          res.order.ownerUserId = userId;
        }
        this.applyEvaluationsAndWriteBack(player, next);
        notifyUser(
          res.feedback,
          res.outcome === 'accepted' ? 'success' : res.outcome === 'failed' ? 'warn' : 'info'
        );
        syncBoth();
        break;
      }

      case 'mark_customer_chats_read': {
        const updated = markCustomerThreadsRead(gs, action.threadId);
        player.customerChats = updated.customerChats ?? [];
        this.callbacks.emitPlayerSync(wid, userId, player);
        break;
      }

      case 'create_market_listing': {
        const res = createMarketListing(gs, action.itemId, action.quantity, action.unitPrice, Date.now());
        if (!res.ok) {
          notifyUser(res.error ?? 'Angebot konnte nicht erstellt werden.', 'warn');
          return;
        }
        this.applyEvaluationsAndWriteBack(player, res.next);
        notifyUser(
          `Angebot eingestellt: ${action.quantity}× ${ITEMS[action.itemId]?.name ?? action.itemId} für $${action.unitPrice}/Stk.`,
          'success'
        );
        syncBoth();
        break;
      }

      case 'update_market_listing': {
        const res = updateMarketListing(
          gs,
          action.listingId,
          action.remainingQuantity,
          action.unitPrice,
          Date.now()
        );
        if (!res.ok) {
          notifyUser(res.error ?? 'Angebot konnte nicht aktualisiert werden.', 'warn');
          return;
        }
        this.applyEvaluationsAndWriteBack(player, res.next);
        notifyUser('Angebot im Verkaufsmarkt aktualisiert.', 'info');
        syncBoth();
        break;
      }

      case 'cancel_market_listing': {
        const res = cancelMarketListing(gs, action.listingId, Date.now());
        if (!res.ok) {
          notifyUser(res.error ?? 'Angebot konnte nicht zurückgezogen werden.', 'warn');
          return;
        }
        this.applyEvaluationsAndWriteBack(player, res.next);
        notifyUser('Angebot zurückgezogen — Restbestand wieder im Rucksack.', 'info');
        syncBoth();
        break;
      }

      case 'manual_save': {
        this.flushSave();
        notifyUser('Welt dauerhaft gespeichert!', 'success');
        break;
      }

      case 'cheat_command': {
        if (!this.active.world.cheatsEnabled || (player.role !== 'besitzer' && player.role !== 'administrator')) {
          notifyUser('Cheats sind deaktiviert oder du bist kein Administrator.', 'warn');
          return;
        }
        if (action.command === 'give_cash') {
          player.cash += Math.max(0, Math.min(1000000, Math.round(action.amount ?? 2500)));
          notifyUser(`+$${Math.round(action.amount ?? 2500)} erhalten.`, 'success');
        } else if (action.command === 'clear_heat') {
          player.heat = 0;
          player.wantedStars = 0;
          notifyUser('Fahndung gelöscht.', 'success');
        } else if (action.command === 'add_xp') {
          const next = awardXp(gs, Math.max(10, Math.round(action.amount ?? 250))).next;
          this.applyEvaluationsAndWriteBack(player, next);
          notifyUser(`+${Math.round(action.amount ?? 250)} XP erhalten.`, 'success');
        } else if (action.command === 'unlock_all') {
          for (const id of DISTRICT_ORDER) {
            player.districtQuests[id] = {
              ...player.districtQuests[id],
              unlocked: true,
              benzieDefeated: true,
              status: 'unlocked',
            };
          }
          notifyUser('Alle Stadtteile freigeschaltet!', 'success');
        }
        syncBoth();
        break;
      }
    }
  }
}
