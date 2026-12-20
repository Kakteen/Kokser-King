import {
  DISTRICTS,
  ITEMS,
  NPC_CUSTOMERS,
  getBackpackCapacity,
  getBackpackCount,
} from './gameData.ts';
import {
  awardXp,
  computeStreetFairPrice,
  getActiveScheduleSlot,
  isDistrictBusinessUnlocked,
  removeItemFromBackpack,
  shiftDistrictInfluence,
} from './gameLogic.ts';
import type {
  CustomerChatMessage,
  CustomerOrderThread,
  CustomerPersonality,
  DynamicOrder,
  GameState,
  MarketListing,
  MarketSaleRecord,
  NpcCustomerDef,
} from './types.ts';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatGameHour(hour: number): string {
  const safe = Number.isFinite(hour) ? hour : 18;
  const wrapped = ((safe % 24) + 24) % 24;
  const totalMinutes = Math.round(wrapped * 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function circularHourDiff(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 24) + 24) % 24);
  return Math.min(diff, 24 - diff);
}

export function getSellableProductIds(): string[] {
  return Object.values(ITEMS)
    .filter((it) => it.category === 'product')
    .map((it) => it.id);
}

export function getPersonalityLabel(p: CustomerPersonality): string {
  switch (p) {
    case 'vip':
      return 'VIP-Kunde';
    case 'spender':
      return 'Spendabel';
    case 'loyal':
      return 'Stammkunde';
    case 'bargain_hunter':
      return 'Sparfuchs';
    case 'impatient':
      return 'Ungeduldig';
  }
}

function deriveCustomerPersonality(npc: NpcCustomerDef, rng = Math.random): CustomerPersonality {
  if (npc.budgetMultiplier >= 1.45) return 'vip';
  if (npc.budgetMultiplier >= 1.28) return rng() < 0.7 ? 'spender' : 'impatient';
  if (npc.budgetMultiplier <= 1.13) return rng() < 0.65 ? 'bargain_hunter' : 'loyal';
  if (npc.loyalty >= 33) return rng() < 0.65 ? 'loyal' : 'spender';
  return rng() < 0.5 ? 'impatient' : 'bargain_hunter';
}

function buildPersonalityHint(p: CustomerPersonality): string {
  switch (p) {
    case 'vip':
      return 'Großes Budget · Erwartet verlässliche Lieferzeit';
    case 'spender':
      return 'Spendabel · Akzeptiert meist moderate Aufpreise';
    case 'loyal':
      return 'Stammkunde · Geduldig und offen für Kompromisse';
    case 'bargain_hunter':
      return 'Preissensibel · Lehnt überzogene Forderungen schnell ab';
    case 'impatient':
      return 'Ungeduldig · Wenig Spielraum bei Uhrzeit und Preis';
  }
}

export function getDemandLabel(demandFactor: number): {
  label: 'Sehr beliebt' | 'Beliebt' | 'Normal' | 'Ruhig';
  tone: 'hot' | 'good' | 'neutral' | 'cool';
} {
  if (demandFactor >= 1.24) return { label: 'Sehr beliebt', tone: 'hot' };
  if (demandFactor >= 1.08) return { label: 'Beliebt', tone: 'good' };
  if (demandFactor >= 0.92) return { label: 'Normal', tone: 'neutral' };
  return { label: 'Ruhig', tone: 'cool' };
}

export function createDefaultMarketDemand(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of getSellableProductIds()) {
    out[id] = 1.0;
  }
  return out;
}

export function fluctuateMarketDemand(
  prev: Record<string, number> | undefined,
  rng: () => number = Math.random
): Record<string, number> {
  const next: Record<string, number> = { ...createDefaultMarketDemand(), ...(prev ?? {}) };
  for (const id of getSellableProductIds()) {
    const cur = next[id] ?? 1.0;
    // Mean-reverting random walk between 0.72 and 1.44
    const pullToCenter = (1.03 - cur) * 0.16;
    const shock = (rng() - 0.5) * 0.24;
    const updated = Math.max(0.72, Math.min(1.44, Math.round((cur + pullToCenter + shock) * 100) / 100));
    next[id] = updated;
  }
  return next;
}

export function computeListingFairPrice(itemId: string, state: GameState): number {
  const item = ITEMS[itemId];
  if (!item) return 25;
  const mult = state.marketMultiplier?.[itemId] ?? 1.0;
  const demand = state.marketDemand?.[itemId] ?? 1.0;
  // Slightly weighted street value
  return Math.max(2, Math.round(item.baseStreetPrice * mult * (0.88 + demand * 0.24) * 100) / 100);
}

export function evaluateListingPriceInterest(
  itemId: string,
  unitPrice: number,
  state: GameState
): {
  fairPrice: number;
  ratio: number;
  interestLevel: 'hoch' | 'normal' | 'niedrig' | 'zu_teuer';
  interestLabel: string;
  buyProbability: number;
} {
  const fairPrice = computeListingFairPrice(itemId, state);
  const demand = state.marketDemand?.[itemId] ?? 1.0;
  const ratio = unitPrice / Math.max(1, fairPrice);

  if (ratio <= 0.92) {
    return {
      fairPrice,
      ratio,
      interestLevel: 'hoch',
      interestLabel: demand >= 1.15 ? 'Sehr beliebt · Schneller Verkauf' : 'Starkes Angebot · Hohe Nachfrage',
      buyProbability: Math.min(0.85, 0.45 * demand),
    };
  }
  if (ratio <= 1.18) {
    return {
      fairPrice,
      ratio,
      interestLevel: demand >= 1.18 ? 'hoch' : 'normal',
      interestLabel: demand >= 1.18 ? 'Sehr beliebt · Faire Konditionen' : 'Normale Nachfrage',
      buyProbability: Math.min(0.62, 0.28 * demand),
    };
  }
  if (ratio <= 1.42) {
    return {
      fairPrice,
      ratio,
      interestLevel: 'niedrig',
      interestLabel: 'Etwas teuer · Geduld nötig',
      buyProbability: Math.min(0.28, 0.11 * demand),
    };
  }
  return {
    fairPrice,
    ratio,
    interestLevel: 'zu_teuer',
    interestLabel: 'Zu teuer – kaum Nachfrage',
    buyProbability: 0,
  };
}

