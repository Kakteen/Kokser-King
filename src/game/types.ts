export type DistrictId =
  | 'downtown'
  | 'vorstadt'
  | 'westside'
  | 'hafen'
  | 'industrie'
  | 'geschaeftsviertel'
  | 'luxusviertel'
  | 'benzie_viertel';

export type FactionId = 'player' | 'benzie' | 'westside_crew' | 'dock_syndicate' | 'neutral';

export interface FactionInfo {
  id: FactionId;
  name: string;
  shortName: string;
  color: string;
  leader: string;
  description: string;
  specialty: string;
}

export interface DistrictUnlockRequirement {
  type: 'starter' | 'level' | 'mission' | 'cash_earned' | 'story_and_rep' | 'story_and_level';
  minLevel?: number;
  requiredMissionId?: string;
  requiredCashEarned?: number;
  requiredBenzieRep?: number;
  requiredStoryChapter?: number;
  summaryText: string;
}

export interface DistrictInfo {
  id: DistrictId;
  name: string;
  subtitle: string;
  color: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawnPos: { x: number; z: number };
  priceMultiplier: number;
  policeDensity: number;
  initialOwner: FactionId;
  rewardText: string;
  unlockRequirement: DistrictUnlockRequirement;
}

export interface TerritoryControlState {
  unlocked: boolean;
  influences: Record<'player' | 'benzie' | 'westside_crew' | 'dock_syndicate', number>;
  dominantFaction: FactionId;
  activeEvent: string;
}

export type DistrictQuestStatus = 'explorable' | 'quest_active' | 'boss_ready' | 'unlocked';

export type DistrictQuestTaskType =
  | 'deals_count'
  | 'earn_cash'
  | 'craft_batch'
  | 'reach_level'
  | 'launder_cash'
  | 'benzie_rep'
  | 'control_districts';

export interface DistrictQuestDef {
  districtId: DistrictId;
  benzieFactionName: string;
  bossNpcId: string;
  bossName: string;
  questTitle: string;
  questDescription: string;
  taskLabel: string;
  taskType: DistrictQuestTaskType;
  taskTarget: number;
  bossCombatCost: number;
  bossMinLevel: number;
  unlockedFeatures: string[];
  rewardCash: number;
  rewardXp: number;
}

export interface DistrictQuestProgress {
  status: DistrictQuestStatus;
  visited: boolean;
  questStarted: boolean;
  benzieDefeated: boolean;
  unlocked: boolean;
  startedAt?: number;
  completedAt?: number;
}

export type ItemCategory = 'raw' | 'product' | 'supply';

export interface GameItem {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  buyPrice: number;
  baseStreetPrice: number;
  minLevel: number;
  heatImpact: number;
  color: string;
}

export interface ProductionRecipe {
  id: string;
  name: string;
  inputItemId: string;
  inputQty: number;
  secondaryItemId?: string;
  secondaryQty?: number;
  outputItemId: string;
  outputQty: number;
  durationSec: number;
  xpReward: number;
  minLevel: number;
}

export interface ActiveBatch {
  id: string;
  recipeId: string;
  propertyId: string;
  startedAt: number;
  durationSec: number;
  outputItemId: string;
  outputQty: number;
  xpReward: number;
}

export interface PropertyDef {
  id: string;
  name: string;
  district: DistrictId;
  type: 'hideout' | 'shop' | 'laundry' | 'warehouse' | 'club' | 'factory';
  price: number;
  minLevel: number;
  description: string;
  storageCapacity: number;
  workbenches: number;
  dailyIncome: number;
  dailyLaunderCap: number;
  maxStaff: number;
  doorPos: { x: number; z: number };
  buildingSize: { w: number; d: number; h: number };
  buildingCenter: { x: number; z: number };
  accentColor: string;
}

export interface OwnedPropertyState {
  id: string;
  owned: boolean;
  staffDealers: number;
  staffChemists: number;
  launderedToday: number;
  storedItems: Record<string, number>;
}

export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  price: number;
  maxRank: number;
  minLevel: number;
  effectLabel: string;
}

export interface ScheduleSlot {
  startHour: number;
  endHour: number;
  x: number;
  z: number;
  activity: string;
}

export interface NpcCustomerDef {
  id: string;
  name: string;
  role: string;
  district: DistrictId;
  preferredItemId: string;
  secondaryItemId: string;
  budgetMultiplier: number;
  loyalty: number;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  schedule: ScheduleSlot[];
}

