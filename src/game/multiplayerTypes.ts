import type {
  ActiveBatch,
  CustomerOrderThread,
  DistrictId,
  DistrictQuestProgress,
  DynamicOrder,
  FactionId,
  GameStats,
  MarketListing,
  MarketSaleRecord,
  OwnedPropertyState,
  PlacedFurnitureItem,
  PlayerHouseState,
  TerritoryControlState,
} from './types.ts';
import type {
  LegacyVehicleModelType,
  OwnedVehicleRecord,
  VehicleKeyPermission,
  VehicleModelType,
} from './vehiclesData.ts';

export type WorldRole = 'besitzer' | 'administrator' | 'moderator' | 'mitglied' | 'besucher';

export type WorldDifficulty = 'leicht' | 'normal' | 'schwer' | 'kartell';

export type CityProgressPreset = 'neu' | 'erweitert' | 'voll';

export type WorldPreviewTheme =
  | 'downtown_sunset'
  | 'harbor_dusk'
  | 'benzie_crimson'
  | 'luxury_night';

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  bio: string;
  createdAt: number;
  lastSeenAt: number;
  online?: boolean;
}

export interface FriendEntry {
  user: UserAccount;
  online: boolean;
  currentWorldId: string | null;
  currentWorldName: string | null;
}

export interface FriendRequestEntry {
  id: string;
  fromUser: UserAccount;
  toUser: UserAccount;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
}

export interface WorldInviteEntry {
  id: string;
  worldId: string;
  worldName: string;
  previewTheme: WorldPreviewTheme;
  fromUser: UserAccount;
  toUserId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
}

export interface WorldMemberSummary {
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  role: WorldRole;
  online: boolean;
  joinedAt: number;
  lastPos?: { x: number; z: number };
  level?: number;
}

export interface WorldSummary {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerName: string;
  visibility: 'public' | 'private';
  maxPlayers: number;
  onlineCount: number;
  memberCount: number;
  difficulty: WorldDifficulty;
  startingCash: number;
  cityProgress: CityProgressPreset;
  cheatsEnabled: boolean;
  previewTheme: WorldPreviewTheme;
  inviteCode: string;
  createdAt: number;
  lastPlayedAt: number;
  myRole: WorldRole | null;
  isOnline: boolean;
}

export interface WorldVehicleState {
  id: string;
  catalogId?: string;
  name: string;
  model: VehicleModelType | LegacyVehicleModelType;
  color: string;
  x: number;
  z: number;
  yaw: number;
  driverUserId: string | null;
  driverName: string | null;
  ownerUserId: string;
  ownerName: string;
  condition: number;
  plate: string;
  keyCode: string;
  isSpawned: boolean;
  topSpeed: number;
  acceleration: number;
  handling: number;
  permissions: VehicleKeyPermission[];
  purchasedAt: number;
}

export interface WorldHouseInstance {
  houseId: string;
  ownerUserId: string;
  ownerName: string;
  furniture: PlacedFurnitureItem[];
  allowedVisitors: string[];
  isPublicToWorld: boolean;
}

export interface SharedWorldState {
  day: number;
  timeOfDay: number;
  properties: Record<string, OwnedPropertyState>;
  worldHouses: WorldHouseInstance[];
  activeBatches: ActiveBatch[];
  orders: DynamicOrder[];
  completedMissionIds: string[];
  activeMissionIndex: number;
  benzieRep: number;
  benzieStoryChapter: number;
  completedStoryChapters: number[];
  factionRelations: Record<FactionId, number>;
  territoryControl: Record<DistrictId, TerritoryControlState>;
  marketMultiplier: Record<string, number>;
  marketDemand?: Record<string, number>;
  npcLoyalty: Record<string, number>;
  npcLastDealTime: Record<string, number>;
  stats: GameStats;
  vehicles: WorldVehicleState[];
}

export interface PlayerWorldState {
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  role: WorldRole;
  x: number;
  y: number;
  z: number;
  yaw: number;
  cash: number;
  bank: number;
  xp: number;
  level: number;
  heat: number;
  wantedStars: number;
  stamina: number;
  backpack: Record<string, number>;
  upgrades: Record<string, number>;
  districtQuests: Record<DistrictId, DistrictQuestProgress>;
  houses: Record<string, PlayerHouseState>;
  houseSession: { houseId: string; ownerUserId: string } | null;
  vehicleId: string | null;
  ownedVehicles?: OwnedVehicleRecord[];
  customerChats?: CustomerOrderThread[];
  marketListings?: MarketListing[];
  marketSales?: MarketSaleRecord[];
}

export interface RemotePlayerPresence {
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  role: WorldRole;
  x: number;
  y: number;
  z: number;
  yaw: number;
  level: number;
  wantedStars: number;
  vehicleId: string | null;
  houseSession: { houseId: string; ownerUserId: string } | null;
  moving: boolean;
}