function buildInquiryText(
  npc: NpcCustomerDef,
  itemName: string,
  qty: number,
  offerTotal: number,
  hourStr: string,
  personality: CustomerPersonality,
  rng: () => number
): string {
  const templatesByPersonality: Record<CustomerPersonality, string[]> = {
    vip: [
      `Guten Abend, ich brauche diskret ${qty} Stück von ${itemName}. Ich zahle dir glatt ${offerTotal} $. Schaffst du die Übergabe bis ${hourStr} Uhr?`,
      `Hallo, für eine private Runde suche ich ${qty}× ${itemName}. ${offerTotal} $ sind für mich in Ordnung, wenn wir ${hourStr} Uhr einhalten.`,
    ],
    spender: [
      `Hey, hast du zufällig ${qty} Stück ${itemName} da? Ich würde dir ${offerTotal} $ geben. Kannst du mir das bis ${hourStr} Uhr liefern?`,
      `Moin! Ich brauche dringend ${qty}× ${itemName} und lege ${offerTotal} $ auf den Tisch. Klappt ${hourStr} Uhr bei dir?`,
    ],
    loyal: [
      `Hey, ich brauche ${qty} Stück von ${itemName}. Ich würde dir dafür ${offerTotal} $ geben. Kannst du mir das bis ${hourStr} Uhr liefern?`,
      `Hi, wie immer verlasse ich mich auf dich: ${qty}× ${itemName} für ${offerTotal} $. Geht ${hourStr} Uhr klar?`,
    ],
    bargain_hunter: [
      `Yo, ich nehme ${qty} Stück ${itemName}, aber mein Limit liegt aktuell bei ${offerTotal} $. Treffpunkt gegen ${hourStr} Uhr?`,
      `Servus, für ${qty}× ${itemName} kann ich dir ${offerTotal} $ anbieten. Sag Bescheid, ob ${hourStr} Uhr passt.`,
    ],
    impatient: [
      `Kurz und knapp: Brauche ${qty}× ${itemName} genau um ${hourStr} Uhr. Mein Angebot steht bei ${offerTotal} $ — dabei?`,
      `Hey, keine Zeit zu verlieren. ${qty} Stück ${itemName} für ${offerTotal} $, Lieferung bis spätestens ${hourStr} Uhr.`,
    ],
  };
  const pool = templatesByPersonality[personality];
  return pool[Math.floor(rng() * pool.length)];
}