export interface CartelNpcDef {
  id: string;
  name: string;
  role: string;
  faction: FactionId;
  district: DistrictId;
  pos: { x: number; z: number };
  dialogIntro: string;
  isBoss?: boolean;
  coatColor: string;
  tieColor: string;
}

export interface SupplierDef {
  id: string;
  name: string;
  alias: string;
  district: DistrictId;
  pos: { x: number; z: number };
  itemIds: string[];
  shirtColor: string;
  hatColor: string;
}

export interface DynamicOrder {
  id: string;
  npcId: string;
  npcName: string;
  district: DistrictId;
  itemId: string;
  quantity: number;
  offerTotal: number;
  expiresAtDayTime: number;
  pickupX: number;
  pickupZ: number;
  desiredHour?: number;
  agreedHour?: number;
  fromChatId?: string;
  ownerUserId?: string;
}

export type CustomerPersonality = 'spender' | 'bargain_hunter' | 'impatient' | 'loyal' | 'vip';

export type CustomerOrderThreadStatus =
  | 'pending'
  | 'negotiating'
  | 'accepted'
  | 'rejected'
  | 'failed'
  | 'completed'
  | 'expired';

export interface CustomerChatMessage {
  id: string;
  sender: 'customer' | 'player' | 'system';
  text: string;
  createdAt: number;
  proposedTotal?: number;
  proposedHour?: number;
}

export interface CustomerOrderThread {
  id: string;
  npcId: string;
  npcName: string;
  npcRole: string;
  district: DistrictId;
  shirtColor: string;
  hairColor: string;
  personality: CustomerPersonality;
  itemId: string;
  quantity: number;
  initialOfferTotal: number;
  currentOfferTotal: number;
  maxBudgetTotal: number;
  desiredHour: number;
  currentHour: number;
  status: CustomerOrderThreadStatus;
  negotiationHint: string;
  patienceLeft: number;
  maxPatience: number;
  unread: boolean;
  createdAt: number;
  updatedAt: number;
  orderId?: string;
  messages: CustomerChatMessage[];
}

export type MarketListingStatus = 'active' | 'sold_out' | 'cancelled';

