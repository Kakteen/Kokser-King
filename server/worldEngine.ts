import crypto from 'node:crypto';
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
} from '../src/game/gameData.ts';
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
} from '../src/game/gameLogic.ts';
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
} from '../src/game/housesData.ts';
import { SHOP_BY_ID } from '../src/game/shopsData.ts';
import {
  LOCKED_VEHICLE_MESSAGE,
  VEHICLE_CATALOG_BY_ID,
  calculateResalePrice,
  findAvailableSpawnPad,
  formatLicensePlate,
  generateKeyCode,
  isValidPaintHex,
  isVehicleAccessAllowed,
} from '../src/game/vehiclesData.ts';
import type { DistrictId, GameState, PlacedFurnitureItem, PlayerHouseState, TerritoryControlState } from '../src/game/types.ts';
import type {
  ChatMessageEntry,
  PlayerWorldState,
  RemotePlayerPresence,
  SharedWorldState,
  TradeOfferPayload,
  UserAccount,
  WorldActionPayload,
  WorldDifficulty,
  WorldRole,
  WorldVehicleState,
} from '../src/game/multiplayerTypes.ts';
import {
  buildSpawnedWorldVehicles,
  createOwnedVehicle,
  db,
  deleteOwnedVehicle,
  getMemberRole,
  getOwnedVehicleById,
  getUserById,
  grantVehiclePermission,
  insertWorldChat,
  listWorldOwnedVehicles,
  loadOrCreatePlayerWorldState,
  loadSharedWorldState,
  loadWorldHouses,
  mergePlayerHouses,
  pruneExpiredVehiclePermissions,
  revokeVehiclePermission,
  savePlayerWorldState,
  saveSharedWorldState,
  updateOwnedVehicle,
} from './db.ts';

export type { WorldActionPayload };

export interface RoomBroadcastCallbacks {
  emitWorldSnapshot: (worldId: string, shared: SharedWorldState, players: Map<string, PlayerWorldState>) => void;
  emitPlayerSync: (worldId: string, userId: string, player: PlayerWorldState) => void;
  emitPresenceUpdated?: (worldId: string) => void;
  emitToastToUser: (worldId: string, userId: string, text: string, tone: 'success' | 'warn' | 'info') => void;
  emitToastToRoom: (worldId: string, text: string, tone: 'success' | 'warn' | 'info') => void;
  emitSuspiciousPulse: (worldId: string, userId: string, severity: number, label: string) => void;
  emitTeleportUser: (worldId: string, userId: string, x: number, z: number) => void;
  emitChatMessage: (worldId: string, entry: ChatMessageEntry) => void;
}

export interface ActiveWorldRoom {
  worldId: string;
  name: string;
  difficulty: WorldDifficulty;
  maxPlayers: number;
  cheatsEnabled: boolean;
  shared: SharedWorldState;
  players: Map<string, PlayerWorldState>;
  movingFlags: Map<string, boolean>;
  pendingTrades: Map<string, TradeOfferPayload>;
  processedPurchaseRequestIds: Set<string>;
  tickCounter: number;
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
    npcLoyalty: shared.npcLoyalty,
    npcLastDealTime: shared.npcLastDealTime,
    soundEnabled: true,
    lastSavedAt: Date.now(),
  };
}

function applyEvaluations(
  room: ActiveWorldRoom,
  player: PlayerWorldState,
  candidate: GameState,
  callbacks: RoomBroadcastCallbacks
): GameState {
  let current = candidate;
  for (let pass = 0; pass < 2; pass++) {
    const missionRes = evaluateMissions(current);
    current = missionRes.next;
    for (const m of missionRes.completedNow) {
      callbacks.emitToastToRoom(
        room.worldId,
        `Mission erfüllt (${player.displayName}): ${m.title} (+$${m.rewardCash}, +${m.rewardXp} XP)`,
        'success'
      );
    }

    const storyRes = evaluateBenzieStory(current);
    current = storyRes.next;
    for (const c of storyRes.completedChapters) {
      callbacks.emitToastToRoom(
        room.worldId,
        `Benzie-Story ${c.title} abgeschlossen! (+$${c.rewardCash}, +${c.rewardRep} Ruf)`,
        'success'
      );
    }

    const unlockRes = evaluateDistrictUnlocks(current);
    current = unlockRes.next;
  }

  if (current.level > player.level) {
    callbacks.emitToastToUser(
      room.worldId,
      player.userId,
      `Level ${current.level} erreicht: ${getRankTitle(current.level)}!`,
      'success'
    );
  }
  return current;
}

function writeBackGameState(
  room: ActiveWorldRoom,
  player: PlayerWorldState,
  next: GameState
): void {
  // Keep room.shared.territoryControl[id].unlocked independent of individual player unlocks
  const nextSharedControl = {} as Record<DistrictId, TerritoryControlState>;
  for (const id of DISTRICT_ORDER) {
    const prevUnlocked = room.shared.territoryControl[id]?.unlocked ?? (id === 'downtown');
    nextSharedControl[id] = {
      ...next.territoryControl[id],
      unlocked: prevUnlocked,
    };
  }

  room.shared = {
    ...room.shared,
    day: next.day,
    timeOfDay: next.timeOfDay,
    properties: next.properties,
    activeBatches: next.activeBatches,
    orders: next.orders,
    completedMissionIds: next.completedMissionIds,
    activeMissionIndex: next.activeMissionIndex,
    benzieRep: next.benzieRep,
    benzieStoryChapter: next.benzieStoryChapter,
    completedStoryChapters: next.completedStoryChapters,
    factionRelations: next.factionRelations,
    territoryControl: nextSharedControl,
    marketMultiplier: next.marketMultiplier,
    npcLoyalty: next.npcLoyalty,
    npcLastDealTime: next.npcLastDealTime,
    stats: next.stats,
  };

  player.cash = Math.max(0, Math.round(next.cash));
  player.bank = Math.max(0, Math.round(next.bank));
  player.xp = Math.max(0, Math.round(next.xp));
  player.level = Math.max(1, Math.round(next.level));
  player.heat = Math.max(0, Math.min(100, next.heat));
  player.wantedStars = Math.min(5, Math.floor(player.heat / 20));
  player.stamina = Math.max(0, Math.min(100, next.stamina));
  player.backpack = next.backpack;
  player.upgrades = next.upgrades;
  player.districtQuests = next.districtQuests;
  player.houses = next.houses;
}

export class WorldEngine {
  private rooms = new Map<string, ActiveWorldRoom>();
  private callbacks: RoomBroadcastCallbacks;
  private tickInterval: NodeJS.Timeout | null = null;

  constructor(callbacks: RoomBroadcastCallbacks) {
    this.callbacks = callbacks;
  }

  start(): void {
    if (this.tickInterval) return;
    this.tickInterval = setInterval(() => this.tickAllRooms(), 1000);
  }

  stop(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    for (const room of this.rooms.values()) {
      this.persistRoom(room);
    }
  }

  getOnlineCount(worldId: string): number {
    return this.rooms.get(worldId)?.players.size ?? 0;
  }

  isUserOnlineInWorld(worldId: string, userId: string): boolean {
    return Boolean(this.rooms.get(worldId)?.players.has(userId));
  }

  getRoom(worldId: string): ActiveWorldRoom | undefined {
    return this.rooms.get(worldId);
  }

  reloadRoomMeta(worldId: string): void {
    const room = this.rooms.get(worldId);
    if (!room) return;
    const row = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
    if (!row) return;
    room.name = String(row.name);
    room.difficulty = String(row.difficulty) as WorldDifficulty;
    room.maxPlayers = Number(row.max_players);
    room.cheatsEnabled = Number(row.cheats_enabled) === 1;
  }

  syncMemberRole(worldId: string, userId: string, role: WorldRole): void {
    const room = this.rooms.get(worldId);
    const p = room?.players.get(userId);
    if (p) {
      p.role = role;
      this.callbacks.emitPlayerSync(worldId, userId, p);
    }
  }

  getOrLoadRoom(worldId: string): ActiveWorldRoom {
    const existing = this.rooms.get(worldId);
    if (existing) return existing;

    const row = db.prepare('SELECT * FROM worlds WHERE id = ?').get(worldId);
    if (!row) throw new Error('Welt nicht gefunden.');

    const shared = loadSharedWorldState(worldId);
    const room: ActiveWorldRoom = {
      worldId,
      name: String(row.name),
      difficulty: String(row.difficulty) as WorldDifficulty,
      maxPlayers: Number(row.max_players),
      cheatsEnabled: Number(row.cheats_enabled) === 1,
      shared,
      players: new Map(),
      movingFlags: new Map(),
      pendingTrades: new Map(),
      processedPurchaseRequestIds: new Set(),
      tickCounter: 0,
    };
    this.rooms.set(worldId, room);
    return room;
  }

  joinWorld(worldId: string, user: UserAccount): { room: ActiveWorldRoom; player: PlayerWorldState } {
    const room = this.getOrLoadRoom(worldId);
    this.reloadRoomMeta(worldId);

    const existingPlayer = room.players.get(user.id);
    if (!existingPlayer && room.players.size >= room.maxPlayers) {
      throw new Error(`Diese Welt ist voll (max. ${room.maxPlayers} Spieler).`);
    }

    const player = existingPlayer ?? loadOrCreatePlayerWorldState(worldId, user);
    player.role = getMemberRole(worldId, user.id) ?? player.role;
    player.displayName = user.displayName;
    player.avatarColor = user.avatarColor;
    player.houseSession = null;
    player.houses = mergePlayerHouses(player.houses);
    player.ownedVehicles = listWorldOwnedVehicles(worldId, user.id);
    room.players.set(user.id, player);
    room.movingFlags.set(user.id, false);
    room.shared.worldHouses = loadWorldHouses(worldId);
    this.refreshRoomVehicles(room);

    return { room, player };
  }

  leaveWorld(worldId: string, userId: string): void {
    const room = this.rooms.get(worldId);
    if (!room) return;
    const player = room.players.get(userId);
    if (player) {
      if (player.vehicleId) {
        const veh = room.shared.vehicles.find((v) => v.id === player.vehicleId);
        if (veh && veh.driverUserId === userId) {
          veh.driverUserId = null;
          veh.driverName = null;
        }
        player.vehicleId = null;
      }
      player.houseSession = null;
      savePlayerWorldState(worldId, player);
      room.players.delete(userId);
      room.movingFlags.delete(userId);
    }

    // Cancel pending trades involving this user
    for (const [tid, trade] of room.pendingTrades.entries()) {
      if (trade.fromUserId === userId || trade.toUserId === userId) {
        room.pendingTrades.delete(tid);
      }
    }

    // Always persist immediately; if last player left, save & unload room from memory
    this.persistRoom(room);
    if (room.players.size === 0) {
      this.rooms.delete(worldId);
    }
  }