export function generateCustomerOrderThread(
  state: GameState,
  now = Date.now(),
  rng: () => number = Math.random
): CustomerOrderThread | null {
  const existingThreads = state.customerChats ?? [];
  const openNpcIds = new Set(
    existingThreads
      .filter((t) => t.status === 'pending' || t.status === 'negotiating')
      .map((t) => t.npcId)
  );
  const openItems = new Set(
    existingThreads
      .filter((t) => t.status === 'pending' || t.status === 'negotiating')
      .map((t) => t.itemId)
  );

  const unlockedNpcs = NPC_CUSTOMERS.filter((npc) => isDistrictBusinessUnlocked(state, npc.district));
  const candidateNpcs = unlockedNpcs.filter((npc) => !openNpcIds.has(npc.id));
  const npcPool = candidateNpcs.length > 0 ? candidateNpcs : unlockedNpcs;
  if (npcPool.length === 0) return null;

  const npc = npcPool[Math.floor(rng() * npcPool.length)];

  // Allow all sellable products unlocked at player level (+ prefer ones not already pending)
  const allProducts = Object.values(ITEMS).filter(
    (it) => it.category === 'product' && it.minLevel <= state.level
  );
  if (allProducts.length === 0) return null;

  const itemCandidates: string[] = [];
  if (ITEMS[npc.preferredItemId] && ITEMS[npc.preferredItemId].minLevel <= state.level) {
    itemCandidates.push(npc.preferredItemId, npc.preferredItemId);
  }
  if (ITEMS[npc.secondaryItemId] && ITEMS[npc.secondaryItemId].minLevel <= state.level) {
    itemCandidates.push(npc.secondaryItemId);
  }
  // Mix in home-grown fruits & player inventory products for rich variety
  for (const prod of allProducts) {
    if (!openItems.has(prod.id)) {
      itemCandidates.push(prod.id);
    }
    if ((state.backpack[prod.id] ?? 0) > 0) {
      itemCandidates.push(prod.id);
    }
  }
  const pickedId =
    itemCandidates[Math.floor(rng() * itemCandidates.length)] ?? allProducts[0].id;
  const item = ITEMS[pickedId];
  if (!item) return null;

  const personality = deriveCustomerPersonality(npc, rng);
  const maxQty = item.baseStreetPrice >= 200 ? Math.min(4, 1 + state.level) : Math.min(8, 2 + state.level);
  const quantity = Math.max(1, Math.min(maxQty, 1 + Math.floor(rng() * maxQty)));

  const streetFair = computeStreetFairPrice(item.id, npc, state);
  const demandBoost = 0.94 + ((state.marketDemand?.[item.id] ?? 1.0) - 1.0) * 0.35;
  const baseFairTotal = Math.max(8, Math.round(streetFair * quantity * demandBoost));

  let askMultiplier = 0.95;
  let budgetMultiplier = 1.22;
  let maxPatience = 3;

  switch (personality) {
    case 'vip':
      askMultiplier = 1.05 + rng() * 0.1;
      budgetMultiplier = 1.38 + rng() * 0.14;
      maxPatience = 3;
      break;
    case 'spender':
      askMultiplier = 0.98 + rng() * 0.12;
      budgetMultiplier = 1.3 + rng() * 0.15;
      maxPatience = 3;
      break;
    case 'loyal':
      askMultiplier = 0.94 + rng() * 0.1;
      budgetMultiplier = 1.24 + rng() * 0.12;
      maxPatience = 4;
      break;
    case 'bargain_hunter':
      askMultiplier = 0.8 + rng() * 0.1;
      budgetMultiplier = 1.08 + rng() * 0.1;
      maxPatience = 2;
      break;
    case 'impatient':
      askMultiplier = 0.92 + rng() * 0.1;
      budgetMultiplier = 1.15 + rng() * 0.1;
      maxPatience = 2;
      break;
  }

  const charismaRank = state.upgrades?.verhandlung ?? 0;
  const initialOfferTotal = Math.max(5, Math.round(baseFairTotal * askMultiplier));
  const maxBudgetTotal = Math.max(
    initialOfferTotal + 4,
    Math.round(baseFairTotal * budgetMultiplier * (1 + charismaRank * 0.04))
  );

  // Delivery window 1.5 to 6.5 game hours ahead rounded to 15 minutes
  const quarterStepOffset = (6 + Math.floor(rng() * 20)) * 0.25;
  const desiredHour = (((state.timeOfDay + quarterStepOffset) % 24) + 24) % 24;
  const snappedDesiredHour = (Math.round(desiredHour * 4) / 4) % 24;
  const hourStr = formatGameHour(snappedDesiredHour);

  const threadId = uid('chat');
  const firstMsg: CustomerChatMessage = {
    id: uid('cmsg'),
    sender: 'customer',
    text: buildInquiryText(npc, item.name, quantity, initialOfferTotal, hourStr, personality, rng),
    createdAt: now,
    proposedTotal: initialOfferTotal,
    proposedHour: snappedDesiredHour,
  };

  return {
    id: threadId,
    npcId: npc.id,
    npcName: npc.name,
    npcRole: npc.role,
    district: npc.district,
    shirtColor: npc.shirtColor,
    hairColor: npc.hairColor,
    personality,
    itemId: item.id,
    quantity,
    initialOfferTotal,
    currentOfferTotal: initialOfferTotal,
    maxBudgetTotal,
    desiredHour: snappedDesiredHour,
    currentHour: snappedDesiredHour,
    status: 'pending',
    negotiationHint: buildPersonalityHint(personality),
    patienceLeft: maxPatience,
    maxPatience,
    unread: true,
    createdAt: now,
    updatedAt: now,
    messages: [firstMsg],
  };
}

export interface NegotiatePayload {
  action: 'accept' | 'counter' | 'decline';
  proposedTotal?: number;
  proposedHour?: number;
}