export interface MarketListing {
  id: string;
  itemId: string;
  initialQuantity: number;
  remainingQuantity: number;
  unitPrice: number;
  status: MarketListingStatus;
  interestLevel: 'hoch' | 'normal' | 'niedrig' | 'zu_teuer';
  interestLabel: string;
  viewsCount: number;
  rejectionsCount: number;
  lastInterestAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface MarketSaleRecord {
  id: string;
  listingId: string;
  itemId: string;
  quantitySold: number;
  unitPrice: number;
  totalEarned: number;
  buyerNpcId: string;
  buyerName: string;
  soldAt: number;
}

export interface MissionDef {
  id: string;
  title: string;
  description: string;
  district?: DistrictId;
  targetType:
    | 'buy_raw'
    | 'craft_batch'
    | 'sell_deals'
    | 'earn_cash'
    | 'buy_property'
    | 'launder_cash'
    | 'reach_level'
    | 'hire_staff'
    | 'benzie_rep'
    | 'unlock_districts'
    | 'control_districts';
  targetValue: number;
  rewardCash: number;
  rewardXp: number;
}

export interface BenzieStoryChapter {
  chapter: number;
  title: string;
  description: string;
  objectiveLabel: string;
  checkType: 'talk_rico' | 'deals_count' | 'earn_cash' | 'benzie_rep' | 'unlock_benzie' | 'control_3';
  targetValue: number;
  rewardCash: number;
  rewardRep: number;
  rewardXp: number;
}

export interface PlacedFurniturePlant {
  seedId: string;
  plantedAt: number;
  growDurationSec: number; // Immer exakt 600s (normal) oder 900s (wertvoll/selten)
  yieldItemId: string;
  yieldQty: number;
  harvestedAt?: number;
}

export interface PlacedFurnitureLastHarvest {
  seedId: string;
  fruitItemId: string;
  qty: number;
  harvestedAt: number;
}

export interface PlacedFurnitureItem {
  instanceId: string;
  itemId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  floor: number;
  soilItemId?: string;
  soilFilledAt?: number;
  plant?: PlacedFurniturePlant;
  lastHarvest?: PlacedFurnitureLastHarvest;
}

export interface PlayerHouseState {
  houseId: string;
  owned: boolean;
  purchasedAt?: number;
  furniture: PlacedFurnitureItem[];
  allowedVisitors: string[];
  isPublicToWorld?: boolean;
}

export interface HouseSessionState {
  houseId: string;
  ownerUserId: string;
  ownerName: string;
  isPreviewOnly?: boolean;
}

export interface InteractionTarget {
  kind:
    | 'npc'
    | 'supplier'
    | 'property'
    | 'atm'
    | 'order_drop'
    | 'cartel_npc'
    | 'house'
    | 'shop'
    | 'dealership'
    | 'house_exit'
    | 'house_pot'
    | 'house_mixer';
  id: string;
  label: string;
  sublabel: string;
  x: number;
  z: number;
  distance: number;
}

export interface GameStats {
  rawBought: number;
  batchesCrafted: number;
  dealsCompleted: number;
  totalCashEarned: number;
  totalLaundered: number;
  timesArrested: number;
  cartelTasksCompleted: number;
  talkedToBenzie: boolean;
}

export interface GameState {
  cash: number;
  bank: number;
  xp: number;
  level: number;
  day: number;
  timeOfDay: number;
  heat: number;
  wantedStars: number;
  stamina: number;
  backpack: Record<string, number>;
  upgrades: Record<string, number>;
  properties: Record<string, OwnedPropertyState>;
  houses: Record<string, PlayerHouseState>;
  ownedVehicles?: import('./vehiclesData').OwnedVehicleRecord[];
  activeBatches: ActiveBatch[];
  orders: DynamicOrder[];
  completedMissionIds: string[];
  activeMissionIndex: number;
  // Benzie Cartel & Territory System
  benzieRep: number; // -100 .. 100
  benzieStoryChapter: number; // 1 .. 6+
  completedStoryChapters: number[];
  factionRelations: Record<FactionId, number>;
  territoryControl: Record<DistrictId, TerritoryControlState>;
  districtQuests: Record<DistrictId, DistrictQuestProgress>;
  stats: GameStats;
  marketMultiplier: Record<string, number>;
  marketDemand?: Record<string, number>;
  customerChats?: CustomerOrderThread[];
  marketListings?: MarketListing[];
  marketSales?: MarketSaleRecord[];
  npcLoyalty: Record<string, number>;
  npcLastDealTime: Record<string, number>;
  soundEnabled: boolean;
  lastSavedAt: number;
  playerName?: string;
  playerPosition?: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    district: DistrictId;
  };
  playTimeSec?: number;
  activeSlotIndex?: number;
  slotName?: string;
}

export interface SaveSlotMeta {
  slotIndex: number;
  name: string;
  updatedAt: number;
  playTimeSec: number;
  level: number;
  cash: number;
  bank: number;
  district: DistrictId;
  unlockedDistrictsCount: number;
  ownedHousesCount: number;
  hasData: boolean;
}

export interface MinimapEntity {
  x: number;
  z: number;
  type:
    | 'npc'
    | 'police'
    | 'supplier'
    | 'property'
    | 'house'
    | 'order'
    | 'atm'
    | 'cartel'
    | 'player_other'
    | 'vehicle'
    | 'dealership';
  label?: string;
  owned?: boolean;
  houseUnlocked?: boolean;
  chasing?: boolean;
  investigating?: boolean;
  yaw?: number;
}

export interface NearbyPotOverlay {
  instanceId: string;
  potName: string;
  screenX: number;
  screenY: number;
  hasSoil: boolean;
  soilName?: string;
  hasPlant: boolean;
  plantName?: string;
  fruitName?: string;
  yieldQty?: number;
  pct: number;
  stageLabel: string;
  remainingSec: number;
  remainingText: string;
  ready: boolean;
  isOwner: boolean;
  growDurationSec?: number;
}

export interface RuntimeHudSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  district: DistrictId;
  pointerLocked: boolean;
  cameraMode: 'third' | 'first';
  nearestInteraction: InteractionTarget | null;
  policeAlerted: boolean;
  policeState: 'patrol' | 'investigate' | 'chase';
  spottedByPolice: boolean;
  suspicionLevel: number;
  chasingCount: number;
  minimapEntities: MinimapEntity[];
  fps: number;
  houseFloor?: number;
  houseRoom?: string;
  nearbyPotOverlay?: NearbyPotOverlay | null;
}
