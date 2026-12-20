import {
  BENZIE_STORY_CHAPTERS,
  DISTRICTS,
  DISTRICT_ORDER,
  DISTRICT_QUESTS,
  ITEMS,
  MISSIONS,
  NPC_CUSTOMERS,
  PROPERTIES,
  createInitialDistrictQuests,
  createInitialGameState,
  createInitialTerritoryControl,
  getBackpackCapacity,
  getBackpackCount,
  xpForLevel,
} from './gameData.ts';
import { HOUSE_BY_ID, createInitialPlayerHouses } from './housesData.ts';
import type {
  BenzieStoryChapter,
  DistrictId,
  DistrictQuestDef,
  DistrictQuestProgress,
  DistrictQuestStatus,
  DistrictQuestTaskType,
  DynamicOrder,
  FactionId,
  GameState,
  MissionDef,
  NpcCustomerDef,
  TerritoryControlState,
} from './types.ts';

const SAVE_KEY = 'syndicat_i_save_v1';

export function isDistrictBusinessUnlocked(state: GameState, districtId: DistrictId): boolean {
  if (districtId === 'downtown') return true;
  const dq = state.districtQuests?.[districtId];
  if (dq) {
    return Boolean(dq.unlocked && dq.benzieDefeated);
  }
  return Boolean(state.territoryControl?.[districtId]?.unlocked);
}

export function getDistrictNoInfluenceMessage(districtId: DistrictId): string {
  const def = DISTRICTS[districtId];
  const quest = DISTRICT_QUESTS[districtId];
  return `Du hast in ${def.name} noch keinen Einfluss. Schließe zuerst die Gebietsquest „${quest.questTitle}“ ab und besiege ${quest.bossName}.`;
}