export function negotiateCustomerThread(
  state: GameState,
  threadId: string,
  payload: NegotiatePayload,
  now = Date.now()
): {
  ok: boolean;
  next: GameState;
  outcome: 'accepted' | 'counter' | 'failed' | 'declined' | 'invalid';
  feedback: string;
  order?: DynamicOrder;
} {
  const chats = state.customerChats ?? [];
  const idx = chats.findIndex((c) => c.id === threadId);
  if (idx < 0) {
    return { ok: false, next: state, outcome: 'invalid', feedback: 'Nachricht nicht gefunden.' };
  }

  const thread = chats[idx];
  if (thread.status !== 'pending' && thread.status !== 'negotiating') {
    return {
      ok: false,
      next: state,
      outcome: 'invalid',
      feedback: 'Diese Verhandlung wurde bereits abgeschlossen.',
    };
  }

  const npc = NPC_CUSTOMERS.find((n) => n.id === thread.npcId);
  if (!npc) {
    return { ok: false, next: state, outcome: 'invalid', feedback: 'Kunde nicht gefunden.' };
  }

  const replaceThread = (updated: CustomerOrderThread, extraOrders?: DynamicOrder[]): GameState => {
    const nextChats = [...chats];
    nextChats[idx] = updated;
    return {
      ...state,
      customerChats: nextChats,
      orders: extraOrders ?? state.orders,
    };
  };

  if (payload.action === 'decline') {
    const playerMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'player',
      text: 'Tut mir leid, das passt mir aktuell leider nicht.',
      createdAt: now,
    };
    const replyMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'customer',
      text: 'Alles klar, danke für die Rückmeldung. Vielleicht beim nächsten Mal!',
      createdAt: now + 1,
    };
    const updated: CustomerOrderThread = {
      ...thread,
      status: 'rejected',
      unread: false,
      negotiationHint: 'Bestellung von dir abgelehnt',
      updatedAt: now,
      messages: [...thread.messages, playerMsg, replyMsg],
    };
    return {
      ok: true,
      next: replaceThread(updated),
      outcome: 'declined',
      feedback: `Anfrage von ${thread.npcName} abgelehnt.`,
    };
  }

  const createOrderFromThread = (agreedTotal: number, agreedHour: number): DynamicOrder => {
    const slot = getActiveScheduleSlot(npc, agreedHour);
    return {
      id: uid('ord'),
      npcId: npc.id,
      npcName: npc.name,
      district: npc.district,
      itemId: thread.itemId,
      quantity: thread.quantity,
      offerTotal: agreedTotal,
      expiresAtDayTime: 240,
      pickupX: slot.x,
      pickupZ: slot.z,
      desiredHour: thread.desiredHour,
      agreedHour,
      fromChatId: thread.id,
    };
  };

  if (payload.action === 'accept') {
    const agreedTotal = thread.currentOfferTotal;
    const agreedHour = thread.currentHour;
    const newOrder = createOrderFromThread(agreedTotal, agreedHour);
    const playerMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'player',
      text: `Abgemacht! Ich liefere ${thread.quantity}× ${ITEMS[thread.itemId]?.name ?? thread.itemId} für ${agreedTotal} $ bis ${formatGameHour(agreedHour)} Uhr.`,
      createdAt: now,
      proposedTotal: agreedTotal,
      proposedHour: agreedHour,
    };
    const replyMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'customer',
      text: `Perfekt! Auftrag steht (${agreedTotal} $, ${formatGameHour(agreedHour)} Uhr). Treffpunkt in ${DISTRICTS[thread.district].name} ist auf deiner Karte markiert.`,
      createdAt: now + 1,
    };
    const updated: CustomerOrderThread = {
      ...thread,
      status: 'accepted',
      unread: false,
      orderId: newOrder.id,
      negotiationHint: `Angenommen · Übergabe ${formatGameHour(agreedHour)} Uhr für $${agreedTotal}`,
      updatedAt: now,
      messages: [...thread.messages, playerMsg, replyMsg],
    };
    return {
      ok: true,
      next: replaceThread(updated, [...state.orders, newOrder]),
      outcome: 'accepted',
      feedback: `Deal mit ${thread.npcName} vereinbart ($${agreedTotal}, ${formatGameHour(agreedHour)} Uhr)!`,
      order: newOrder,
    };
  }

  // COUNTER-OFFER / NEGOTIATION
  const rawPrice = Number(payload.proposedTotal);
  const proposedTotal = Number.isFinite(rawPrice) ? Math.max(1, Math.round(rawPrice)) : thread.currentOfferTotal;
  const rawHour = payload.proposedHour !== undefined ? Number(payload.proposedHour) : thread.currentHour;
  const proposedHour = Number.isFinite(rawHour)
    ? (Math.round((((rawHour % 24) + 24) % 24) * 4) / 4) % 24
    : thread.currentHour;

  const hourShift = circularHourDiff(proposedHour, thread.desiredHour);
  const playerMsg: CustomerChatMessage = {
    id: uid('cmsg'),
    sender: 'player',
    text:
      proposedHour !== thread.currentHour
        ? `Mein Vorschlag: ${proposedTotal} $ und Übergabe um ${formatGameHour(proposedHour)} Uhr.`
        : `Mein Angebot: ${proposedTotal} $ für die ${thread.quantity} Stück.`,
    createdAt: now,
    proposedTotal,
    proposedHour,
  };

  // Personality-based tolerance for delivery-time shifts
  let freeHourWindow = 2.5;
  let penaltyPerExtraHour = 0.05;
  let maxAllowedShift = 8;

  switch (thread.personality) {
    case 'impatient':
      freeHourWindow = 1.0;
      penaltyPerExtraHour = 0.09;
      maxAllowedShift = 4.5;
      break;
    case 'vip':
      freeHourWindow = 2.0;
      penaltyPerExtraHour = 0.06;
      maxAllowedShift = 6.5;
      break;
    case 'loyal':
      freeHourWindow = 4.0;
      penaltyPerExtraHour = 0.03;
      maxAllowedShift = 11;
      break;
    case 'spender':
      freeHourWindow = 3.5;
      penaltyPerExtraHour = 0.035;
      maxAllowedShift = 10;
      break;
    case 'bargain_hunter':
      freeHourWindow = 3.0;
      penaltyPerExtraHour = 0.04;
      maxAllowedShift = 9;
      break;
  }

  if (hourShift > maxAllowedShift) {
    const replyMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'customer',
      text: `${formatGameHour(proposedHour)} Uhr ist für mich viel zu weit weg von ${formatGameHour(thread.desiredHour)} Uhr. Das klappt leider gar nicht.`,
      createdAt: now + 1,
    };
    const updated: CustomerOrderThread = {
      ...thread,
      status: 'failed',
      patienceLeft: 0,
      unread: false,
      negotiationHint: 'Verhandlung gescheitert (Lieferzeit abgelehnt)',
      updatedAt: now,
      messages: [...thread.messages, playerMsg, replyMsg],
    };
    return {
      ok: true,
      next: replaceThread(updated),
      outcome: 'failed',
      feedback: `${thread.npcName} hat die Lieferzeit abgelehnt.`,
    };
  }

  const timePenalty = Math.min(0.28, Math.max(0, hourShift - freeHourWindow) * penaltyPerExtraHour);
  const charismaRank = state.upgrades?.verhandlung ?? 0;
  const effectiveBudget = Math.max(
    thread.currentOfferTotal,
    Math.round(thread.maxBudgetTotal * (1 - timePenalty) * (1 + charismaRank * 0.025))
  );

  // 1) Player offers equal or lower price than current customer offer with acceptable hour -> Instant accept!
  if (proposedTotal <= thread.currentOfferTotal) {
    const newOrder = createOrderFromThread(proposedTotal, proposedHour);
    const replyMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'customer',
      text:
        proposedTotal < thread.currentOfferTotal
          ? `Ein noch besserer Preis (${proposedTotal} $)! Gebucht für ${formatGameHour(proposedHour)} Uhr.`
          : `Einverstanden! Wir halten ${proposedTotal} $ um ${formatGameHour(proposedHour)} Uhr fest.`,
      createdAt: now + 1,
    };
    const updated: CustomerOrderThread = {
      ...thread,
      status: 'accepted',
      currentOfferTotal: proposedTotal,
      currentHour: proposedHour,
      unread: false,
      orderId: newOrder.id,
      negotiationHint: `Angenommen · $${proposedTotal} um ${formatGameHour(proposedHour)} Uhr`,
      updatedAt: now,
      messages: [...thread.messages, playerMsg, replyMsg],
    };
    return {
      ok: true,
      next: replaceThread(updated, [...state.orders, newOrder]),
      outcome: 'accepted',
      feedback: `${thread.npcName} hat dein Angebot über $${proposedTotal} angenommen!`,
      order: newOrder,
    };
  }

  // 2) Within customer's true budget ceiling
  if (proposedTotal <= effectiveBudget) {
    const headroom = Math.max(1, effectiveBudget - thread.currentOfferTotal);
    const askProgress = (proposedTotal - thread.currentOfferTotal) / headroom;
    const directAcceptThreshold =
      thread.personality === 'spender' || thread.personality === 'loyal'
        ? 0.85
        : thread.personality === 'vip'
          ? 0.78
          : thread.personality === 'bargain_hunter'
            ? 0.45
            : 0.62;

    if (askProgress <= directAcceptThreshold || thread.patienceLeft <= 1) {
      const newOrder = createOrderFromThread(proposedTotal, proposedHour);
      const replyMsg: CustomerChatMessage = {
        id: uid('cmsg'),
        sender: 'customer',
        text: `Okay, bei ${proposedTotal} $ und ${formatGameHour(proposedHour)} Uhr schlage ich ein. Auftrag ist aktiv!`,
        createdAt: now + 1,
      };
      const updated: CustomerOrderThread = {
        ...thread,
        status: 'accepted',
        currentOfferTotal: proposedTotal,
        currentHour: proposedHour,
        unread: false,
        orderId: newOrder.id,
        negotiationHint: `Angenommen · $${proposedTotal} um ${formatGameHour(proposedHour)} Uhr`,
        updatedAt: now,
        messages: [...thread.messages, playerMsg, replyMsg],
      };
      return {
        ok: true,
        next: replaceThread(updated, [...state.orders, newOrder]),
        outcome: 'accepted',
        feedback: `${thread.npcName} akzeptiert ${proposedTotal} $ (${formatGameHour(proposedHour)} Uhr)!`,
        order: newOrder,
      };
    }

    // Customer negotiates a middle ground
    const counterTotal = Math.max(
      thread.currentOfferTotal + 1,
      Math.min(proposedTotal - 1, Math.round(thread.currentOfferTotal + headroom * 0.56))
    );
    const nextPatience = Math.max(1, thread.patienceLeft - 1);
    const replyMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'customer',
      text: `${proposedTotal} $ sind mir ehrlich gesagt etwas hoch. Ich könnte auf ${counterTotal} $ für ${formatGameHour(proposedHour)} Uhr hochgehen — deal?`,
      createdAt: now + 1,
      proposedTotal: counterTotal,
      proposedHour,
    };
    const updated: CustomerOrderThread = {
      ...thread,
      status: 'negotiating',
      currentOfferTotal: counterTotal,
      currentHour: proposedHour,
      patienceLeft: nextPatience,
      unread: false,
      negotiationHint: `Gegenangebot: $${counterTotal} · Noch ${nextPatience} Verhandlungsschritt${nextPatience === 1 ? '' : 'e'}`,
      updatedAt: now,
      messages: [...thread.messages, playerMsg, replyMsg],
    };
    return {
      ok: true,
      next: replaceThread(updated),
      outcome: 'counter',
      feedback: `${thread.npcName} macht ein Gegenangebot: $${counterTotal}.`,
    };
  }

  // 3) Over budget! Fail immediately on absurd prices or depleted patience
  const overRatio = proposedTotal / Math.max(1, effectiveBudget);
  const failThreshold =
    thread.personality === 'bargain_hunter'
      ? 1.2
      : thread.personality === 'impatient'
        ? 1.25
        : 1.38;

  if (overRatio > failThreshold || thread.patienceLeft <= 1) {
    const replyMsg: CustomerChatMessage = {
      id: uid('cmsg'),
      sender: 'customer',
      text: `${proposedTotal} $ sprengt mein Budget komplett. Da kommen wir nicht zusammen — ich suche mir einen anderen Kontakt.`,
      createdAt: now + 1,
    };
    const curLoyalty = state.npcLoyalty?.[npc.id] ?? npc.loyalty;
    const updated: CustomerOrderThread = {
      ...thread,
      status: 'failed',
      patienceLeft: 0,
      unread: false,
      negotiationHint: 'Verhandlung gescheitert (Preis zu hoch)',
      updatedAt: now,
      messages: [...thread.messages, playerMsg, replyMsg],
    };
    const nextState = replaceThread(updated);
    return {
      ok: true,
      next: {
        ...nextState,
        npcLoyalty: {
          ...nextState.npcLoyalty,
          [npc.id]: Math.max(0, curLoyalty - 3),
        },
      },
      outcome: 'failed',
      feedback: `${thread.npcName} hat die Verhandlung abgebrochen!`,
    };
  }

  // Customer warns and gives final counter near their true ceiling
  const nextPatience = thread.patienceLeft - 1;
  const counterStep = Math.max(
    thread.currentOfferTotal + 1,
    Math.min(effectiveBudget, Math.round(thread.currentOfferTotal + (effectiveBudget - thread.currentOfferTotal) * 0.72))
  );
  // Nudge hour back toward desiredHour if impatient
  const counterHour =
    thread.personality === 'impatient' && hourShift > 1.5
      ? thread.desiredHour
      : proposedHour;

  const replyMsg: CustomerChatMessage = {
    id: uid('cmsg'),
    sender: 'customer',
    text: `Das ist mir deutlich zu teuer. Mein äußerster Spielraum liegt bei ${counterTotalText(counterStep)} (${formatGameHour(counterHour)} Uhr). Mehr geht nicht!`,
    createdAt: now + 1,
    proposedTotal: counterStep,
    proposedHour: counterHour,
  };
  const updated: CustomerOrderThread = {
    ...thread,
    status: 'negotiating',
    currentOfferTotal: counterStep,
    currentHour: counterHour,
    patienceLeft: nextPatience,
    unread: false,
    negotiationHint: `Knappes Gegenangebot: $${counterStep} · Letzte Chance (${nextPatience} Versuch)`,
    updatedAt: now,
    messages: [...thread.messages, playerMsg, replyMsg],
  };
  return {
    ok: true,
    next: replaceThread(updated),
    outcome: 'counter',
    feedback: `${thread.npcName} bietet maximal $${counterStep} an.`,
  };
}