  updatePlayerTransform(
    worldId: string,
    userId: string,
    pos: { x: number; y: number; z: number; yaw: number; stamina: number; moving: boolean }
  ): void {
    const room = this.rooms.get(worldId);
    const p = room?.players.get(userId);
    if (!room || !p) return;

    if (p.houseSession) {
      const hDef = HOUSE_BY_ID[p.houseSession.houseId];
      if (hDef) {
        const clamped = clampInsideHouse(hDef, pos.x, pos.z, 0.45);
        p.x = clamped.x;
        p.z = clamped.z;
      } else {
        p.x = pos.x;
        p.z = pos.z;
      }
      p.y = Math.max(0, Math.min(20, pos.y));
    } else {
      const bound = WORLD_HALF_SIZE - 2;
      p.x = Math.max(-bound, Math.min(bound, pos.x));
      p.y = Math.max(0, Math.min(20, pos.y));
      p.z = Math.max(-bound, Math.min(bound, pos.z));
    }
    p.yaw = pos.yaw;
    p.stamina = Math.max(0, Math.min(100, pos.stamina));
    room.movingFlags.set(userId, pos.moving);

    if (!p.houseSession) {
      const dist = getDistrictAt(p.x, p.z);
      if (!p.districtQuests?.[dist]?.visited) {
        const evaluated = evaluateDistrictQuests(composeGameState(room.shared, p), dist);
        if (evaluated.newlyVisited) {
          p.districtQuests = evaluated.next.districtQuests;
          savePlayerWorldState(worldId, p);
          this.callbacks.emitPlayerSync(worldId, userId, p);
        }
      }
    }
  }

  getRemotePresenceList(worldId: string): RemotePlayerPresence[] {
    const room = this.rooms.get(worldId);
    if (!room) return [];
    const list: RemotePlayerPresence[] = [];
    for (const p of room.players.values()) {
      list.push({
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
        moving: Boolean(room.movingFlags.get(p.userId)),
      });
    }
    return list;
  }

  private refreshRoomVehicles(room: ActiveWorldRoom): void {
    const liveDrivers = new Map<
      string,
      { driverUserId: string | null; driverName: string | null; x?: number; z?: number; yaw?: number }
    >();
    for (const v of room.shared.vehicles) {
      liveDrivers.set(v.id, {
        driverUserId: v.driverUserId,
        driverName: v.driverName,
        x: v.x,
        z: v.z,
        yaw: v.yaw,
      });
    }
    room.shared.vehicles = buildSpawnedWorldVehicles(room.worldId, liveDrivers);
  }

  private syncPlayerOwnedVehicles(room: ActiveWorldRoom, userId: string): void {
    const p = room.players.get(userId);
    if (!p) return;
    p.ownedVehicles = listWorldOwnedVehicles(room.worldId, userId);
  }

  enterVehicle(
    worldId: string,
    userId: string,
    vehicleId: string
  ): { ok: true; vehicle: WorldVehicleState } | { ok: false; error: string } {
    const room = this.rooms.get(worldId);
    const player = room?.players.get(userId);
    if (!room || !player) {
      return { ok: false, error: 'Spieler nicht in der Welt aktiv.' };
    }
    if (player.role === 'besucher') {
      const msg = 'Besucher können keine Fahrzeuge steuern.';
      this.callbacks.emitToastToUser(worldId, userId, msg, 'warn');
      return { ok: false, error: msg };
    }

    // Re-read authoritative DB record & prune expired permissions before allowing entry
    const dbVeh = getOwnedVehicleById(worldId, vehicleId);
    if (!dbVeh || !dbVeh.isSpawned) {
      this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
      return { ok: false, error: LOCKED_VEHICLE_MESSAGE };
    }

    if (!isVehicleAccessAllowed(dbVeh, userId, Date.now())) {
      this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
      return { ok: false, error: LOCKED_VEHICLE_MESSAGE };
    }

    this.refreshRoomVehicles(room);
    const veh = room.shared.vehicles.find((v) => v.id === vehicleId);
    if (!veh) {
      this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
      return { ok: false, error: LOCKED_VEHICLE_MESSAGE };
    }
    if (veh.driverUserId && veh.driverUserId !== userId) {
      const msg = `Fahrzeug wird bereits von ${veh.driverName} gesteuert.`;
      this.callbacks.emitToastToUser(worldId, userId, msg, 'warn');
      return { ok: false, error: msg };
    }

    // Leave any current vehicle first
    if (player.vehicleId && player.vehicleId !== vehicleId) {
      const prev = room.shared.vehicles.find((v) => v.id === player.vehicleId);
      if (prev && prev.driverUserId === userId) {
        prev.driverUserId = null;
        prev.driverName = null;
      }
    }

    veh.driverUserId = userId;
    veh.driverName = player.displayName;
    player.vehicleId = veh.id;
    player.x = veh.x;
    player.z = veh.z;

    this.callbacks.emitPlayerSync(worldId, userId, player);
    this.callbacks.emitWorldSnapshot(worldId, room.shared, room.players);
    return { ok: true, vehicle: veh };
  }

  exitVehicle(worldId: string, userId: string, dropX?: number, dropZ?: number): void {
    const room = this.rooms.get(worldId);
    const player = room?.players.get(userId);
    if (!room || !player || !player.vehicleId) return;

    const veh = room.shared.vehicles.find((v) => v.id === player.vehicleId);
    if (veh && veh.driverUserId === userId) {
      veh.driverUserId = null;
      veh.driverName = null;
      updateOwnedVehicle(worldId, veh.id, { posX: veh.x, posZ: veh.z, yaw: veh.yaw });
      if (typeof dropX === 'number' && typeof dropZ === 'number') {
        player.x = dropX;
        player.z = dropZ;
      } else {
        player.x = veh.x + Math.cos(veh.yaw) * 2.2;
        player.z = veh.z - Math.sin(veh.yaw) * 2.2;
      }
    }
    player.vehicleId = null;
    this.callbacks.emitPlayerSync(worldId, userId, player);
    this.callbacks.emitWorldSnapshot(worldId, room.shared, room.players);
  }

  updateVehicleTransform(
    worldId: string,
    userId: string,
    vehicleId: string,
    x: number,
    z: number,
    yaw: number
  ): boolean {
    const room = this.rooms.get(worldId);
    const player = room?.players.get(userId);
    if (!room || !player || player.vehicleId !== vehicleId) return false;
    const veh = room.shared.vehicles.find((v) => v.id === vehicleId);
    if (!veh || veh.driverUserId !== userId) return false;

    // Continuously verify ownership / non-expired key permission server-side
    const dbVeh = getOwnedVehicleById(worldId, vehicleId);
    if (!dbVeh || !dbVeh.isSpawned || !isVehicleAccessAllowed(dbVeh, userId, Date.now())) {
      this.exitVehicle(worldId, userId);
      this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
      return false;
    }

    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) return false;

    const vBound = WORLD_HALF_SIZE - 4;
    veh.x = Math.max(-vBound, Math.min(vBound, x));
    veh.z = Math.max(-vBound, Math.min(vBound, z));
    veh.yaw = yaw;
    player.x = veh.x;
    player.z = veh.z;
    player.yaw = yaw;