export function saveGameToStorage(state: GameState): void {
  try {
    const payload: GameState = { ...state, lastSavedAt: Date.now() };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function parseGameState(parsed: Partial<GameState>): GameState {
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

  const defaultQuests = createInitialDistrictQuests('neu');
  const mergedQuests: Record<DistrictId, DistrictQuestProgress> = { ...defaultQuests };
  for (const id of DISTRICT_ORDER) {
    const savedQ = parsed.districtQuests?.[id];
    const legacyUnlocked = Boolean(mergedTerritories[id]?.unlocked);
    if (savedQ) {
      const isUnlocked = Boolean(savedQ.unlocked && savedQ.benzieDefeated);
      mergedQuests[id] = {
        ...defaultQuests[id],
        ...savedQ,
        unlocked: isUnlocked,
        status: isUnlocked
          ? 'unlocked'
          : savedQ.status === 'boss_ready' || savedQ.status === 'quest_active'
            ? savedQ.status
            : 'explorable',
      };
    } else if (legacyUnlocked) {
      mergedQuests[id] = {
        status: 'unlocked',
        visited: true,
        questStarted: true,
        benzieDefeated: true,
        unlocked: true,
      };
    }
    mergedTerritories[id] = {
      ...mergedTerritories[id],
      unlocked: mergedQuests[id].unlocked,
    };
  }

  const defaultHouses = createInitialPlayerHouses();
  const mergedHouses = { ...defaultHouses };
  if (parsed.houses) {
    for (const hid of Object.keys(defaultHouses)) {
      const isStarter = Boolean(HOUSE_BY_ID[hid]?.isStarterHouse);
      if (parsed.houses[hid]) {
        mergedHouses[hid] = {
          ...defaultHouses[hid],
          ...parsed.houses[hid],
          owned: isStarter ? true : Boolean(parsed.houses[hid].owned),
          furniture: Array.isArray(parsed.houses[hid].furniture) ? parsed.houses[hid].furniture : [],
          allowedVisitors: Array.isArray(parsed.houses[hid].allowedVisitors)
            ? parsed.houses[hid].allowedVisitors
            : [],
        };
      }
    }
  }

  return {
    ...base,
    ...parsed,
    stats: { ...base.stats, ...(parsed.stats ?? {}) },
    properties: { ...base.properties, ...(parsed.properties ?? {}) },
    houses: mergedHouses,
    backpack: parsed.backpack ?? base.backpack,
    upgrades: parsed.upgrades ?? base.upgrades,
    activeBatches: parsed.activeBatches ?? [],
    orders: parsed.orders ?? base.orders,
    completedMissionIds: parsed.completedMissionIds ?? [],
    completedStoryChapters: parsed.completedStoryChapters ?? [],
    factionRelations: { ...base.factionRelations, ...(parsed.factionRelations ?? {}) },
    marketDemand: { ...(base.marketDemand ?? {}), ...(parsed.marketDemand ?? {}) },
    customerChats: Array.isArray(parsed.customerChats) ? parsed.customerChats : base.customerChats ?? [],
    marketListings: Array.isArray(parsed.marketListings) ? parsed.marketListings : [],
    marketSales: Array.isArray(parsed.marketSales) ? parsed.marketSales : [],
    npcLoyalty: { ...base.npcLoyalty, ...(parsed.npcLoyalty ?? {}) },
    territoryControl: mergedTerritories,
    districtQuests: mergedQuests,
    playerPosition: parsed.playerPosition
      ? {
          x: Number(parsed.playerPosition.x),
          y: Number(parsed.playerPosition.y ?? 0),
          z: Number(parsed.playerPosition.z),
          yaw: Number(parsed.playerPosition.yaw ?? 0),
          district: parsed.playerPosition.district ?? 'downtown',
        }
      : undefined,
    playerName: parsed.playerName ?? 'Spieler',
    playTimeSec: Number(parsed.playTimeSec ?? 0),
    activeSlotIndex: Number(parsed.activeSlotIndex ?? 1),
    slotName: parsed.slotName ?? 'Speicherplatz 1',
  };
}

export function loadGameFromStorage(explicitRaw?: string | null): GameState | null {
  try {
    const raw = explicitRaw !== undefined ? explicitRaw : localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    return parseGameState(parsed);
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
  return DISTRICT_ORDER.filter((id) => isDistrictBusinessUnlocked(state, id)).length;
}

export function getPlayerControlledDistrictCount(state: GameState): number {
  return DISTRICT_ORDER.filter(
    (id) =>
      isDistrictBusinessUnlocked(state, id) &&
      state.territoryControl[id]?.dominantFaction === 'player'
  ).length;
}

export function getDistrictQuestTaskValue(
  state: GameState,
  taskType: DistrictQuestTaskType
): number {
  switch (taskType) {
    case 'deals_count':
      return state.stats.dealsCompleted;
    case 'earn_cash':
      return state.stats.totalCashEarned;
    case 'craft_batch':
      return state.stats.batchesCrafted;
    case 'reach_level':
      return state.level;
    case 'launder_cash':
      return state.stats.totalLaundered;
    case 'benzie_rep':
      return Math.max(0, state.benzieRep);
    case 'control_districts':
      return getPlayerControlledDistrictCount(state);
    default:
      return 0;
  }
}

export interface DistrictStatusView {
  status: DistrictQuestStatus;
  unlocked: boolean;
  canUnlock: boolean;
  canChallengeBoss: boolean;
  visited: boolean;
  questStarted: boolean;
  benzieDefeated: boolean;
  statusLabel: string;
  shortBadge: string;
  progressPct: number;
  taskCurrent: number;
  taskTarget: number;
  missingRequirements: string[];
  unlockedFeatures: string[];
  questDef: DistrictQuestDef;
}

export function getDistrictProgressInfo(
  state: GameState,
  districtId: DistrictId
): DistrictStatusView {
  const questDef = DISTRICT_QUESTS[districtId];
  const dq: DistrictQuestProgress = state.districtQuests?.[districtId] ?? {
    status: districtId === 'downtown' ? 'unlocked' : 'explorable',
    visited: districtId === 'downtown',
    questStarted: districtId === 'downtown',
    benzieDefeated: districtId === 'downtown',
    unlocked: districtId === 'downtown',
  };

  const unlocked = isDistrictBusinessUnlocked(state, districtId);
  const taskCurrent = getDistrictQuestTaskValue(state, questDef.taskType);
  const taskTarget = questDef.taskTarget;
  const taskDone = taskCurrent >= taskTarget;
  const levelMet = state.level >= questDef.bossMinLevel;
  const cashMet = state.cash >= questDef.bossCombatCost;

  if (unlocked) {
    return {
      status: 'unlocked',
      unlocked: true,
      canUnlock: true,
      canChallengeBoss: false,
      visited: true,
      questStarted: true,
      benzieDefeated: true,
      statusLabel: 'Gebiet freigeschaltet',
      shortBadge: 'Freigeschaltet',
      progressPct: 100,
      taskCurrent: taskTarget,
      taskTarget,
      missingRequirements: [],
      unlockedFeatures: questDef.unlockedFeatures,
      questDef,
    };
  }

  const missingRequirements: string[] = [];
  if (!dq.questStarted) {
    missingRequirements.push(`Gebietsquest „${questDef.questTitle}“ starten`);
  }
  if (!dq.visited) {
    missingRequirements.push(`${DISTRICTS[districtId].name} mindestens einmal betreten & erkunden`);
  }
  if (!taskDone) {
    missingRequirements.push(
      `${questDef.taskLabel} (${Math.min(taskCurrent, taskTarget).toLocaleString('de-DE')}/${taskTarget.toLocaleString('de-DE')})`
    );
  }
  if (!levelMet) {
    missingRequirements.push(`Mindestens Level ${questDef.bossMinLevel} erreichen (aktuell ${state.level})`);
  }
  if (!dq.benzieDefeated) {
    missingRequirements.push(
      `${questDef.bossName} (${questDef.benzieFactionName}) besiegen ($${questDef.bossCombatCost} Einsatzkosten)`
    );
  }

  const canChallengeBoss = dq.questStarted && dq.visited && taskDone && levelMet && cashMet;
  const status: DistrictQuestStatus =
    dq.questStarted && dq.visited && taskDone && levelMet
      ? 'boss_ready'
      : dq.questStarted
        ? 'quest_active'
        : 'explorable';

  // Progress bar across 3 milestones: quest started + visited (25%), task (55%), boss defeated (20%)
  const visitScore = dq.visited ? 15 : 0;
  const questStartScore = dq.questStarted ? 10 : 0;
  const taskRatio = Math.min(1, taskCurrent / Math.max(1, taskTarget));
  const progressPct = Math.min(90, Math.round(visitScore + questStartScore + taskRatio * 55));

  const statusLabel =
    status === 'boss_ready'
      ? 'Quest aktiv · Boss-Kampf bereit'
      : status === 'quest_active'
        ? 'Quest aktiv · Geschäft gesperrt'
        : 'Erkundbar · Noch nicht freigeschaltet';

  const shortBadge =
    status === 'boss_ready'
      ? 'Boss bereit'
      : status === 'quest_active'
        ? 'Quest aktiv'
        : 'Erkundbar';

  return {
    status,
    unlocked: false,
    canUnlock: canChallengeBoss,
    canChallengeBoss,
    visited: dq.visited,
    questStarted: dq.questStarted,
    benzieDefeated: dq.benzieDefeated,
    statusLabel,
    shortBadge,
    progressPct,
    taskCurrent,
    taskTarget,
    missingRequirements,
    unlockedFeatures: questDef.unlockedFeatures,
    questDef,
  };
}

export function startDistrictQuest(
  state: GameState,
  districtId: DistrictId
): { ok: boolean; error?: string; next: GameState } {
  if (isDistrictBusinessUnlocked(state, districtId)) {
    return {
      ok: false,
      error: `${DISTRICTS[districtId].name} ist bereits freigeschaltet.`,
      next: state,
    };
  }
  const cur = state.districtQuests[districtId];
  if (cur?.questStarted) {
    return {
      ok: false,
      error: `Die Gebietsquest für ${DISTRICTS[districtId].name} läuft bereits.`,
      next: state,
    };
  }
  const nextQuests: Record<DistrictId, DistrictQuestProgress> = {
    ...state.districtQuests,
    [districtId]: {
      ...(cur ?? {
        status: 'explorable',
        visited: false,
        questStarted: false,
        benzieDefeated: false,
        unlocked: false,
      }),
      questStarted: true,
      status: 'quest_active',
      startedAt: Date.now(),
    },
  };
  const evaluated = evaluateDistrictQuests({ ...state, districtQuests: nextQuests });
  return { ok: true, next: evaluated.next };
}

export function defeatDistrictBenzie(
  state: GameState,
  districtId: DistrictId
): { ok: boolean; error?: string; next: GameState } {
  const info = getDistrictProgressInfo(state, districtId);
  const quest = DISTRICT_QUESTS[districtId];
  if (info.unlocked) {
    return {
      ok: false,
      error: `Die Benzies in ${DISTRICTS[districtId].name} wurden bereits besiegt.`,
      next: state,
    };
  }
  if (!info.questStarted) {
    return {
      ok: false,
      error: `Starte zuerst die Gebietsquest „${quest.questTitle}“ auf der Karte oder beim Boss.`,
      next: state,
    };
  }
  if (!info.visited) {
    return {
      ok: false,
      error: `Betritt zuerst ${DISTRICTS[districtId].name}, um die Lage vor Ort zu erkunden.`,
      next: state,
    };
  }
  if (info.taskCurrent < info.taskTarget) {
    return {
      ok: false,
      error: `Questaufgabe noch nicht erfüllt: ${quest.taskLabel} (${info.taskCurrent}/${info.taskTarget}).`,
      next: state,
    };
  }
  if (state.level < quest.bossMinLevel) {
    return {
      ok: false,
      error: `Mindestens Level ${quest.bossMinLevel} benötigt, um ${quest.bossName} herauszufordern.`,
      next: state,
    };
  }
  if (state.cash < quest.bossCombatCost) {
    return {
      ok: false,
      error: `Nicht genug Bargeld für den Zugriff ($${quest.bossCombatCost} Einsatzkosten benötigt).`,
      next: state,
    };
  }

  let next: GameState = {
    ...state,
    cash: state.cash - quest.bossCombatCost + quest.rewardCash,
    districtQuests: {
      ...state.districtQuests,
      [districtId]: {
        status: 'unlocked',
        visited: true,
        questStarted: true,
        benzieDefeated: true,
        unlocked: true,
        startedAt: state.districtQuests[districtId]?.startedAt ?? Date.now(),
        completedAt: Date.now(),
      },
    },
    territoryControl: {
      ...state.territoryControl,
      [districtId]: {
        ...state.territoryControl[districtId],
        unlocked: true,
      },
    },
    stats: {
      ...state.stats,
      totalCashEarned: state.stats.totalCashEarned + quest.rewardCash,
      cartelTasksCompleted: state.stats.cartelTasksCompleted + 1,
    },
  };
  next = shiftDistrictInfluence(next, districtId, 'player', 20).next;
  next = awardXp(next, quest.rewardXp).next;
  return { ok: true, next };
}

export function evaluateDistrictQuests(
  state: GameState,
  visitedDistrict?: DistrictId
): {
  next: GameState;
  newlyVisited: DistrictId | null;
} {
  let changed = false;
  let newlyVisited: DistrictId | null = null;
  const baseQuests = state.districtQuests ?? createInitialDistrictQuests('neu');
  const nextQuests: Record<DistrictId, DistrictQuestProgress> = { ...baseQuests };
  const nextControl = { ...state.territoryControl };

  for (const id of DISTRICT_ORDER) {
    const cur = nextQuests[id] ?? {
      status: id === 'downtown' ? 'unlocked' : 'explorable',
      visited: id === 'downtown',
      questStarted: id === 'downtown',
      benzieDefeated: id === 'downtown',
      unlocked: id === 'downtown',
    };

    let updated = cur;
    if (visitedDistrict && id === visitedDistrict && !cur.visited) {
      updated = { ...updated, visited: true };
      newlyVisited = id;
      changed = true;
    }

    if (updated.unlocked && updated.benzieDefeated) {
      if (updated.status !== 'unlocked') {
        updated = { ...updated, status: 'unlocked' };
        changed = true;
      }
      if (!nextControl[id]?.unlocked) {
        nextControl[id] = { ...nextControl[id], unlocked: true };
        changed = true;
      }
    } else {
      const questDef = DISTRICT_QUESTS[id];
      const taskDone = getDistrictQuestTaskValue(state, questDef.taskType) >= questDef.taskTarget;
      const levelMet = state.level >= questDef.bossMinLevel;
      const nextStatus: DistrictQuestStatus =
        updated.questStarted && updated.visited && taskDone && levelMet
          ? 'boss_ready'
          : updated.questStarted
            ? 'quest_active'
            : 'explorable';
      if (updated.status !== nextStatus) {
        updated = { ...updated, status: nextStatus };
        changed = true;
      }
      if (nextControl[id]?.unlocked && id !== 'downtown') {
        nextControl[id] = { ...nextControl[id], unlocked: false };
        changed = true;
      }
    }

    nextQuests[id] = updated;
  }

  if (!changed) {
    return { next: state, newlyVisited: null };
  }

  return {
    next: {
      ...state,
      districtQuests: nextQuests,
      territoryControl: nextControl,
    },
    newlyVisited,
  };
}

export function evaluateDistrictUnlocks(state: GameState): {
  next: GameState;
  unlockedNow: DistrictId[];
} {
  // Districts are ONLY unlocked by completing the district quest & defeating its Benzie boss.
  // This function now keeps quest statuses & territoryControl.unlocked cleanly synchronized.
  const evaluated = evaluateDistrictQuests(state);
  return { next: evaluated.next, unlockedNow: [] };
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
      return isDistrictBusinessUnlocked(state, 'benzie_viertel') ? 1 : 0;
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
    const unlocked = isDistrictBusinessUnlocked(state, npc.district);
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
    if (isDistrictBusinessUnlocked(state, id) && tc?.dominantFaction === 'player') {
      territoryTribute += tributeByDistrict[id];
    }
  }
  return { passiveIncome, dealerIncome, territoryTribute };
}