function counterTotalText(amount: number): string {
  return `${amount} $`;
}

export function markCustomerThreadsRead(state: GameState, threadId?: string): GameState {
  const chats = state.customerChats ?? [];
  let changed = false;
  const nextChats = chats.map((c) => {
    if ((!threadId || c.id === threadId) && c.unread) {
      changed = true;
      return { ...c, unread: false };
    }
    return c;
  });
  return changed ? { ...state, customerChats: nextChats } : state;
}

/**
 * Atomic order delivery handler used by BOTH Solo & P2P Multiplayer Host.
 * Removes the order first and prevents any duplicate completion or negative backpack.
 */
export function completeOrderDelivery(
  state: GameState,
  orderId: string,
  now = Date.now()
): { ok: boolean; next: GameState; error?: string; order?: DynamicOrder } {
  const ord = state.orders.find((o) => o.id === orderId);
  if (!ord) {
    return { ok: false, next: state, error: 'Auftrag existiert nicht mehr oder wurde bereits geliefert.' };
  }
  if (!isDistrictBusinessUnlocked(state, ord.district)) {
    return {
      ok: false,
      next: state,
      error: `Übergabe in ${DISTRICTS[ord.district].name} noch nicht freigeschaltet.`,
    };
  }
  if ((state.backpack[ord.itemId] ?? 0) < ord.quantity) {
    return {
      ok: false,
      next: state,
      error: `Du benötigst ${ord.quantity}× ${ITEMS[ord.itemId]?.name ?? ord.itemId} im Rucksack.`,
    };
  }

  let next = removeItemFromBackpack(state, ord.itemId, ord.quantity);
  const sealRank = next.upgrades?.verpackung ?? 0;
  const heatGain = Math.max(2, Math.round(8 * (1 - sealRank * 0.15)));
  const newHeat = Math.min(100, next.heat + heatGain);

  const nextChats = (next.customerChats ?? []).map((c) => {
    if (c.id === ord.fromChatId || c.orderId === ord.id) {
      const doneMsg: CustomerChatMessage = {
        id: uid('cmsg'),
        sender: 'system',
        text: `Bestellung erfolgreich übergeben (+$${ord.offerTotal}).`,
        createdAt: now,
      };
      return {
        ...c,
        status: 'completed' as const,
        unread: false,
        updatedAt: now,
        negotiationHint: `Abgeschlossen · +$${ord.offerTotal} kassiert`,
        messages: [...c.messages, doneMsg],
      };
    }
    return c;
  });

  next = {
    ...next,
    cash: next.cash + ord.offerTotal,
    orders: next.orders.filter((o) => o.id !== ord.id),
    customerChats: nextChats,
    heat: newHeat,
    wantedStars: Math.min(5, Math.floor(newHeat / 20)),
    npcLoyalty: {
      ...next.npcLoyalty,
      [ord.npcId]: Math.min(100, (next.npcLoyalty?.[ord.npcId] ?? 30) + 5),
    },
    stats: {
      ...next.stats,
      dealsCompleted: next.stats.dealsCompleted + 1,
      totalCashEarned: next.stats.totalCashEarned + ord.offerTotal,
    },
  };
  next = shiftDistrictInfluence(next, ord.district, 'player', 5 * ord.quantity).next;
  next = awardXp(next, 35 + 25 * ord.quantity).next;

  return { ok: true, next, order: ord };
}