    const dist = getDistrictAt(veh.x, veh.z);
    if (!player.districtQuests?.[dist]?.visited) {
      const evaluated = evaluateDistrictQuests(composeGameState(room.shared, player), dist);
      if (evaluated.newlyVisited) {
        player.districtQuests = evaluated.next.districtQuests;
        savePlayerWorldState(worldId, player);
        this.callbacks.emitPlayerSync(worldId, userId, player);
      }
    }
    return true;
  }

  proposeTrade(
    worldId: string,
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
    const room = this.rooms.get(worldId);
    if (!room) throw new Error('Welt nicht aktiv.');
    const fromP = room.players.get(fromUserId);
    const toP = room.players.get(payload.toUserId);
    if (!fromP || !toP) throw new Error('Empfänger ist nicht in dieser Welt online.');
    if (fromP.role === 'besucher' || toP.role === 'besucher') {
      throw new Error('Besucher können nicht am Spieler-Handel teilnehmen.');
    }

    const offerQty = Math.max(0, Math.floor(payload.offerQty));
    const offerCash = Math.max(0, Math.floor(payload.offerCash));
    const requestQty = Math.max(0, Math.floor(payload.requestQty));
    const requestCash = Math.max(0, Math.floor(payload.requestCash));

    if (offerCash > fromP.cash) throw new Error('Nicht genug Bargeld für dieses Angebot.');
    if (payload.offerItemId && offerQty > 0 && (fromP.backpack[payload.offerItemId] ?? 0) < offerQty) {
      throw new Error('Nicht genug Items im Rucksack.');
    }

    const trade: TradeOfferPayload = {
      id: `trd_${crypto.randomUUID()}`,
      worldId,
      fromUserId,
      fromName: fromP.displayName,
      toUserId: toP.userId,
      toName: toP.displayName,
      offerItemId: payload.offerItemId,
      offerQty,
      offerCash,
      requestItemId: payload.requestItemId,
      requestQty,
      requestCash,
      createdAt: Date.now(),
    };
    room.pendingTrades.set(trade.id, trade);
    return trade;
  }

  respondTrade(
    worldId: string,
    tradeId: string,
    responderUserId: string,
    accept: boolean
  ): { trade: TradeOfferPayload; accepted: boolean } {
    const room = this.rooms.get(worldId);
    if (!room) throw new Error('Welt nicht aktiv.');
    const trade = room.pendingTrades.get(tradeId);
    if (!trade) throw new Error('Handelsangebot abgelaufen oder nicht gefunden.');
    if (trade.toUserId !== responderUserId) throw new Error('Keine Berechtigung.');

    room.pendingTrades.delete(tradeId);

    if (!accept) {
      this.callbacks.emitToastToUser(worldId, trade.fromUserId, `${trade.toName} hat dein Angebot abgelehnt.`, 'info');
      return { trade, accepted: false };
    }

    const fromP = room.players.get(trade.fromUserId);
    const toP = room.players.get(trade.toUserId);
    if (!fromP || !toP) throw new Error('Einer der Handelspartner ist offline.');

    if (fromP.cash < trade.offerCash || toP.cash < trade.requestCash) {
      throw new Error('Bargeld reicht für den Handel nicht mehr aus.');
    }
    if (trade.offerItemId && trade.offerQty > 0 && (fromP.backpack[trade.offerItemId] ?? 0) < trade.offerQty) {
      throw new Error('Angebotene Ware nicht mehr im Rucksack.');
    }
    if (trade.requestItemId && trade.requestQty > 0 && (toP.backpack[trade.requestItemId] ?? 0) < trade.requestQty) {
      throw new Error('Du hast die angeforderte Ware nicht im Rucksack.');
    }

    // Check backpack capacity after swap
    let fromGs = composeGameState(room.shared, fromP);
    let toGs = composeGameState(room.shared, toP);

    if (trade.offerItemId && trade.offerQty > 0) {
      fromGs = removeItemFromBackpack(fromGs, trade.offerItemId, trade.offerQty);
      const addTo = addItemToBackpack(toGs, trade.offerItemId, trade.offerQty);
      if (addTo.added < trade.offerQty) throw new Error(`Rucksack von ${toP.displayName} ist zu voll.`);
      toGs = addTo.next;
    }
    if (trade.requestItemId && trade.requestQty > 0) {
      toGs = removeItemFromBackpack(toGs, trade.requestItemId, trade.requestQty);
      const addFrom = addItemToBackpack(fromGs, trade.requestItemId, trade.requestQty);
      if (addFrom.added < trade.requestQty) throw new Error(`Rucksack von ${fromP.displayName} ist zu voll.`);
      fromGs = addFrom.next;
    }

    fromGs.cash = fromGs.cash - trade.offerCash + trade.requestCash;
    toGs.cash = toGs.cash - trade.requestCash + trade.offerCash;

    writeBackGameState(room, fromP, fromGs);
    writeBackGameState(room, toP, toGs);
    savePlayerWorldState(worldId, fromP);
    savePlayerWorldState(worldId, toP);

    this.callbacks.emitPlayerSync(worldId, fromP.userId, fromP);
    this.callbacks.emitPlayerSync(worldId, toP.userId, toP);
    this.callbacks.emitToastToUser(worldId, fromP.userId, `Handel mit ${toP.displayName} abgeschlossen!`, 'success');
    this.callbacks.emitToastToUser(worldId, toP.userId, `Handel mit ${fromP.displayName} abgeschlossen!`, 'success');

    return { trade, accepted: true };
  }

  executeWorldAction(worldId: string, userId: string, action: WorldActionPayload): void {
    const room = this.rooms.get(worldId);
    const player = room?.players.get(userId);
    if (!room || !player) return;

    const isVisitor = player.role === 'besucher';
    const visitorBlockedTypes = new Set([
      'execute_deal',
      'buy_wholesale',
      'buy_property',
      'start_craft',
      'transfer_item',
      'hire_staff',
      'launder_cash',
      'atm_transfer',
      'deliver_order',
      'buy_upgrade',
      'cartel_action',
      'territory_campaign',
      'start_district_quest',
      'defeat_district_benzie',
      'execute_mix',
      'buy_house',
      'place_furniture',
      'move_furniture',
      'remove_furniture',
      'fill_pot_soil',
      'plant_house_pot',
      'harvest_house_pot',
      'set_house_visit_permission',
      'cheat_command',
    ]);

    if (isVisitor && visitorBlockedTypes.has(action.type)) {
      this.callbacks.emitToastToUser(
        worldId,
        userId,
        'Besucher-Modus: Du kannst in dieser Welt nur zuschauen und chatten.',
        'warn'
      );
      return;
    }

    let gs = composeGameState(room.shared, player);
    let sharedDirty = false;
    let playerDirty = false;

    switch (action.type) {
      case 'execute_deal': {
        const npc = NPC_CUSTOMERS.find((n) => n.id === action.npcId);
        const item = ITEMS[action.itemId];
        const qty = Math.max(1, Math.floor(action.qty));
        const totalOffer = Math.max(1, Math.floor(action.totalOffer));
        if (!npc || !item) return;
        if (!isDistrictBusinessUnlocked(gs, npc.district)) {
          this.callbacks.emitToastToUser(worldId, userId, getDistrictNoInfluenceMessage(npc.district), 'warn');
          return;
        }
        if ((gs.backpack[item.id] ?? 0) < qty) {
          this.callbacks.emitToastToUser(worldId, userId, 'Nicht genug Ware im Rucksack!', 'warn');
          return;
        }
        const chance = computeDealAcceptance(item.id, totalOffer / qty, npc, gs);
        const roll = Math.random() * 100;
        if (roll <= chance) {
          gs = removeItemFromBackpack(gs, item.id, qty);
          const sealRank = gs.upgrades['verpackung'] ?? 0;
          const heatAdd = Math.max(2, Math.round(item.heatImpact * qty * (1 - sealRank * 0.22)));
          const newHeat = Math.min(100, gs.heat + heatAdd);
          gs = {
            ...gs,
            cash: gs.cash + totalOffer,
            heat: newHeat,
            wantedStars: Math.min(5, Math.floor(newHeat / 20)),
            npcLoyalty: {
              ...gs.npcLoyalty,
              [npc.id]: Math.min(100, (gs.npcLoyalty[npc.id] ?? npc.loyalty) + 4),
            },
            stats: {
              ...gs.stats,
              dealsCompleted: gs.stats.dealsCompleted + 1,
              totalCashEarned: gs.stats.totalCashEarned + totalOffer,
            },
          };
          gs = awardXp(gs, 24 * qty).next;
          const shifted = shiftDistrictInfluence(gs, npc.district, 'player', 6 * qty);
          gs = shifted.next;
          if (shifted.newDominant === 'player') {
            this.callbacks.emitToastToRoom(
              worldId,
              `Gebiet übernommen: Euer Syndikat kontrolliert ${DISTRICTS[npc.district].name}!`,
              'success'
            );
          }
          this.callbacks.emitToastToUser(worldId, userId, `Deal mit ${npc.name} abgeschlossen: +$${totalOffer}`, 'success');
          this.callbacks.emitSuspiciousPulse(worldId, userId, 26, 'Polizei hat deinen Straßendeal beobachtet!');
        } else {
          const newHeat = Math.min(100, gs.heat + 22);
          gs = {
            ...gs,
            heat: newHeat,
            wantedStars: Math.min(5, Math.floor(newHeat / 20)),
            npcLoyalty: {
              ...gs.npcLoyalty,
              [npc.id]: Math.max(0, (gs.npcLoyalty[npc.id] ?? npc.loyalty) - 6),
            },
          };
          this.callbacks.emitToastToUser(worldId, userId, `${npc.name} hat den Preis abgelehnt! Polizei alarmiert.`, 'warn');
          this.callbacks.emitSuspiciousPulse(worldId, userId, 30, 'Gescheiterter Deal — Streife nimmt Verfolgung auf!');
        }
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'buy_wholesale': {
        const item = ITEMS[action.itemId];
        const qty = Math.max(1, Math.floor(action.qty));
        const surcharge = Math.max(0, action.surcharge);
        if (!item || item.buyPrice <= 0) return;

        // Fertige verkaufbare Früchte/Produkte dürfen NIEMALS direkt gekauft werden
        if (item.category === 'product') {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            'Verkaufbare Ware kann nur durch eigenes Anpflanzen und Ernten gewonnen werden.',
            'warn'
          );
          return;
        }

        // Samen sind AUSSCHLIESSLICH direkt beim illegalen Händler vor Ort erhältlich
        if (isIllegalDealerSeed(item.id)) {
          const sup = action.supplierId ? SUPPLIERS.find((s) => s.id === action.supplierId) : undefined;
          if (!sup || surcharge > 0 || !sup.itemIds.includes(item.id)) {
            this.callbacks.emitToastToUser(
              worldId,
              userId,
              'Samen sind ausschließlich direkt beim illegalen Händler erhältlich.',
              'warn'
            );
            return;
          }
          if (!isDistrictBusinessUnlocked(gs, sup.district)) {
            this.callbacks.emitToastToUser(worldId, userId, getDistrictNoInfluenceMessage(sup.district), 'warn');
            return;
          }
        } else if (action.supplierId) {
          const sup = SUPPLIERS.find((s) => s.id === action.supplierId);
          if (sup && !isDistrictBusinessUnlocked(gs, sup.district)) {
            this.callbacks.emitToastToUser(worldId, userId, getDistrictNoInfluenceMessage(sup.district), 'warn');
            return;
          }
        }

        const unitCost = Math.round(item.buyPrice * (1 + surcharge));
        const totalCost = unitCost * qty;
        if (gs.cash < totalCost) {
          this.callbacks.emitToastToUser(worldId, userId, 'Nicht genug Bargeld!', 'warn');
          return;
        }
        const space = getBackpackCapacity(gs) - getBackpackCount(gs.backpack);
        if (space < qty) {
          this.callbacks.emitToastToUser(worldId, userId, 'Rucksack ist voll!', 'warn');
          return;
        }
        const added = addItemToBackpack(gs, item.id, qty);
        gs = {
          ...added.next,
          cash: added.next.cash - totalCost,
          stats: {
            ...added.next.stats,
            rawBought: added.next.stats.rawBought + (item.category === 'raw' ? qty : 0),
          },
        };
        this.callbacks.emitToastToUser(worldId, userId, `Gekauft: ${qty}x ${item.name} (-$${totalCost})`, 'info');
        if (surcharge === 0 && item.category === 'raw') {
          this.callbacks.emitSuspiciousPulse(worldId, userId, 22, 'Verdächtiger Rohstoff-Handel von Streife gesichtet!');
        }
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'buy_property': {
        const prop = PROPERTIES.find((p) => p.id === action.propertyId);
        if (!prop) return;
        if (!isDistrictBusinessUnlocked(gs, prop.district)) {
          this.callbacks.emitToastToUser(worldId, userId, getDistrictNoInfluenceMessage(prop.district), 'warn');
          return;
        }
        if (gs.properties[prop.id]?.owned || gs.bank < prop.price || gs.level < prop.minLevel) {
          this.callbacks.emitToastToUser(worldId, userId, 'Kaufbedingungen nicht erfüllt.', 'warn');
          return;
        }
        gs = awardXp(
          {
            ...gs,
            bank: gs.bank - prop.price,
            properties: {
              ...gs.properties,
              [prop.id]: {
                ...gs.properties[prop.id],
                owned: true,
              },
            },
          },
          120
        ).next;
        gs = shiftDistrictInfluence(gs, prop.district, 'player', 14).next;
        this.callbacks.emitToastToRoom(worldId, `${player.displayName} hat ${prop.name} für die Crew erworben!`, 'success');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'start_craft': {
        const rec = RECIPES.find((r) => r.id === action.recipeId);
        const prop = PROPERTIES.find((p) => p.id === action.propertyId);
        if (!rec || !prop) return;
        if (!gs.properties[prop.id]?.owned) return;
        if ((gs.backpack[rec.inputItemId] ?? 0) < rec.inputQty) return;
        if (rec.secondaryItemId && (gs.backpack[rec.secondaryItemId] ?? 0) < (rec.secondaryQty ?? 1)) return;
        const activeCount = gs.activeBatches.filter((b) => b.propertyId === prop.id).length;
        if (activeCount >= prop.workbenches) return;

        const speedRank = gs.upgrades['labor_speed'] ?? 0;
        const durationSec = Math.max(3, Math.round(rec.durationSec * Math.pow(0.8, speedRank)));
        gs = removeItemFromBackpack(gs, rec.inputItemId, rec.inputQty);
        if (rec.secondaryItemId) {
          gs = removeItemFromBackpack(gs, rec.secondaryItemId, rec.secondaryQty ?? 1);
        }
        gs = {
          ...gs,
          activeBatches: [
            ...gs.activeBatches,
            {
              id: `batch_${Date.now()}_${Math.random()}`,
              recipeId: rec.id,
              propertyId: prop.id,
              startedAt: Date.now(),
              durationSec,
              outputItemId: rec.outputItemId,
              outputQty: rec.outputQty,
              xpReward: rec.xpReward,
            },
          ],
        };
        this.callbacks.emitToastToRoom(worldId, `${player.displayName}: Verarbeitung gestartet (${rec.name}, ${durationSec}s)`, 'info');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'transfer_item': {
        const propState = gs.properties[action.propertyId];
        const qty = Math.max(1, Math.floor(action.qty));
        if (!propState?.owned) return;
        if (action.toStorage) {
          if ((gs.backpack[action.itemId] ?? 0) < qty) return;
          gs = removeItemFromBackpack(gs, action.itemId, qty);
          gs = {
            ...gs,
            properties: {
              ...gs.properties,
              [action.propertyId]: {
                ...propState,
                storedItems: {
                  ...propState.storedItems,
                  [action.itemId]: (propState.storedItems[action.itemId] ?? 0) + qty,
                },
              },
            },
          };
        } else {
          const inStore = propState.storedItems[action.itemId] ?? 0;
          if (inStore < qty) return;
          const res = addItemToBackpack(gs, action.itemId, qty);
          if (res.added <= 0) return;
          const nextStore = { ...propState.storedItems };
          if (inStore - res.added <= 0) delete nextStore[action.itemId];
          else nextStore[action.itemId] = inStore - res.added;
          gs = {
            ...res.next,
            properties: {
              ...res.next.properties,
              [action.propertyId]: {
                ...propState,
                storedItems: nextStore,
              },
            },
          };
        }
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'hire_staff': {
        const prop = PROPERTIES.find((p) => p.id === action.propertyId);
        const cost = action.role === 'dealer' ? 650 : 850;
        const ps = gs.properties[action.propertyId];
        if (!prop || !ps?.owned || gs.bank < cost || ps.staffDealers + ps.staffChemists >= prop.maxStaff) return;
        gs = {
          ...gs,
          bank: gs.bank - cost,
          properties: {
            ...gs.properties,
            [action.propertyId]: {
              ...ps,
              staffDealers: ps.staffDealers + (action.role === 'dealer' ? 1 : 0),
              staffChemists: ps.staffChemists + (action.role === 'chemist' ? 1 : 0),
            },
          },
        };
        this.callbacks.emitToastToRoom(
          worldId,
          `${player.displayName} hat einen ${action.role === 'dealer' ? 'Dealer' : 'Chemiker'} für ${prop.name} eingestellt!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'execute_mix': {
        const ids = action.ingredientIds;
        if (!ids || ids.length === 0 || ids.length > 4) {
          this.callbacks.emitToastToUser(worldId, userId, 'Ungültige Anzahl an Zutaten (1 bis 4 erlaubt).', 'warn');
          return;
        }
        // Verify backpack inventory
        const counts: Record<string, number> = {};
        for (const id of ids) {
          counts[id] = (counts[id] ?? 0) + 1;
        }
        for (const [id, reqQty] of Object.entries(counts)) {
          if ((gs.backpack[id] ?? 0) < reqQty) {
            this.callbacks.emitToastToUser(worldId, userId, `Nicht genug ${ITEMS[id]?.name ?? id} im Rucksack!`, 'warn');
            return;
          }
        }
        // Remove ingredients
        for (const [id, reqQty] of Object.entries(counts)) {
          gs = removeItemFromBackpack(gs, id, reqQty);
        }
        // Compute mix result
        const resultDef = computeMixingResult(ids);
        // Add result item to backpack if space permits
        const addRes = addItemToBackpack(gs, resultDef.resultId, 1);
        if (addRes.added <= 0) {
          this.callbacks.emitToastToUser(worldId, userId, 'Rucksack ist zu voll für das Mischergebnis!', 'warn');
          return;
        }
        gs = addRes.next;
        gs = awardXp(gs, 45).next;
        this.callbacks.emitToastToRoom(
          worldId,
          `${player.displayName} hat eine neue Mischung kreiert: ${resultDef.name} (${resultDef.rarity})!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'launder_cash': {
        const prop = PROPERTIES.find((p) => p.id === action.propertyId);
        const amount = Math.floor(action.amount);
        const ps = gs.properties[action.propertyId];
        if (!prop || amount <= 0 || !ps?.owned || gs.cash < amount || ps.launderedToday + amount > prop.dailyLaunderCap) {
          return;
        }
        const cleanBank = Math.round(amount * 0.95);
        gs = {
          ...gs,
          cash: gs.cash - amount,
          bank: gs.bank + cleanBank,
          properties: {
            ...gs.properties,
            [action.propertyId]: {
              ...ps,
              launderedToday: ps.launderedToday + amount,
            },
          },
          stats: {
            ...gs.stats,
            totalLaundered: gs.stats.totalLaundered + amount,
          },
        };
        this.callbacks.emitToastToUser(worldId, userId, `$${amount} gewaschen → +$${cleanBank} Bankkonto`, 'success');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'atm_transfer': {
        const amount = Math.floor(action.amount);
        if (amount <= 0) return;
        if (action.toBank) {
          if (gs.cash < amount) return;
          const afterTax = Math.round(amount * 0.9);
          gs = { ...gs, cash: gs.cash - amount, bank: gs.bank + afterTax };
          this.callbacks.emitToastToUser(worldId, userId, `$${amount} eingezahlt (+$${afterTax} nach Gebühr)`, 'info');
        } else {
          if (gs.bank < amount) return;
          gs = { ...gs, bank: gs.bank - amount, cash: gs.cash + amount };
          this.callbacks.emitToastToUser(worldId, userId, `$${amount} abgehoben`, 'info');
        }
        playerDirty = true;
        break;
      }

      case 'deliver_order': {
        const ord = gs.orders.find((o) => o.id === action.orderId);
        if (!ord) return;
        if (!isDistrictBusinessUnlocked(gs, ord.district)) {
          this.callbacks.emitToastToUser(worldId, userId, getDistrictNoInfluenceMessage(ord.district), 'warn');
          return;
        }
        if ((gs.backpack[ord.itemId] ?? 0) < ord.quantity) return;
        gs = removeItemFromBackpack(gs, ord.itemId, ord.quantity);
        gs = {
          ...gs,
          cash: gs.cash + ord.offerTotal,
          orders: gs.orders.filter((o) => o.id !== ord.id),
          heat: Math.min(100, gs.heat + 8),
          stats: {
            ...gs.stats,
            dealsCompleted: gs.stats.dealsCompleted + 1,
            totalCashEarned: gs.stats.totalCashEarned + ord.offerTotal,
          },
        };
        gs = awardXp(gs, 55 * ord.quantity).next;
        this.callbacks.emitToastToRoom(
          worldId,
          `${player.displayName} hat Auftrag für ${ord.npcName} geliefert (+$${ord.offerTotal})!`,
          'success'
        );
        this.callbacks.emitSuspiciousPulse(worldId, userId, 28, 'Polizei hat die Übergabe beobachtet!');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'buy_upgrade': {
        const upg = UPGRADES.find((u) => u.id === action.upgradeId);
        if (!upg) return;
        const rank = gs.upgrades[upg.id] ?? 0;
        const price = Math.round(upg.price * Math.pow(1.45, rank));
        if (rank >= upg.maxRank || gs.level < upg.minLevel || gs.bank < price) return;
        gs = {
          ...gs,
          bank: gs.bank - price,
          upgrades: {
            ...gs.upgrades,
            [upg.id]: rank + 1,
          },
        };
        this.callbacks.emitToastToUser(worldId, userId, `Upgrade installiert: ${upg.name} (Stufe ${rank + 1})`, 'success');
        playerDirty = true;
        break;
      }

      case 'cartel_action': {
        const npc = CARTEL_NPCS.find((c) => c.id === action.npcId);
        if (!npc) return;
        if (action.action === 'talk') {
          const repGain = gs.stats.talkedToBenzie ? 4 : 8;
          const nextRep = Math.min(100, gs.benzieRep + repGain);
          gs = {
            ...gs,
            benzieRep: nextRep,
            factionRelations: { ...gs.factionRelations, benzie: nextRep },
            stats: { ...gs.stats, talkedToBenzie: true },
          };
          this.callbacks.emitToastToUser(worldId, userId, `Gespräch mit ${npc.name}: Benzie-Ruf gestiegen!`, 'info');
        } else if (action.action === 'tribute') {
          if (gs.cash < 300) {
            this.callbacks.emitToastToUser(worldId, userId, 'Nicht genug Bargeld ($300 benötigt).', 'warn');
            return;
          }
          const nextRep = Math.min(100, gs.benzieRep + 12);
          gs = {
            ...gs,
            cash: gs.cash - 300,
            benzieRep: nextRep,
            factionRelations: {
              ...gs.factionRelations,
              benzie: nextRep,
              westside_crew: Math.max(-100, (gs.factionRelations.westside_crew ?? 0) - 4),
            },
            stats: { ...gs.stats, cartelTasksCompleted: gs.stats.cartelTasksCompleted + 1 },
          };
          gs = shiftDistrictInfluence(gs, npc.district, 'benzie', 8).next;
          gs = awardXp(gs, 35).next;
          this.callbacks.emitToastToRoom(worldId, `${player.displayName} zahlt Tribut an ${npc.name} (+12 Benzie-Ruf).`, 'success');
        } else if (action.action === 'deliver_pack') {
          const firstProd = Object.entries(gs.backpack).find(([id, qty]) => qty > 0 && ITEMS[id]?.category === 'product');
          if (!firstProd) return;
          const [itemId] = firstProd;
          const payout = Math.round((ITEMS[itemId]?.baseStreetPrice ?? 80) * 2.2);
          gs = removeItemFromBackpack(gs, itemId, 1);
          const nextRep = Math.min(100, gs.benzieRep + 18);
          gs = {
            ...gs,
            cash: gs.cash + payout,
            benzieRep: nextRep,
            factionRelations: { ...gs.factionRelations, benzie: nextRep },
            stats: {
              ...gs.stats,
              totalCashEarned: gs.stats.totalCashEarned + payout,
              cartelTasksCompleted: gs.stats.cartelTasksCompleted + 1,
            },
          };
          gs = shiftDistrictInfluence(gs, npc.district, 'benzie', 10).next;
          gs = awardXp(gs, 60).next;
          this.callbacks.emitToastToRoom(worldId, `Kartell-Paket an ${npc.name} geliefert (+$${payout}, +18 Ruf)!`, 'success');
        }
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'territory_campaign': {
        if (!isDistrictBusinessUnlocked(gs, action.districtId)) {
          this.callbacks.emitToastToUser(worldId, userId, getDistrictNoInfluenceMessage(action.districtId), 'warn');
          return;
        }
        const cost = action.mode === 'player' ? 450 : 300;
        if (gs.cash < cost) {
          this.callbacks.emitToastToUser(worldId, userId, `Nicht genug Bargeld ($${cost} benötigt).`, 'warn');
          return;
        }
        gs = { ...gs, cash: gs.cash - cost };
        if (action.mode === 'benzie') {
          const nextRep = Math.min(100, gs.benzieRep + 8);
          gs = { ...gs, benzieRep: nextRep, factionRelations: { ...gs.factionRelations, benzie: nextRep } };
        } else {
          gs = {
            ...gs,
            factionRelations: {
              ...gs.factionRelations,
              westside_crew: Math.max(-100, (gs.factionRelations.westside_crew ?? 0) - 5),
            },
          };
        }
        const shifted = shiftDistrictInfluence(
          gs,
          action.districtId,
          action.mode,
          action.mode === 'player' ? 18 : 15
        );
        gs = awardXp(shifted.next, 45).next;
        if (shifted.newDominant) {
          this.callbacks.emitToastToRoom(
            worldId,
            `${DISTRICTS[action.districtId].name} wird jetzt von ${FACTIONS[shifted.newDominant].name} kontrolliert!`,
            'success'
          );
        } else {
          this.callbacks.emitToastToRoom(
            worldId,
            `${player.displayName}: Einfluss-Kampagne in ${DISTRICTS[action.districtId].name} gestartet.`,
            'info'
          );
        }
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'start_district_quest': {
        const res = startDistrictQuest(gs, action.districtId);
        if (!res.ok) {
          this.callbacks.emitToastToUser(worldId, userId, res.error ?? 'Quest konnte nicht gestartet werden.', 'warn');
          return;
        }
        gs = res.next;
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `Gebietsquest gestartet: ${DISTRICTS[action.districtId].name}!`,
          'info'
        );
        playerDirty = true;
        break;
      }

      case 'defeat_district_benzie': {
        const res = defeatDistrictBenzie(gs, action.districtId);
        if (!res.ok) {
          this.callbacks.emitToastToUser(worldId, userId, res.error ?? 'Voraussetzungen nicht erfüllt.', 'warn');
          return;
        }
        gs = res.next;
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `Benzies in ${DISTRICTS[action.districtId].name} besiegt! Dealen & Geschäfte sind hier jetzt für dich freigeschaltet.`,
          'success'
        );
        this.callbacks.emitToastToRoom(
          worldId,
          `${player.displayName} hat die Benzies in ${DISTRICTS[action.districtId].name} besiegt!`,
          'info'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'visit_district': {
        const visitedRes = evaluateDistrictQuests(gs, action.districtId);
        if (visitedRes.newlyVisited) {
          gs = visitedRes.next;
          playerDirty = true;
        }
        break;
      }

      case 'arrest': {
        if (player.vehicleId) {
          this.exitVehicle(worldId, userId, -24, -123);
        }
        player.houseSession = null;
        const fine = Math.min(gs.cash + gs.bank, 180 + gs.wantedStars * 90);
        let remFine = fine;
        let nextCash = gs.cash;
        let nextBank = gs.bank;
        if (nextCash >= remFine) nextCash -= remFine;
        else {
          remFine -= nextCash;
          nextCash = 0;
          nextBank = Math.max(0, nextBank - remFine);
        }
        const nextPack: Record<string, number> = {};
        for (const [id, qty] of Object.entries(gs.backpack)) {
          if (ITEMS[id]?.category !== 'product') nextPack[id] = qty;
        }
        gs = {
          ...gs,
          cash: nextCash,
          bank: nextBank,
          heat: 0,
          wantedStars: 0,
          backpack: nextPack,
          stats: { ...gs.stats, timesArrested: gs.stats.timesArrested + 1 },
        };
        player.x = -24;
        player.z = -123;
        this.callbacks.emitTeleportUser(worldId, userId, -24, -123);
        this.callbacks.emitPresenceUpdated?.(worldId);
        this.callbacks.emitToastToUser(worldId, userId, 'Von der Polizei geschnappt! Ware beschlagnahmt.', 'warn');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'police_spotted': {
        const nextHeat = Math.min(100, Math.max(24, gs.heat + action.heatGain));
        gs = {
          ...gs,
          heat: nextHeat,
          wantedStars: Math.min(5, Math.floor(nextHeat / 20)),
        };
        this.callbacks.emitToastToUser(worldId, userId, action.reason, 'warn');
        playerDirty = true;
        break;
      }

      case 'pursuit_escaped': {
        gs = awardXp(gs, 35).next;
        this.callbacks.emitToastToUser(worldId, userId, 'Fahndung abgeschüttelt! (+35 XP)', 'success');
        playerDirty = true;
        break;
      }

      case 'heat_decay': {
        const h = Math.max(0, Math.min(100, action.newHeat));
        gs = {
          ...gs,
          heat: h,
          wantedStars: Math.min(5, Math.floor(h / 20)),
        };
        playerDirty = true;
        break;
      }

      case 'buy_house': {
        const houseDef = HOUSE_BY_ID[action.houseId];
        if (!houseDef) return;
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        if (houseDef.isStarterHouse || houses[houseDef.id]?.owned) {
          this.callbacks.emitToastToUser(worldId, userId, 'Dieses Haus gehört dir bereits.', 'info');
          return;
        }
        if (!isDistrictBusinessUnlocked(gs, houseDef.district)) {
          this.callbacks.emitToastToUser(worldId, userId, getDistrictNoInfluenceMessage(houseDef.district), 'warn');
          return;
        }
        if (gs.level < houseDef.minLevel) {
          this.callbacks.emitToastToUser(worldId, userId, `Benötigt mindestens Level ${houseDef.minLevel}.`, 'warn');
          return;
        }
        const totalFunds = gs.bank + gs.cash;
        if (totalFunds < houseDef.price) {
          this.callbacks.emitToastToUser(worldId, userId, `Nicht genug Geld ($${houseDef.price} benötigt).`, 'warn');
          return;
        }
        let nextBank = gs.bank;
        let nextCash = gs.cash;
        let remaining = houseDef.price;
        if (nextBank >= remaining) {
          nextBank -= remaining;
        } else {
          remaining -= nextBank;
          nextBank = 0;
          nextCash = Math.max(0, nextCash - remaining);
        }

        const existingHouse = houses[houseDef.id] ?? {
          houseId: houseDef.id,
          owned: false,
          furniture: [],
          allowedVisitors: [],
          isPublicToWorld: false,
        };
        houses[houseDef.id] = {
          ...existingHouse,
          owned: true,
          purchasedAt: Date.now(),
        };
        gs = awardXp(
          {
            ...gs,
            bank: nextBank,
            cash: nextCash,
            houses,
          },
          150
        ).next;
        gs = shiftDistrictInfluence(gs, houseDef.district, 'player', 12).next;
        player.houses = gs.houses;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        this.callbacks.emitToastToRoom(
          worldId,
          `${player.displayName} hat das Anwesen „${houseDef.name}“ in ${DISTRICTS[houseDef.district].name} gekauft!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'place_furniture': {
        const houseDef = HOUSE_BY_ID[action.houseId];
        const itemDef = FURNITURE_CATALOG[action.itemId];
        if (!houseDef || !itemDef) return;
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        const ph = houses[houseDef.id];
        if (!ph?.owned) {
          this.callbacks.emitToastToUser(worldId, userId, 'Du besitzt dieses Haus nicht.', 'warn');
          return;
        }
        if (ph.furniture.length >= houseDef.maxFurniture) {
          this.callbacks.emitToastToUser(worldId, userId, `Möbel-Limit (${houseDef.maxFurniture}) erreicht.`, 'warn');
          return;
        }
        const safeRotY = Number.isFinite(action.rotY) ? action.rotY : 0;
        const floor = Math.max(0, Math.min(houseDef.floors - 1, Math.round(action.floor)));
        const check = validateFurniturePlacement(
          houseDef,
          ph.furniture,
          itemDef.id,
          action.x,
          action.z,
          safeRotY,
          floor
        );
        if (!check.valid) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            `Platzierung nicht möglich: ${check.reason ?? 'Ungültige Stelle.'}`,
            'warn'
          );
          return;
        }

        let nextBank = gs.bank;
        let nextCash = gs.cash;
        let nextGs = gs;
        const hasInBackpack = (gs.backpack[itemDef.id] ?? 0) > 0;
        const useInventory = Boolean(action.fromInventory || (itemDef.isPot && hasInBackpack));

        if (useInventory) {
          if (!hasInBackpack) {
            this.callbacks.emitToastToUser(worldId, userId, 'Dieser Blumentopf ist nicht in deinem Rucksack.', 'warn');
            return;
          }
          nextGs = removeItemFromBackpack(gs, itemDef.id, 1);
          nextBank = nextGs.bank;
          nextCash = nextGs.cash;
        } else {
          if (gs.bank + gs.cash < itemDef.price) {
            this.callbacks.emitToastToUser(worldId, userId, `Nicht genug Geld ($${itemDef.price} benötigt).`, 'warn');
            return;
          }
          let rem = itemDef.price;
          if (nextBank >= rem) nextBank -= rem;
          else {
            rem -= nextBank;
            nextBank = 0;
            nextCash = Math.max(0, nextCash - rem);
          }
        }

        const clamped = clampInsideHouse(houseDef, action.x, action.z, 0.22);
        const placed: PlacedFurnitureItem = {
          instanceId: `furn_${crypto.randomUUID()}`,
          itemId: itemDef.id,
          x: clamped.x,
          y: floor * houseDef.floorHeight,
          z: clamped.z,
          rotY: safeRotY,
          floor,
        };
        houses[houseDef.id] = {
          ...ph,
          furniture: [...ph.furniture, placed],
        };
        gs = { ...nextGs, bank: nextBank, cash: nextCash, houses };
        player.houses = gs.houses;
        player.backpack = gs.backpack;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          useInventory
            ? `${itemDef.name} aus dem Rucksack platziert.`
            : `${itemDef.name} platziert (-$${itemDef.price}).`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'move_furniture': {
        const houseDef = HOUSE_BY_ID[action.houseId];
        if (!houseDef) return;
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        const ph = houses[houseDef.id];
        if (!ph?.owned) return;
        const existing = ph.furniture.find((f) => f.instanceId === action.instanceId);
        if (!existing) return;
        const safeRotY = Number.isFinite(action.rotY) ? action.rotY : existing.rotY;
        const floor = Math.max(0, Math.min(houseDef.floors - 1, Math.round(action.floor)));
        const check = validateFurniturePlacement(
          houseDef,
          ph.furniture,
          existing.itemId,
          action.x,
          action.z,
          safeRotY,
          floor,
          existing.instanceId
        );
        if (!check.valid) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            `Verschieben nicht möglich: ${check.reason ?? 'Ungültige Stelle.'}`,
            'warn'
          );
          return;
        }
        const clamped = clampInsideHouse(houseDef, action.x, action.z, 0.22);
        const nextFurn = ph.furniture.map((f) => {
          if (f.instanceId !== action.instanceId) return f;
          return {
            ...f,
            x: clamped.x,
            y: floor * houseDef.floorHeight,
            z: clamped.z,
            rotY: safeRotY,
            floor,
          };
        });
        houses[houseDef.id] = { ...ph, furniture: nextFurn };
        gs = { ...gs, houses };
        player.houses = gs.houses;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'remove_furniture': {
        const houseDef = HOUSE_BY_ID[action.houseId];
        if (!houseDef) return;
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        const ph = houses[houseDef.id];
        if (!ph?.owned) return;
        const target = ph.furniture.find((f) => f.instanceId === action.instanceId);
        if (!target) return;
        const def = FURNITURE_CATALOG[target.itemId];
        houses[houseDef.id] = {
          ...ph,
          furniture: ph.furniture.filter((f) => f.instanceId !== action.instanceId),
        };
        if (action.pickupToInventory && def?.isPot) {
          const addRes = addItemToBackpack(gs, def.id, 1);
          if (addRes.added <= 0) {
            this.callbacks.emitToastToUser(worldId, userId, 'Rucksack ist voll!', 'warn');
            return;
          }
          gs = { ...addRes.next, houses };
          player.backpack = gs.backpack;
          this.callbacks.emitToastToUser(worldId, userId, `${def.name} wieder in den Rucksack aufgenommen.`, 'info');
        } else {
          const refund = def ? Math.round(def.price * 0.5) : 0;
          gs = { ...gs, bank: gs.bank + refund, houses };
          this.callbacks.emitToastToUser(worldId, userId, `Möbelstück entfernt (+$${refund} Rückerstattung).`, 'info');
        }
        player.houses = gs.houses;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'fill_pot_soil': {
        if (action.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, 'Nur der Hausbesitzer kann eigene Töpfe befüllen.', 'warn');
          return;
        }
        const houseDef = HOUSE_BY_ID[action.houseId];
        if (!houseDef || !isSoilItem(action.soilItemId)) {
          this.callbacks.emitToastToUser(worldId, userId, 'Ungültige Erde aus dem Gartenshop.', 'warn');
          return;
        }
        if ((gs.backpack[action.soilItemId] ?? 0) < 1) {
          this.callbacks.emitToastToUser(worldId, userId, 'Keine passende Erde im Rucksack.', 'warn');
          return;
        }
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        const ph = houses[houseDef.id];
        if (!ph?.owned) return;
        const pot = ph.furniture.find((f) => f.instanceId === action.instanceId);
        const potDef = pot ? FURNITURE_CATALOG[pot.itemId] : undefined;
        if (!pot || !potDef?.isPot) return;
        if (pot.soilItemId) {
          this.callbacks.emitToastToUser(worldId, userId, 'Dieser Blumentopf ist bereits mit Erde gefüllt.', 'info');
          return;
        }
        gs = removeItemFromBackpack(gs, action.soilItemId, 1);
        houses[houseDef.id] = {
          ...ph,
          furniture: ph.furniture.map((f) =>
            f.instanceId === pot.instanceId
              ? { ...f, soilItemId: action.soilItemId, soilFilledAt: Date.now() }
              : f
          ),
        };
        gs = { ...gs, houses };
        player.backpack = gs.backpack;
        player.houses = gs.houses;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `${ITEMS[action.soilItemId]?.name ?? 'Erde'} in ${potDef.name} eingefüllt!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'plant_house_pot': {
        if (action.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, 'Nur der Hausbesitzer kann eigene Töpfe bepflanzen.', 'warn');
          return;
        }
        const houseDef = HOUSE_BY_ID[action.houseId];
        const seedCfg = SEED_GROW_CONFIG[action.seedId];
        if (!houseDef || !seedCfg) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            'Nur gültige Samen vom illegalen Händler dürfen eingepflanzt werden.',
            'warn'
          );
          return;
        }
        if ((gs.backpack[action.seedId] ?? 0) < 1) {
          this.callbacks.emitToastToUser(worldId, userId, 'Kein passender Samen im Rucksack.', 'warn');
          return;
        }
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        const ph = houses[houseDef.id];
        if (!ph?.owned) return;
        const pot = ph.furniture.find((f) => f.instanceId === action.instanceId);
        const potDef = pot ? FURNITURE_CATALOG[pot.itemId] : undefined;
        if (!pot || !potDef?.isPot) return;
        if (!pot.soilItemId) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            'Fülle zuerst Erde aus dem Gartenshop in diesen Blumentopf.',
            'warn'
          );
          return;
        }
        if (pot.plant) {
          this.callbacks.emitToastToUser(worldId, userId, 'In diesem Topf wächst bereits eine Pflanze.', 'warn');
          return;
        }
        gs = removeItemFromBackpack(gs, action.seedId, 1);
        // Feste, unveränderliche Wachstumsdauer anhand der Sorte: 600s (10 Min.) oder 900s (15 Min.)
        const growDurationSec = seedCfg.baseGrowSec;
        const yieldQty = seedCfg.baseYieldQty + (potDef.potYieldBonus ?? 0);
        houses[houseDef.id] = {
          ...ph,
          furniture: ph.furniture.map((f) =>
            f.instanceId === pot.instanceId
              ? {
                  ...f,
                  plant: {
                    seedId: seedCfg.seedId,
                    plantedAt: Date.now(),
                    growDurationSec,
                    yieldItemId: seedCfg.fruitItemId,
                    yieldQty,
                  },
                }
              : f
          ),
        };
        gs = { ...gs, houses };
        player.backpack = gs.backpack;
        player.houses = gs.houses;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `${seedCfg.plantName} eingepflanzt (${growDurationSec === 900 ? '15 Min.' : '10 Min.'} bis zur Ernte)!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'harvest_house_pot': {
        if (action.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, 'Nur der Hausbesitzer kann seine Pflanzen ernten.', 'warn');
          return;
        }
        const houseDef = HOUSE_BY_ID[action.houseId];
        if (!houseDef) return;
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        const ph = houses[houseDef.id];
        if (!ph?.owned) return;
        const pot = ph.furniture.find((f) => f.instanceId === action.instanceId);
        if (!pot?.plant || pot.plant.harvestedAt) return;

        // Serverseitige Prüfung der exakten Sorten-Wachstumsdauer anhand des Zeitstempels
        const growth = computePlantGrowthStatus(pot.plant, Date.now());
        if (!growth.ready) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            `Noch nicht ausgewachsen (${growth.pct}% · ${formatGrowthRemaining(growth.remainingSec)} verbleibend).`,
            'warn'
          );
          return;
        }

        const fruitItemId = growth.seedCfg?.fruitItemId ?? pot.plant.yieldItemId;
        const potDef = FURNITURE_CATALOG[pot.itemId];
        const expectedYieldQty = Math.max(
          1,
          Math.min(12, pot.plant.yieldQty || (growth.seedCfg?.baseYieldQty ?? 5) + (potDef?.potYieldBonus ?? 0))
        );

        const addRes = addItemToBackpack(gs, fruitItemId, expectedYieldQty);
        if (addRes.added < expectedYieldQty) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            `Nicht genug Platz im Rucksack (${expectedYieldQty} freie Plätze benötigt).`,
            'warn'
          );
          return;
        }

        const harvestedName = ITEMS[fruitItemId]?.name ?? fruitItemId;
        const nowTs = Date.now();
        gs = addRes.next;
        houses[houseDef.id] = {
          ...ph,
          furniture: ph.furniture.map((f) =>
            f.instanceId === pot.instanceId
              ? {
                  ...f,
                  plant: undefined,
                  lastHarvest: {
                    seedId: pot.plant!.seedId,
                    fruitItemId,
                    qty: addRes.added,
                    harvestedAt: nowTs,
                  },
                }
              : f
          ),
        };
        gs = awardXp({ ...gs, houses }, 35).next;
        player.backpack = gs.backpack;
        player.houses = gs.houses;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `Ernte: +${addRes.added}x ${harvestedName} (+35 XP)! Topf bleibt erhalten.`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'set_house_visit_permission': {
        const houseDef = HOUSE_BY_ID[action.houseId];
        if (!houseDef) return;
        const houses = { ...(gs.houses ?? createInitialPlayerHouses()) };
        const ph = houses[houseDef.id];
        if (!ph?.owned) {
          this.callbacks.emitToastToUser(worldId, userId, 'Du besitzt dieses Haus nicht.', 'warn');
          return;
        }
        let nextVisitors = [...ph.allowedVisitors];
        if (action.targetUserId && typeof action.allowed === 'boolean') {
          if (action.allowed) {
            if (!nextVisitors.includes(action.targetUserId)) nextVisitors.push(action.targetUserId);
          } else {
            nextVisitors = nextVisitors.filter((id) => id !== action.targetUserId);
            // If that visitor is currently inside this house, send them outside!
            const targetPlayer = room.players.get(action.targetUserId);
            if (
              targetPlayer?.houseSession &&
              targetPlayer.houseSession.houseId === houseDef.id &&
              targetPlayer.houseSession.ownerUserId === userId &&
              !ph.isPublicToWorld &&
              action.isPublicToWorld !== true
            ) {
              targetPlayer.houseSession = null;
              targetPlayer.x = houseDef.doorPos.x;
              targetPlayer.y = 0;
              targetPlayer.z = houseDef.doorPos.z;
              savePlayerWorldState(worldId, targetPlayer);
              this.callbacks.emitPlayerSync(worldId, targetPlayer.userId, targetPlayer);
              this.callbacks.emitToastToUser(
                worldId,
                targetPlayer.userId,
                `Dein Besuchsrecht für „${houseDef.name}“ wurde entzogen.`,
                'warn'
              );
              this.callbacks.emitPresenceUpdated?.(worldId);
            }
          }
        }
        const nextPublic =
          typeof action.isPublicToWorld === 'boolean' ? action.isPublicToWorld : ph.isPublicToWorld;
        houses[houseDef.id] = {
          ...ph,
          allowedVisitors: nextVisitors,
          isPublicToWorld: nextPublic,
        };
        gs = { ...gs, houses };
        player.houses = gs.houses;
        savePlayerWorldState(worldId, player);
        room.shared.worldHouses = loadWorldHouses(worldId);
        this.callbacks.emitToastToUser(worldId, userId, 'Besuchsrechte aktualisiert.', 'success');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'enter_house': {
        const houseDef = HOUSE_BY_ID[action.houseId];
        if (!houseDef) return;
        if (player.vehicleId) {
          this.exitVehicle(worldId, userId, houseDef.doorPos.x, houseDef.doorPos.z);
        }
        const isSelf = action.ownerUserId === userId;
        if (!isSelf) {
          // Verify permission against live online owner OR DB state
          const onlineOwner = room.players.get(action.ownerUserId);
          let ownerHouse: PlayerHouseState | undefined;
          if (onlineOwner) {
            ownerHouse = onlineOwner.houses?.[houseDef.id];
          } else {
            const row = db
              .prepare('SELECT houses_json FROM world_player_states WHERE world_id = ? AND user_id = ?')
              .get(worldId, action.ownerUserId);
            if (row?.houses_json) {
              try {
                const parsed = mergePlayerHouses(
                  JSON.parse(String(row.houses_json)) as Partial<Record<string, PlayerHouseState>>
                );
                ownerHouse = parsed[houseDef.id];
              } catch {
                ownerHouse = undefined;
              }
            }
          }
          const allowed =
            Boolean(ownerHouse?.owned) &&
            (Boolean(ownerHouse?.isPublicToWorld) || Boolean(ownerHouse?.allowedVisitors?.includes(userId)));
          if (!allowed) {
            this.callbacks.emitToastToUser(
              worldId,
              userId,
              'Zutritt verweigert: Der Besitzer hat dir noch kein Besuchsrecht erteilt.',
              'warn'
            );
            return;
          }
        }
        player.houseSession = { houseId: houseDef.id, ownerUserId: action.ownerUserId };
        player.x = houseDef.spawnLocal.x;
        player.y = 0;
        player.z = houseDef.spawnLocal.z;
        playerDirty = true;
        this.callbacks.emitPresenceUpdated?.(worldId);
        break;
      }

      case 'leave_house': {
        const prev = player.houseSession;
        const houseDef = prev ? HOUSE_BY_ID[prev.houseId] : undefined;
        player.houseSession = null;
        if (houseDef) {
          player.x = houseDef.doorPos.x;
          player.y = 0;
          player.z = houseDef.doorPos.z;
        }
        playerDirty = true;
        this.callbacks.emitPresenceUpdated?.(worldId);
        break;
      }

      case 'buy_shop_item': {
        const shop = SHOP_BY_ID[action.shopId];
        const itemDef = shop?.items.find((i) => i.id === action.itemId);
        if (!shop || !itemDef) return;
        const resolveInventoryId = itemDef.seedId || itemDef.furnitureItemId || itemDef.id;
        // Samen und verkaufbare Früchte sind in normalen Shops strengstens gesperrt!
        if (
          itemDef.isSeed ||
          isIllegalDealerSeed(resolveInventoryId) ||
          ITEMS[resolveInventoryId]?.category === 'product'
        ) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            'Samen sind nur beim illegalen Händler erhältlich. Fertige Früchte müssen selbst angebaut werden.',
            'warn'
          );
          return;
        }
        const qty = Math.max(1, Math.min(99, Math.round(action.quantity || 1)));
        const totalCost = itemDef.price * qty;
        const totalFunds = gs.bank + gs.cash;
        if (totalFunds < totalCost) {
          this.callbacks.emitToastToUser(worldId, userId, `Nicht genug Geld ($${totalCost.toLocaleString('de-DE')} benötigt).`, 'warn');
          return;
        }
        let nextBank = gs.bank;
        let nextCash = gs.cash;
        let rem = totalCost;
        if (nextBank >= rem) nextBank -= rem;
        else {
          rem -= nextBank;
          nextBank = 0;
          nextCash = Math.max(0, nextCash - rem);
        }

        const backpack = { ...gs.backpack };
        backpack[resolveInventoryId] = (backpack[resolveInventoryId] || 0) + qty;

        gs = {
          ...gs,
          bank: nextBank,
          cash: nextCash,
          backpack,
        };
        player.cash = gs.cash;
        player.bank = gs.bank;
        player.backpack = gs.backpack;
        savePlayerWorldState(worldId, player);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `Kauf erfolgreich: ${qty}x ${itemDef.name} (-$${totalCost.toLocaleString('de-DE')})!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'buy_vehicle': {
        const catalogItem = VEHICLE_CATALOG_BY_ID[action.catalogId];
        if (!catalogItem) {
          this.callbacks.emitToastToUser(worldId, userId, 'Unbekanntes Fahrzeugmodell.', 'warn');
          return;
        }
        // Idempotency protection against duplicate rapid purchases
        const reqKey = action.requestId ? `${userId}:${String(action.requestId).slice(0, 64)}` : '';
        if (reqKey && room.processedPurchaseRequestIds.has(reqKey)) {
          this.callbacks.emitToastToUser(worldId, userId, 'Dieser Kauf wurde bereits verarbeitet.', 'info');
          return;
        }
        const chosenColor = isValidPaintHex(catalogItem.id, String(action.color ?? ''))
          ? String(action.color)
          : catalogItem.defaultColor;

        const price = catalogItem.price; // Always authoritative server-side price!
        const totalFunds = gs.bank + gs.cash;
        if (totalFunds < price) {
          this.callbacks.emitToastToUser(
            worldId,
            userId,
            `Nicht genug Geld ($${price.toLocaleString('de-DE')} benötigt).`,
            'warn'
          );
          return;
        }

        let nextBank = gs.bank;
        let nextCash = gs.cash;
        let rem = price;
        if (nextBank >= rem) nextBank -= rem;
        else {
          rem -= nextBank;
          nextBank = 0;
          nextCash = Math.max(0, nextCash - rem);
        }

        if (reqKey) {
          room.processedPurchaseRequestIds.add(reqKey);
          if (room.processedPurchaseRequestIds.size > 500) {
            const first = room.processedPurchaseRequestIds.values().next().value;
            if (first) room.processedPurchaseRequestIds.delete(first);
          }
        }

        const vehId = `veh_${crypto.randomUUID()}`;
        const pad = findAvailableSpawnPad(room.shared.vehicles);
        const plate = formatLicensePlate(vehId);
        const keyCode = generateKeyCode(vehId);

        createOwnedVehicle(worldId, {
          id: vehId,
          catalogId: catalogItem.id,
          name: catalogItem.name,
          model: catalogItem.model,
          ownerUserId: userId,
          ownerName: player.displayName,
          color: chosenColor,
          condition: 100,
          plate,
          keyCode,
          isSpawned: true,
          posX: pad.x,
          posZ: pad.z,
          yaw: pad.yaw,
          purchasedAt: Date.now(),
        });

        gs = awardXp({ ...gs, bank: nextBank, cash: nextCash }, 60).next;
        this.refreshRoomVehicles(room);
        this.syncPlayerOwnedVehicles(room, userId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `${catalogItem.name} gekauft! Kennzeichen ${plate} · Schlüssel ${keyCode} erhalten.`,
          'success'
        );
        this.callbacks.emitToastToRoom(
          worldId,
          `${player.displayName} hat im Apex Autohaus einen „${catalogItem.name}“ erworben!`,
          'info'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'spawn_vehicle': {
        const dbVeh = getOwnedVehicleById(worldId, String(action.vehicleId ?? ''));
        if (!dbVeh || dbVeh.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
          return;
        }
        const pad = findAvailableSpawnPad(room.shared.vehicles.filter((v) => v.id !== dbVeh.id));
        const spawnX =
          typeof action.x === 'number' && Number.isFinite(action.x)
            ? Math.max(-(WORLD_HALF_SIZE - 8), Math.min(WORLD_HALF_SIZE - 8, action.x))
            : pad.x;
        const spawnZ =
          typeof action.z === 'number' && Number.isFinite(action.z)
            ? Math.max(-(WORLD_HALF_SIZE - 8), Math.min(WORLD_HALF_SIZE - 8, action.z))
            : pad.z;
        const spawnYaw =
          typeof action.yaw === 'number' && Number.isFinite(action.yaw) ? action.yaw : pad.yaw;

        updateOwnedVehicle(worldId, dbVeh.id, {
          isSpawned: true,
          posX: spawnX,
          posZ: spawnZ,
          yaw: spawnYaw,
        });
        this.refreshRoomVehicles(room);
        const live = room.shared.vehicles.find((v) => v.id === dbVeh.id);
        if (live) {
          live.x = spawnX;
          live.z = spawnZ;
          live.yaw = spawnYaw;
        }
        this.syncPlayerOwnedVehicles(room, userId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `${dbVeh.name} (${dbVeh.plate}) wurde ausgeliefert und bereitgestellt!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'store_vehicle': {
        const dbVeh = getOwnedVehicleById(worldId, String(action.vehicleId ?? ''));
        if (!dbVeh || dbVeh.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
          return;
        }
        const live = room.shared.vehicles.find((v) => v.id === dbVeh.id);
        if (live?.driverUserId) {
          this.exitVehicle(worldId, live.driverUserId);
        }
        updateOwnedVehicle(worldId, dbVeh.id, { isSpawned: false });
        room.shared.vehicles = room.shared.vehicles.filter((v) => v.id !== dbVeh.id);
        this.syncPlayerOwnedVehicles(room, userId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `${dbVeh.name} wurde sicher in deiner Garage eingelagert.`,
          'info'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'paint_vehicle': {
        const dbVeh = getOwnedVehicleById(worldId, String(action.vehicleId ?? ''));
        if (!dbVeh || dbVeh.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
          return;
        }
        if (!isValidPaintHex(dbVeh.catalogId, String(action.color ?? ''))) {
          this.callbacks.emitToastToUser(worldId, userId, 'Diese Lackierung ist für dieses Modell nicht verfügbar.', 'warn');
          return;
        }
        const newColor = String(action.color);
        updateOwnedVehicle(worldId, dbVeh.id, { color: newColor });
        const live = room.shared.vehicles.find((v) => v.id === dbVeh.id);
        if (live) live.color = newColor;
        this.syncPlayerOwnedVehicles(room, userId);
        this.callbacks.emitToastToUser(worldId, userId, `Lackierung von ${dbVeh.name} geändert!`, 'success');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'sell_vehicle': {
        const dbVeh = getOwnedVehicleById(worldId, String(action.vehicleId ?? ''));
        if (!dbVeh || dbVeh.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
          return;
        }
        const live = room.shared.vehicles.find((v) => v.id === dbVeh.id);
        if (live?.driverUserId) {
          const prevDriver = live.driverUserId;
          this.exitVehicle(worldId, prevDriver);
          if (prevDriver !== userId) {
            this.callbacks.emitToastToUser(worldId, prevDriver, 'Dieses Fahrzeug wurde vom Besitzer verkauft.', 'warn');
          }
        }
        const payout = calculateResalePrice(dbVeh.catalogId, dbVeh.condition);
        deleteOwnedVehicle(worldId, dbVeh.id);
        room.shared.vehicles = room.shared.vehicles.filter((v) => v.id !== dbVeh.id);
        gs = { ...gs, bank: gs.bank + payout };
        this.syncPlayerOwnedVehicles(room, userId);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `${dbVeh.name} verkauft (+$${payout.toLocaleString('de-DE')} auf dein Konto).`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'grant_vehicle_key': {
        const dbVeh = getOwnedVehicleById(worldId, String(action.vehicleId ?? ''));
        if (!dbVeh || dbVeh.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
          return;
        }
        const granteeId = String(action.granteeUserId ?? '');
        if (!granteeId || granteeId === userId) {
          this.callbacks.emitToastToUser(worldId, userId, 'Bitte einen anderen Spieler auswählen.', 'warn');
          return;
        }
        const targetUser = getUserById(granteeId);
        if (!targetUser) {
          this.callbacks.emitToastToUser(worldId, userId, 'Spieler nicht gefunden.', 'warn');
          return;
        }
        const durationMs =
          action.durationMs === null
            ? null
            : Math.max(60_000, Math.min(30 * 24 * 60 * 60 * 1000, Number(action.durationMs)));
        grantVehiclePermission(worldId, dbVeh.id, userId, granteeId, durationMs);
        this.refreshRoomVehicles(room);
        this.syncPlayerOwnedVehicles(room, userId);
        const durLabel =
          durationMs === null
            ? 'dauerhaft'
            : durationMs >= 86_400_000
              ? `${Math.round(durationMs / 86_400_000)} Tag(e)`
              : durationMs >= 3_600_000
                ? `${Math.round(durationMs / 3_600_000)} Std.`
                : `${Math.round(durationMs / 60_000)} Min.`;
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          `Fahrberechtigung für ${dbVeh.name} an ${targetUser.displayName} (${durLabel}) vergeben.`,
          'success'
        );
        this.callbacks.emitToastToUser(
          worldId,
          granteeId,
          `${player.displayName} hat dir einen Schlüssel für „${dbVeh.name}“ (${durLabel}) gegeben!`,
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'revoke_vehicle_key': {
        const dbVeh = getOwnedVehicleById(worldId, String(action.vehicleId ?? ''));
        if (!dbVeh || dbVeh.ownerUserId !== userId) {
          this.callbacks.emitToastToUser(worldId, userId, LOCKED_VEHICLE_MESSAGE, 'warn');
          return;
        }
        const granteeId = String(action.granteeUserId ?? '');
        revokeVehiclePermission(worldId, dbVeh.id, granteeId);
        const live = room.shared.vehicles.find((v) => v.id === dbVeh.id);
        if (live?.driverUserId === granteeId) {
          this.exitVehicle(worldId, granteeId);
          this.callbacks.emitToastToUser(
            worldId,
            granteeId,
            `Deine Fahrberechtigung für „${dbVeh.name}“ wurde widerrufen.`,
            'warn'
          );
        }
        this.refreshRoomVehicles(room);
        this.syncPlayerOwnedVehicles(room, userId);
        this.callbacks.emitToastToUser(worldId, userId, 'Fahrberechtigung erfolgreich widerrufen.', 'info');
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'manual_save': {
        this.persistRoom(room);
        this.callbacks.emitToastToUser(
          worldId,
          userId,
          'Welt- und Spielerfortschritt dauerhaft auf dem Server gespeichert!',
          'success'
        );
        sharedDirty = true;
        playerDirty = true;
        break;
      }

      case 'cheat_command': {
        if (!room.cheatsEnabled) {
          this.callbacks.emitToastToUser(worldId, userId, 'Cheats sind in dieser Welt deaktiviert.', 'warn');
          return;
        }
        if (player.role !== 'besitzer' && player.role !== 'administrator') {
          this.callbacks.emitToastToUser(worldId, userId, 'Nur Besitzer und Administratoren dürfen Cheats nutzen.', 'warn');
          return;
        }
        if (action.command === 'give_cash') {
          const amt = Math.min(50000, Math.max(100, Math.floor(action.amount ?? 2500)));
          gs = { ...gs, cash: gs.cash + amt };
          this.callbacks.emitToastToRoom(worldId, `[Admin-Cheat] ${player.displayName}: +$${amt}`, 'info');
        } else if (action.command === 'unlock_all') {
          const nextTc = { ...gs.territoryControl };
          const nextDq = { ...gs.districtQuests };
          for (const k of DISTRICT_ORDER) {
            nextTc[k] = { ...nextTc[k], unlocked: true };
            nextDq[k] = {
              status: 'unlocked',
              visited: true,
              questStarted: true,
              benzieDefeated: true,
              unlocked: true,
              completedAt: Date.now(),
            };
          }
          gs = { ...gs, territoryControl: nextTc, districtQuests: nextDq };
          this.callbacks.emitToastToUser(worldId, userId, `[Admin-Cheat] Alle 8 Stadtgebiete für dich freigeschaltet!`, 'success');
        } else if (action.command === 'clear_heat') {
          gs = { ...gs, heat: 0, wantedStars: 0 };
          this.callbacks.emitToastToUser(worldId, userId, '[Cheat] Fahndung gelöscht.', 'info');
        } else if (action.command === 'add_xp') {
          gs = awardXp(gs, 300).next;
          this.callbacks.emitToastToUser(worldId, userId, '[Cheat] +300 XP vergeben.', 'info');
        }
        sharedDirty = true;
        playerDirty = true;
        break;
      }
    }

    gs = applyEvaluations(room, player, gs, this.callbacks);
    writeBackGameState(room, player, gs);

    if (playerDirty) {
      savePlayerWorldState(worldId, player);
      this.callbacks.emitPlayerSync(worldId, userId, player);
    }
    if (sharedDirty) {
      saveSharedWorldState(worldId, room.shared);
      this.callbacks.emitWorldSnapshot(worldId, room.shared, room.players);
    }
  }

  postSystemChat(worldId: string, text: string): void {
    const entry: ChatMessageEntry = {
      id: `msg_${crypto.randomUUID()}`,
      worldId,
      userId: 'system',
      username: 'System',
      role: 'system',
      message: text,
      createdAt: Date.now(),
    };
    insertWorldChat(entry);
    this.callbacks.emitChatMessage(worldId, entry);
  }

  private tickAllRooms(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.players.size === 0) continue;
      room.tickCounter += 1;

      const diffSpeed =
        room.difficulty === 'kartell'
          ? 1 / 16
          : room.difficulty === 'schwer'
            ? 1 / 18
            : room.difficulty === 'leicht'
              ? 1 / 25
              : 1 / 22;

      let sharedChanged = false;

      // 1. Advance shared day-night cycle
      let newHour = room.shared.timeOfDay + diffSpeed;
      if (newHour >= 24) {
        newHour -= 24;
        room.shared.day += 1;

        for (const key of Object.keys(room.shared.properties)) {
          room.shared.properties[key] = { ...room.shared.properties[key], launderedToday: 0 };
        }
        const activeMembers = Array.from(room.players.values()).filter((p) => p.role !== 'besucher');
        const divisor = Math.max(1, activeMembers.length);
        let sharedDailyTotal = 0;

        for (const p of activeMembers) {
          const pGs = composeGameState(room.shared, p);
          const { passiveIncome, dealerIncome, territoryTribute } = getOwnedPropertyTotalIncome(pGs);
          const myBank = Math.round(passiveIncome / divisor);
          const myCash = Math.round(dealerIncome / divisor) + territoryTribute;
          if (myBank + myCash > 0) {
            p.bank += myBank;
            p.cash += myCash;
            sharedDailyTotal += myBank + myCash;
            this.callbacks.emitPlayerSync(room.worldId, p.userId, p);
          }
        }
        if (sharedDailyTotal > 0) {
          room.shared.stats = {
            ...room.shared.stats,
            totalCashEarned: room.shared.stats.totalCashEarned + sharedDailyTotal,
          };
          this.callbacks.emitToastToRoom(
            room.worldId,
            `Tag ${room.shared.day}: Tageseinnahmen & individueller Gebiets-Tribut gutgeschrieben!`,
            'success'
          );
        }
        sharedChanged = true;
      }
      room.shared.timeOfDay = newHour;

      // 2. Complete finished production batches
      if (room.shared.activeBatches.length > 0) {
        const remaining = [];
        for (const batch of room.shared.activeBatches) {
          if ((now - batch.startedAt) / 1000 >= batch.durationSec) {
            sharedChanged = true;
            const propState = room.shared.properties[batch.propertyId];
            if (propState) {
              room.shared.properties[batch.propertyId] = {
                ...propState,
                storedItems: {
                  ...propState.storedItems,
                  [batch.outputItemId]: (propState.storedItems[batch.outputItemId] ?? 0) + batch.outputQty,
                },
              };
            }
            room.shared.stats = {
              ...room.shared.stats,
              batchesCrafted: room.shared.stats.batchesCrafted + 1,
            };
            // Award XP to online non-visitor players
            for (const p of room.players.values()) {
              if (p.role === 'besucher') continue;
              let gs = composeGameState(room.shared, p);
              gs = awardXp(gs, batch.xpReward).next;
              gs = applyEvaluations(room, p, gs, this.callbacks);
              writeBackGameState(room, p, gs);
              this.callbacks.emitPlayerSync(room.worldId, p.userId, p);
            }
            this.callbacks.emitToastToRoom(
              room.worldId,
              `Produktion fertig (im Lager): +${batch.outputQty}x ${ITEMS[batch.outputItemId]?.name}`,
              'success'
            );
          } else {
            remaining.push(batch);
          }
        }
        room.shared.activeBatches = remaining;
      }

      // 3. Chemists passively deliver units into property storage every 35s
      if (room.tickCounter % 35 === 0) {
        let produced = 0;
        for (const prop of PROPERTIES) {
          const ps = room.shared.properties[prop.id];
          if (!ps?.owned || ps.staffChemists <= 0) continue;
          const prodId = 'gruenes_kraut';
          room.shared.properties[prop.id] = {
            ...ps,
            storedItems: {
              ...ps.storedItems,
              [prodId]: (ps.storedItems[prodId] ?? 0) + ps.staffChemists,
            },
          };
          produced += ps.staffChemists;
          sharedChanged = true;
        }
        if (produced > 0) {
          this.callbacks.emitToastToRoom(
            room.worldId,
            `Eure Chemiker haben +${produced}x Downtown-Grün ins Lager geliefert.`,
            'info'
          );
        }
      }

      // 4. Spawn co-op orders up to 3 active
      if (room.shared.orders.length < 3 && Math.random() < 0.14) {
        const firstPlayer = room.players.values().next().value;
        if (firstPlayer) {
          const ord = generateDynamicOrder(composeGameState(room.shared, firstPlayer));
          if (ord) {
            room.shared.orders = [...room.shared.orders, ord];
            sharedChanged = true;
            this.callbacks.emitToastToRoom(
              room.worldId,
              `Neue Co-op Bestellung von ${ord.npcName} ($${ord.offerTotal})`,
              'info'
            );
          }
        }
      }

      // 5. Prune expired vehicle key permissions and auto-eject unauthorized drivers
      const expiredKeys = pruneExpiredVehiclePermissions(room.worldId, now);
      if (expiredKeys.length > 0) {
        for (const exp of expiredKeys) {
          const liveVeh = room.shared.vehicles.find((v) => v.id === exp.vehicleId);
          if (liveVeh?.driverUserId === exp.granteeUserId) {
            this.exitVehicle(room.worldId, exp.granteeUserId);
            this.callbacks.emitToastToUser(
              room.worldId,
              exp.granteeUserId,
              `Deine zeitlich begrenzte Fahrberechtigung für „${liveVeh.name}“ ist abgelaufen.`,
              'warn'
            );
          }
        }
        this.refreshRoomVehicles(room);
        for (const p of room.players.values()) {
          this.syncPlayerOwnedVehicles(room, p.userId);
          this.callbacks.emitPlayerSync(room.worldId, p.userId, p);
        }
        sharedChanged = true;
      }

      if (sharedChanged) {
        this.callbacks.emitWorldSnapshot(room.worldId, room.shared, room.players);
      }

      if (room.tickCounter % 10 === 0) {
        this.persistRoom(room);
      }
    }
  }

  persistRoom(room: ActiveWorldRoom): void {
    // Persist live vehicle coordinates to authoritative table
    for (const v of room.shared.vehicles) {
      updateOwnedVehicle(room.worldId, v.id, { posX: v.x, posZ: v.z, yaw: v.yaw, condition: v.condition });
    }
    saveSharedWorldState(room.worldId, room.shared);
    for (const p of room.players.values()) {
      savePlayerWorldState(room.worldId, p);
    }
  }
}

export { createInitialGameState };
