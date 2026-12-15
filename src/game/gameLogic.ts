import {
  BENZIE_STORY_CHAPTERS,
  DISTRICTS,
  DISTRICT_ORDER,
  ITEMS,
  MISSIONS,
  NPC_CUSTOMERS,
  PROPERTIES,
  createInitialGameState,
  createInitialTerritoryControl,
  getBackpackCapacity,
  getBackpackCount,
  xpForLevel,
} from './gameData.ts';
import type {
  BenzieStoryChapter,
  DistrictId,
  DynamicOrder,
  FactionId,
  GameState,
  MissionDef,
  NpcCustomerDef,
  TerritoryControlState,
} from './types.ts';

const SAVE_KEY = 'syndicat_i_save_v1';

export function saveGameToStorage(state: GameState): void {
  try {
    const payload: GameState = { ...state, lastSavedAt: Date.now() };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGameFromStorage(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const base = createInitialGameState();
    const defaultTerritories = createInitialTerritoryControl();
    const mergedTerritories: Record<DistrictId, TerritoryControlState> = { ...defaultTerritories };
    if (parsed.territoryControl) {
      for (const id of DISTRICT_ORDER) {
        if (parsed.territoryControl[id]) {
          mergedTerritories[id] = {
            ...defaultTerritories[id],
            ...parsed.territoryControl[id],
            influences: {
              ...defaultTerritories[id].influences,
              ...(parsed.territoryControl[id].influences ?? {}),
            },
          };
        }
      }
    }
    return {
      ...base,
      ...parsed,
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      properties: { ...base.properties, ...(parsed.properties ?? {}) },
      backpack: parsed.backpack ?? base.backpack,
      upgrades: parsed.upgrades ?? base.upgrades,
      activeBatches: parsed.activeBatches ?? [],
      orders: parsed.orders ?? base.orders,
      completedMissionIds: parsed.completedMissionIds ?? [],
      completedStoryChapters: parsed.completedStoryChapters ?? [],
      factionRelations: { ...base.factionRelations, ...(parsed.factionRelations ?? {}) },
      npcLoyalty: { ...base.npcLoyalty, ...(parsed.npcLoyalty ?? {}) },
      territoryControl: mergedTerritories,
    };
  } catch {
    return null;
  }
}

export function clearSaveStorage(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function awardXp(state: GameState, amount: number): { next: GameState; leveledUpTo: number | null } {
  let xp = state.xp + amount;
  let level = state.level;
  let leveledUpTo: number | null = null;

  while (xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
    leveledUpTo = level;
  }

  return {
    next: { ...state, xp, level },
    leveledUpTo,
  };
}

export function getUnlockedDistrictCount(state: GameState): number {
  return DISTRICT_ORDER.filter((id) => state.territoryControl[id]?.unlocked).length;
}

export function getPlayerControlledDistrictCount(state: GameState): number {
  return DISTRICT_ORDER.filter(
    (id) => state.territoryControl[id]?.unlocked && state.territoryControl[id]?.dominantFaction === 'player'
  ).length;
}

export function getDistrictProgressInfo(
  state: GameState,
  districtId: DistrictId
): { unlocked: boolean; canUnlock: boolean; statusLabel: string; progressPct: number } {
  const tc = state.territoryControl[districtId];
  const def = DISTRICTS[districtId];
  if (tc?.unlocked) {
    return {
      unlocked: true,
      canUnlock: true,
      statusLabel: 'Freigeschaltet',
      progressPct: 100,
    };
  }

  const req = def.unlockRequirement;
  let met = false;
  let progressPct = 0;

  switch (req.type) {
    case 'starter':
      met = true;
      progressPct = 100;
      break;
    case 'level': {
      const target = req.minLevel ?? 2;
      met = state.level >= target;
      progressPct = Math.min(100, Math.round((state.level / target) * 100));
      break;
    }
    case 'mission': {
      const hasMission = !req.requiredMissionId || state.completedMissionIds.includes(req.requiredMissionId);
      const hasLevel = !req.minLevel || state.level >= req.minLevel;
      met = hasMission && hasLevel;
      progressPct = met ? 100 : (hasMission ? 55 : 0) + (hasLevel ? 45 : 0);
      break;
    }
    case 'cash_earned': {
      const target = req.requiredCashEarned ?? 5000;
      met = state.stats.totalCashEarned >= target;
      progressPct = Math.min(100, Math.round((state.stats.totalCashEarned / target) * 100));
      break;
    }
    case 'story_and_rep': {
      const reqChap = req.requiredStoryChapter ?? 4;
      const reqRep = req.requiredBenzieRep ?? 50;
      const hasStory =
        state.benzieStoryChapter >= reqChap || state.completedStoryChapters.includes(reqChap - 1);
      const hasRep = state.benzieRep >= reqRep;
      met = hasStory && hasRep;
      const repPct = Math.min(50, Math.round((Math.max(0, state.benzieRep) / reqRep) * 50));
      const storyPct = Math.min(50, Math.round((state.benzieStoryChapter / reqChap) * 50));
      progressPct = repPct + storyPct;
      break;
    }
    case 'story_and_level': {
      const reqChap = req.requiredStoryChapter ?? 5;
      const minLvl = req.minLevel ?? 5;
      const hasStory =
        state.benzieStoryChapter >= reqChap || state.completedStoryChapters.includes(reqChap - 1);
      const hasLevel = state.level >= minLvl;
      met = hasStory && hasLevel;
      progressPct =
        Math.min(50, Math.round((state.benzieStoryChapter / reqChap) * 50)) +
        Math.min(50, Math.round((state.level / minLvl) * 50));
      break;
    }
  }

  return {
    unlocked: false,
    canUnlock: met,
    statusLabel: `Gesperrt – ${req.summaryText}`,
    progressPct,
  };
}

export function evaluateDistrictUnlocks(state: GameState): {
  next: GameState;
  unlockedNow: DistrictId[];
} {
  let current = state;
  const unlockedNow: DistrictId[] = [];
  const nextControl = { ...current.territoryControl };

  for (const id of DISTRICT_ORDER) {
    if (nextControl[id]?.unlocked) continue;
    const info = getDistrictProgressInfo(current, id);
    if (info.canUnlock) {
      unlockedNow.push(id);
      nextControl[id] = {
        ...nextControl[id],
        unlocked: true,
      };
    }
  }

  if (unlockedNow.length > 0) {
    current = {
      ...current,
      territoryControl: nextControl,
    };
    const xpRes = awardXp(current, unlockedNow.length * 85);
    current = xpRes.next;
  }

  return { next: current, unlockedNow };
}

export function shiftDistrictInfluence(
  state: GameState,
  districtId: DistrictId,
  beneficiary: 'player' | 'benzie' | 'westside_crew' | 'dock_syndicate',
  delta: number
): { next: GameState; newDominant: FactionId | null } {
  const cur = state.territoryControl[districtId];
  if (!cur) return { next: state, newDominant: null };

  const inf = { ...cur.influences };
  const prevDominant = cur.dominantFaction;
  const keys: ('player' | 'benzie' | 'westside_crew' | 'dock_syndicate')[] = [
    'player',
    'benzie',
    'westside_crew',
    'dock_syndicate',
  ];

  const actualGain = Math.min(delta, 100 - inf[beneficiary]);
  if (actualGain <= 0) return { next: state, newDominant: null };

  inf[beneficiary] = Math.min(100, inf[beneficiary] + actualGain);
  const others = keys.filter((k) => k !== beneficiary);
  let remainingToTake = actualGain;

  const totalOther = others.reduce((s, k) => s + inf[k], 0);
  if (totalOther > 0) {
    for (const k of others) {
      const share = (inf[k] / totalOther) * actualGain;
      const take = Math.min(inf[k], Math.round(share * 10) / 10);
      inf[k] = Math.max(0, inf[k] - take);
      remainingToTake -= take;
    }
  }

  // Normalize exact 100 sum
  const sum = keys.reduce((s, k) => s + inf[k], 0);
  if (Math.abs(sum - 100) > 0.01) {
    const largestOther = others.sort((a, b) => inf[b] - inf[a])[0];
    if (largestOther) {
      inf[largestOther] = Math.max(0, Math.round((inf[largestOther] + (100 - sum)) * 10) / 10);
    }
  }

  let dominant: FactionId = 'neutral';
  let bestVal = 0;
  for (const k of keys) {
    inf[k] = Math.round(inf[k]);
    if (inf[k] > bestVal) {
      bestVal = inf[k];
      dominant = k;
    }
  }
  if (bestVal < 40) dominant = 'neutral';

  const next: GameState = {
    ...state,
    territoryControl: {
      ...state.territoryControl,
      [districtId]: {
        ...cur,
        influences: inf,
        dominantFaction: dominant,
      },
    },
  };

  return {
    next,
    newDominant: dominant !== prevDominant ? dominant : null,
  };
}

export function getStoryChapterProgress(state: GameState, chap: BenzieStoryChapter): number {
  switch (chap.checkType) {
    case 'talk_rico':
      return state.stats.talkedToBenzie ? 1 : 0;
    case 'deals_count':
      return state.stats.dealsCompleted;
    case 'earn_cash':
      return state.stats.totalCashEarned;
    case 'benzie_rep':
      return Math.max(0, state.benzieRep);
    case 'unlock_benzie':
      return state.territoryControl['benzie_viertel']?.unlocked ? 1 : 0;
    case 'control_3':
      return getPlayerControlledDistrictCount(state);
    default:
      return 0;
  }
}

export function evaluateBenzieStory(state: GameState): {
  next: GameState;
  completedChapters: BenzieStoryChapter[];
} {
  let current = state;
  const completedChapters: BenzieStoryChapter[] = [];

  for (const chap of BENZIE_STORY_CHAPTERS) {
    if (current.completedStoryChapters.includes(chap.chapter)) continue;
    // Sequential story progression
    if (chap.chapter > current.benzieStoryChapter) continue;

    const prog = getStoryChapterProgress(current, chap);
    if (prog >= chap.targetValue) {
      completedChapters.push(chap);
      const nextRep = Math.max(-100, Math.min(100, current.benzieRep + chap.rewardRep));
      current = {
        ...current,
        cash: current.cash + chap.rewardCash,
        benzieRep: nextRep,
        factionRelations: {
          ...current.factionRelations,
          benzie: nextRep,
        },
        completedStoryChapters: [...current.completedStoryChapters, chap.chapter],
        benzieStoryChapter: chap.chapter + 1,
      };
      const xpRes = awardXp(current, chap.rewardXp);
      current = xpRes.next;
    }
  }

  return { next: current, completedChapters };
}

export function getMissionProgress(state: GameState, mission: MissionDef): number {
  switch (mission.targetType) {
    case 'buy_raw':
      return state.stats.rawBought;
    case 'craft_batch':
      return state.stats.batchesCrafted;
    case 'sell_deals':
      return state.stats.dealsCompleted;
    case 'earn_cash':
      return state.stats.totalCashEarned;
    case 'buy_property':
      return Object.values(state.properties).filter((p) => p.owned).length;
    case 'launder_cash':
      return state.stats.totalLaundered;
    case 'hire_staff':
      return Object.values(state.properties).reduce(
        (sum, p) => sum + (p.owned ? p.staffDealers + p.staffChemists : 0),
        0
      );
    case 'reach_level':
      return state.level;
    case 'benzie_rep':
      return Math.max(0, state.benzieRep);
    case 'unlock_districts':
      return getUnlockedDistrictCount(state);
    case 'control_districts':
      return getPlayerControlledDistrictCount(state);
    default:
      return 0;
  }
}

export function evaluateMissions(state: GameState): {
  next: GameState;
  completedNow: MissionDef[];
} {
  let current = state;
  const completedNow: MissionDef[] = [];

  for (const mission of MISSIONS) {
    if (current.completedMissionIds.includes(mission.id)) continue;
    const progress = getMissionProgress(current, mission);
    if (progress >= mission.targetValue) {
      completedNow.push(mission);
      current = {
        ...current,
        cash: current.cash + mission.rewardCash,
        completedMissionIds: [...current.completedMissionIds, mission.id],
      };
      const xpRes = awardXp(current, mission.rewardXp);
      current = xpRes.next;
    }
  }

  const nextIdx = MISSIONS.findIndex((m) => !current.completedMissionIds.includes(m.id));
  current = {
    ...current,
    activeMissionIndex: nextIdx === -1 ? MISSIONS.length : nextIdx,
  };

  return { next: current, completedNow };
}

export function computeStreetFairPrice(
  itemId: string,
  npc: NpcCustomerDef,
  state: GameState
): number {
  const item = ITEMS[itemId];
  if (!item) return 50;
  const districtMult = DISTRICTS[npc.district].priceMultiplier;
  const controlBonus =
    state.territoryControl[npc.district]?.dominantFaction === 'player' ? 1.15 : 1.0;
  const nightBonus = state.timeOfDay >= 20 || state.timeOfDay < 5 ? 1.22 : 1.0;
  const marketMult = state.marketMultiplier[itemId] ?? 1.0;
  const prefBonus = npc.preferredItemId === itemId ? 1.15 : 1.0;
  return Math.round(
    item.baseStreetPrice *
      districtMult *
      controlBonus *
      nightBonus *
      marketMult *
      npc.budgetMultiplier *
      prefBonus
  );
}

export function computeDealAcceptance(
  itemId: string,
  askPricePerUnit: number,
  npc: NpcCustomerDef,
  state: GameState
): number {
  const fair = computeStreetFairPrice(itemId, npc, state);
  const charismaRank = state.upgrades['verhandlung'] ?? 0;
  const loyalty = state.npcLoyalty[npc.id] ?? npc.loyalty;
  const tolerance = 1.0 + charismaRank * 0.12 + (loyalty / 100) * 0.15;
  const ratio = askPricePerUnit / (fair * tolerance);

  if (ratio <= 0.85) return 98;
  if (ratio <= 1.0) return 92;
  if (ratio <= 1.15) return Math.round(84 - (ratio - 1.0) * 180);
  if (ratio <= 1.35) return Math.round(57 - (ratio - 1.15) * 200);
  return Math.max(5, Math.round(18 - (ratio - 1.35) * 60));
}

export function generateDynamicOrder(state: GameState): DynamicOrder | null {
  const eligibleNpcs = NPC_CUSTOMERS.filter((npc) => {
    const item = ITEMS[npc.preferredItemId];
    const unlocked = state.territoryControl[npc.district]?.unlocked;
    return unlocked && item && item.minLevel <= state.level;
  });
  if (eligibleNpcs.length === 0) return null;

  const npc = eligibleNpcs[Math.floor(Math.random() * eligibleNpcs.length)];
  const item = ITEMS[npc.preferredItemId];
  const qty = Math.min(5, 1 + Math.floor(Math.random() * (1 + state.level)));
  const unitFair = computeStreetFairPrice(item.id, npc, state);
  const offerTotal = Math.round(unitFair * qty * 1.18);
  const slot = npc.schedule[Math.floor(Math.random() * npc.schedule.length)];

  return {
    id: `ord_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    npcId: npc.id,
    npcName: npc.name,
    district: npc.district,
    itemId: item.id,
    quantity: qty,
    offerTotal,
    expiresAtDayTime: 180,
    pickupX: slot.x,
    pickupZ: slot.z,
  };
}

export function addItemToBackpack(
  state: GameState,
  itemId: string,
  qty: number
): { next: GameState; added: number } {
  const cap = getBackpackCapacity(state);
  const used = getBackpackCount(state.backpack);
  const space = Math.max(0, cap - used);
  const added = Math.min(qty, space);
  if (added <= 0) return { next: state, added: 0 };
  return {
    next: {
      ...state,
      backpack: {
        ...state.backpack,
        [itemId]: (state.backpack[itemId] ?? 0) + added,
      },
    },
    added,
  };
}

export function removeItemFromBackpack(state: GameState, itemId: string, qty: number): GameState {
  const cur = state.backpack[itemId] ?? 0;
  const rem = Math.max(0, cur - qty);
  const nextPack = { ...state.backpack };
  if (rem === 0) {
    delete nextPack[itemId];
  } else {
    nextPack[itemId] = rem;
  }
  return { ...state, backpack: nextPack };
}

export function getActiveScheduleSlot(npc: NpcCustomerDef, hour: number) {
  for (const slot of npc.schedule) {
    if (slot.startHour < slot.endHour) {
      if (hour >= slot.startHour && hour < slot.endHour) return slot;
    } else {
      if (hour >= slot.startHour || hour < slot.endHour) return slot;
    }
  }
  return npc.schedule[0];
}

export function getOwnedPropertyTotalIncome(state: GameState): {
  passiveIncome: number;
  dealerIncome: number;
  territoryTribute: number;
} {
  let passiveIncome = 0;
  let dealerIncome = 0;
  for (const prop of PROPERTIES) {
    const owned = state.properties[prop.id];
    if (!owned?.owned) continue;
    passiveIncome += prop.dailyIncome;
    dealerIncome += owned.staffDealers * (110 + state.level * 35);
  }
  const tributeByDistrict: Record<DistrictId, number> = {
    downtown: 150,
    vorstadt: 250,
    westside: 350,
    hafen: 400,
    geschaeftsviertel: 600,
    industrie: 550,
    benzie_viertel: 900,
    luxusviertel: 1250,
  };
  let territoryTribute = 0;
  for (const id of DISTRICT_ORDER) {
    const tc = state.territoryControl[id];
    if (tc?.unlocked && tc.dominantFaction === 'player') {
      territoryTribute += tributeByDistrict[id];
    }
  }
  return { passiveIncome, dealerIncome, territoryTribute };
}