// ==========================================
// PLAYER MARKETPLACE APP (VERKAUFSMARKT)
// ==========================================

export function createMarketListing(
  state: GameState,
  itemId: string,
  quantity: number,
  unitPrice: number,
  now = Date.now()
): { ok: boolean; next: GameState; error?: string; listing?: MarketListing } {
  const item = ITEMS[itemId];
  if (!item || item.category !== 'product') {
    return { ok: false, next: state, error: 'Nur verkaufbare Sorten/Produkte können angeboten werden.' };
  }
  const cleanQty = Math.floor(Number(quantity));
  const cleanPrice = Math.round(Number(unitPrice));
  if (!Number.isFinite(cleanQty) || cleanQty < 1) {
    return { ok: false, next: state, error: 'Menge muss mindestens 1 Stück betragen.' };
  }
  if (!Number.isFinite(cleanPrice) || cleanPrice < 1) {
    return { ok: false, next: state, error: 'Verkaufspreis muss mindestens $1 betragen.' };
  }
  const owned = state.backpack[itemId] ?? 0;
  if (owned < cleanQty) {
    return {
      ok: false,
      next: state,
      error: `Du hast nur ${owned}× ${item.name} im Rucksack.`,
    };
  }

  // Escrow quantity from backpack so items cannot be sold twice
  const nextPackState = removeItemFromBackpack(state, itemId, cleanQty);
  const evalInfo = evaluateListingPriceInterest(itemId, cleanPrice, state);

  const listing: MarketListing = {
    id: uid('mkt'),
    itemId,
    initialQuantity: cleanQty,
    remainingQuantity: cleanQty,
    unitPrice: cleanPrice,
    status: 'active',
    interestLevel: evalInfo.interestLevel,
    interestLabel: evalInfo.interestLabel,
    viewsCount: 0,
    rejectionsCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    next: {
      ...nextPackState,
      marketListings: [listing, ...(state.marketListings ?? [])],
    },
    listing,
  };
}