export interface ChatMessageEntry {
  id: string;
  worldId: string;
  userId: string;
  username: string;
  role: WorldRole | 'system';
  message: string;
  createdAt: number;
}

export interface TradeOfferPayload {
  id: string;
  worldId: string;
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  offerItemId: string | null;
  offerQty: number;
  offerCash: number;
  requestItemId: string | null;
  requestQty: number;
  requestCash: number;
  createdAt: number;
}

export interface WorldLobbySnapshot {
  world: WorldSummary;
  members: WorldMemberSummary[];
  pendingInvites: { id: string; toUser: UserAccount; createdAt: number }[];
  sharedState: SharedWorldState;
  myPlayerState: PlayerWorldState;
}

export type WorldActionPayload =
  | { type: 'execute_deal'; npcId: string; itemId: string; qty: number; totalOffer: number }
  | { type: 'buy_wholesale'; itemId: string; qty: number; surcharge: number; supplierId?: string }
  | { type: 'buy_property'; propertyId: string }
  | { type: 'start_craft'; propertyId: string; recipeId: string }
  | { type: 'transfer_item'; propertyId: string; itemId: string; qty: number; toStorage: boolean }
  | { type: 'hire_staff'; propertyId: string; role: 'dealer' | 'chemist' }
  | { type: 'launder_cash'; propertyId: string; amount: number }
  | { type: 'atm_transfer'; amount: number; toBank: boolean }
  | { type: 'deliver_order'; orderId: string }
  | { type: 'buy_upgrade'; upgradeId: string }
  | { type: 'cartel_action'; npcId: string; action: 'talk' | 'tribute' | 'deliver_pack' }
  | { type: 'territory_campaign'; districtId: DistrictId; mode: 'player' | 'benzie' }
  | { type: 'start_district_quest'; districtId: DistrictId }
  | { type: 'defeat_district_benzie'; districtId: DistrictId }
  | { type: 'visit_district'; districtId: DistrictId }
  | { type: 'arrest' }
  | { type: 'police_spotted'; heatGain: number; reason: string }
  | { type: 'pursuit_escaped' }
  | { type: 'heat_decay'; newHeat: number }
  | { type: 'execute_mix'; ingredientIds: string[] }
  | { type: 'buy_house'; houseId: string }
  | { type: 'place_furniture'; houseId: string; itemId: string; x: number; y: number; z: number; rotY: number; floor: number; fromInventory?: boolean }
  | { type: 'move_furniture'; houseId: string; instanceId: string; x: number; y: number; z: number; rotY: number; floor: number }
  | { type: 'remove_furniture'; houseId: string; instanceId: string; pickupToInventory?: boolean }
  | { type: 'fill_pot_soil'; houseId: string; ownerUserId: string; instanceId: string; soilItemId: string }
  | { type: 'plant_house_pot'; houseId: string; ownerUserId: string; instanceId: string; seedId: string }
  | { type: 'harvest_house_pot'; houseId: string; ownerUserId: string; instanceId: string }
  | { type: 'set_house_visit_permission'; houseId: string; targetUserId?: string; allowed?: boolean; isPublicToWorld?: boolean }
  | { type: 'enter_house'; houseId: string; ownerUserId: string }
  | { type: 'leave_house' }
  | { type: 'buy_shop_item'; shopId: string; itemId: string; quantity: number }
  | { type: 'buy_vehicle'; catalogId: string; color: string; requestId?: string }
  | { type: 'spawn_vehicle'; vehicleId: string; x?: number; z?: number; yaw?: number }
  | { type: 'store_vehicle'; vehicleId: string }
  | { type: 'paint_vehicle'; vehicleId: string; color: string }
  | { type: 'sell_vehicle'; vehicleId: string }
  | { type: 'grant_vehicle_key'; vehicleId: string; granteeUserId: string; durationMs: number | null }
  | { type: 'revoke_vehicle_key'; vehicleId: string; granteeUserId: string }
  | {
      type: 'respond_customer_chat';
      threadId: string;
      action: 'accept' | 'counter' | 'decline';
      proposedTotal?: number;
      proposedHour?: number;
    }
  | { type: 'mark_customer_chats_read'; threadId?: string }
  | { type: 'create_market_listing'; itemId: string; quantity: number; unitPrice: number }
  | { type: 'update_market_listing'; listingId: string; remainingQuantity: number; unitPrice: number }
  | { type: 'cancel_market_listing'; listingId: string }
  | { type: 'manual_save' }
  | { type: 'cheat_command'; command: 'give_cash' | 'unlock_all' | 'clear_heat' | 'add_xp'; amount?: number };