export function updateMarketListing(
  state: GameState,
  listingId: string,
  nextRemainingQty: number,
  nextUnitPrice: number,
  now = Date.now()
): { ok: boolean; next: GameState; error?: string; listing?: MarketListing } {
  const listings = state.marketListings ?? [];
  const idx = listings.findIndex((l) => l.id === listingId);
  if (idx < 0) {
    return { ok: false, next: state, error: 'Angebot nicht gefunden.' };
  }
  const cur = listings[idx];
  if (cur.status !== 'active' || cur.remainingQuantity <= 0) {
    return { ok: false, next: state, error: 'Nur aktive Angebote können bearbeitet werden.' };
  }

  const cleanQty = Math.floor(Number(nextRemainingQty));
  const cleanPrice = Math.round(Number(nextUnitPrice));
  if (!Number.isFinite(cleanPrice) || cleanPrice < 1) {
    return { ok: false, next: state, error: 'Ungültiger Stückpreis.' };
  }
  if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
    const cancelRes = cancelMarketListing(state, listingId, now);
    return { ...cancelRes };
  }

  const diff = cleanQty - cur.remainingQuantity;
  let nextState = state;
  if (diff > 0) {
    const owned = state.backpack[cur.itemId] ?? 0;
    if (owned < diff) {
      return {
        ok: false,
        next: state,
        error: `Für +${diff} Stück fehlt dir Ware im Rucksack (vorhanden: ${owned}).`,
      };
    }
    nextState = removeItemFromBackpack(state, cur.itemId, diff);
  } else if (diff < 0) {
    const refund = -diff;
    const cap = getBackpackCapacity(state);
    const used = getBackpackCount(state.backpack);
    if (used + refund > cap) {
      return {
        ok: false,
        next: state,
        error: `Rucksack hat nicht genug Platz für ${refund} zurückgegebene Stück (${used}/${cap}).`,
      };
    }
    nextState = {
      ...state,
      backpack: {
        ...state.backpack,
        [cur.itemId]: (state.backpack[cur.itemId] ?? 0) + refund,
      },
    };
  }

  const evalInfo = evaluateListingPriceInterest(cur.itemId, cleanPrice, nextState);
  const soldSoFar = Math.max(0, cur.initialQuantity - cur.remainingQuantity);
  const updated: MarketListing = {
    ...cur,
    initialQuantity: soldSoFar + cleanQty,
    remainingQuantity: cleanQty,
    unitPrice: cleanPrice,
    interestLevel: evalInfo.interestLevel,
    interestLabel: evalInfo.interestLabel,
    updatedAt: now,
  };

  const nextListings = [...listings];
  nextListings[idx] = updated;
  return {
    ok: true,
    next: { ...nextState, marketListings: nextListings },
    listing: updated,
  };
}

export function cancelMarketListing(
  state: GameState,
  listingId: string,
  now = Date.now()
): { ok: boolean; next: GameState; error?: string } {
  const listings = state.marketListings ?? [];
  const idx = listings.findIndex((l) => l.id === listingId);
  if (idx < 0) {
    return { ok: false, next: state, error: 'Angebot nicht gefunden.' };
  }
  const cur = listings[idx];
  if (cur.status !== 'active' || cur.remainingQuantity <= 0) {
    return { ok: false, next: state, error: 'Dieses Angebot ist bereits beendet.' };
  }

  const cap = getBackpackCapacity(state);
  const used = getBackpackCount(state.backpack);
  if (used + cur.remainingQuantity > cap) {
    return {
      ok: false,
      next: state,
      error: `Rucksack ist zu voll (${used}/${cap}) — mache ${cur.remainingQuantity} Plätze frei, um das Angebot zurückzuziehen.`,
    };
  }

  const nextListings = [...listings];
  nextListings[idx] = {
    ...cur,
    remainingQuantity: 0,
    status: 'cancelled',
    updatedAt: now,
  };

  return {
    ok: true,
    next: {
      ...state,
      backpack: {
        ...state.backpack,
        [cur.itemId]: (state.backpack[cur.itemId] ?? 0) + cur.remainingQuantity,
      },
      marketListings: nextListings,
    },
  };
}

export interface MarketTickResult {
  next: GameState;
  salesMade: MarketSaleRecord[];
}

export function simulateMarketplaceTick(
  state: GameState,
  now = Date.now(),
  opts?: { rng?: () => number; forceEvaluate?: boolean; fluctuateDemand?: boolean }
): MarketTickResult {
  const rng = opts?.rng ?? Math.random;
  let next = state;
  if (opts?.fluctuateDemand) {
    next = {
      ...next,
      marketDemand: fluctuateMarketDemand(next.marketDemand, rng),
    };
  }

  const listings = next.marketListings ?? [];
  if (listings.length === 0) {
    return { next, salesMade: [] };
  }

  const unlockedNpcs = NPC_CUSTOMERS.filter((npc) => isDistrictBusinessUnlocked(next, npc.district));
  const npcPool = unlockedNpcs.length > 0 ? unlockedNpcs : NPC_CUSTOMERS.slice(0, 4);
  const salesMade: MarketSaleRecord[] = [];
  let changed = false;

  const updatedListings = listings.map((listing) => {
    if (listing.status !== 'active' || listing.remainingQuantity <= 0) {
      return listing;
    }

    const evalInfo = evaluateListingPriceInterest(listing.itemId, listing.unitPrice, next);
    let currentListing = listing;

    // Refresh interest indicator if demand shifted
    if (
      evalInfo.interestLevel !== listing.interestLevel ||
      evalInfo.interestLabel !== listing.interestLabel
    ) {
      currentListing = {
        ...currentListing,
        interestLevel: evalInfo.interestLevel,
        interestLabel: evalInfo.interestLabel,
      };
      changed = true;
    }

    // Only inspect some listings per tick so sales happen dynamically over time
    if (!opts?.forceEvaluate && rng() > 0.24) {
      return currentListing;
    }

    // Pick a customer interested in buying on the market
    const preferredBuyers = npcPool.filter(
      (n) => n.preferredItemId === listing.itemId || n.secondaryItemId === listing.itemId
    );
    const buyer =
      preferredBuyers.length > 0 && rng() < 0.55
        ? preferredBuyers[Math.floor(rng() * preferredBuyers.length)]
        : npcPool[Math.floor(rng() * npcPool.length)];

    const buyerPriceLimit = evalInfo.fairPrice * buyer.budgetMultiplier * 1.12;
    changed = true;

    if (listing.unitPrice > buyerPriceLimit || evalInfo.interestLevel === 'zu_teuer') {
      return {
        ...currentListing,
        viewsCount: currentListing.viewsCount + 1,
        rejectionsCount: currentListing.rejectionsCount + 1,
        lastInterestAt: now,
        updatedAt: now,
      };
    }

    // Customer considers buying based on price fairness & demand
    if (rng() > evalInfo.buyProbability) {
      return {
        ...currentListing,
        viewsCount: currentListing.viewsCount + 1,
        lastInterestAt: now,
        updatedAt: now,
      };
    }

    const maxWant = listing.unitPrice <= evalInfo.fairPrice ? 3 : 2;
    const quantitySold = Math.max(1, Math.min(currentListing.remainingQuantity, 1 + Math.floor(rng() * maxWant)));
    const totalEarned = quantitySold * currentListing.unitPrice;
    const nextRemaining = currentListing.remainingQuantity - quantitySold;

    const sale: MarketSaleRecord = {
      id: uid('sale'),
      listingId: currentListing.id,
      itemId: currentListing.itemId,
      quantitySold,
      unitPrice: currentListing.unitPrice,
      totalEarned,
      buyerNpcId: buyer.id,
      buyerName: buyer.name,
      soldAt: now,
    };
    salesMade.push(sale);

    return {
      ...currentListing,
      remainingQuantity: nextRemaining,
      status: nextRemaining === 0 ? ('sold_out' as const) : ('active' as const),
      viewsCount: currentListing.viewsCount + 1,
      lastInterestAt: now,
      updatedAt: now,
    };
  });

  if (!changed && salesMade.length === 0) {
    return { next, salesMade: [] };
  }

  let totalCashGain = 0;
  let totalXpGain = 0;
  for (const s of salesMade) {
    totalCashGain += s.totalEarned;
    totalXpGain += 12 * s.quantitySold;
  }

  next = {
    ...next,
    cash: next.cash + totalCashGain,
    marketListings: updatedListings,
    marketSales: [...salesMade, ...(next.marketSales ?? [])].slice(0, 60),
    stats: {
      ...next.stats,
      dealsCompleted: next.stats.dealsCompleted + salesMade.length,
      totalCashEarned: next.stats.totalCashEarned + totalCashGain,
    },
  };

  if (totalXpGain > 0) {
    next = awardXp(next, totalXpGain).next;
  }

  return { next, salesMade };
}
