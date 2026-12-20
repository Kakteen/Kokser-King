import React, { useMemo, useState } from 'react';
import {
  X,
  DollarSign,
  Package,
  Factory,
  ShieldAlert,
  ArrowRightLeft,
  Crown,
  Skull,
  Lock,
  Compass,
  CheckCircle2,
  Swords,
  Sprout,
  Clock,
  Sparkles,
} from 'lucide-react';
import { SEED_GROW_CONFIG, isIllegalDealerSeed } from '../game/housesData';
import {
  BENZIE_STORY_CHAPTERS,
  CARTEL_NPCS,
  DISTRICTS,
  DISTRICT_QUESTS,
  ITEMS,
  NPC_CUSTOMERS,
  PROPERTIES,
  RECIPES,
  SUPPLIERS,
  getBackpackCapacity,
  getBackpackCount,
  getBenzieRankTitle,
} from '../game/gameData';
import {
  computeDealAcceptance,
  computeStreetFairPrice,
  getDistrictNoInfluenceMessage,
  getDistrictProgressInfo,
  getStoryChapterProgress,
  isDistrictBusinessUnlocked,
} from '../game/gameLogic';
import { DistrictId, GameState, InteractionTarget } from '../game/types';

interface InteractionModalProps {
  target: InteractionTarget;
  state: GameState;
  onClose: () => void;
  onExecuteDeal: (npcId: string, itemId: string, qty: number, totalOffer: number) => void;
  onBuyWholesale: (itemId: string, qty: number, surcharge: number, supplierId?: string) => void;
  onBuyProperty: (propertyId: string) => void;
  onStartCraft: (propertyId: string, recipeId: string) => void;
  onTransferItem: (propertyId: string, itemId: string, qty: number, toStorage: boolean) => void;
  onHireStaff: (propertyId: string, role: 'dealer' | 'chemist') => void;
  onLaunderCash: (propertyId: string, amount: number) => void;
  onAtmTransfer: (amount: number, toBank: boolean) => void;
  onDeliverOrder: (orderId: string) => void;
  onCartelAction: (npcId: string, action: 'talk' | 'tribute' | 'deliver_pack') => void;
  onStartDistrictQuest: (districtId: DistrictId) => void;
  onDefeatDistrictBenzie: (districtId: DistrictId) => void;
}

export const InteractionModal: React.FC<InteractionModalProps> = ({
  target,
  state,
  onClose,
  onExecuteDeal,
  onBuyWholesale,
  onBuyProperty,
  onStartCraft,
  onTransferItem,
  onHireStaff,
  onLaunderCash,
  onAtmTransfer,
  onDeliverOrder,
  onCartelAction,
  onStartDistrictQuest,
  onDefeatDistrictBenzie,
}) => {
  const backpackUsed = getBackpackCount(state.backpack);
  const backpackCap = getBackpackCapacity(state);

  // Deal state
  const npc = useMemo(() => NPC_CUSTOMERS.find((n) => n.id === target.id), [target.id]);
  const carriedProducts = useMemo(
    () =>
      Object.entries(state.backpack)
        .filter(([id, qty]) => qty > 0 && ITEMS[id]?.category === 'product')
        .map(([id, qty]) => ({ item: ITEMS[id], qty })),
    [state.backpack]
  );

  const defaultDealItem = useMemo(() => {
    if (!npc) return carriedProducts[0]?.item.id ?? '';
    const pref = carriedProducts.find((c) => c.item.id === npc.preferredItemId);
    return pref?.item.id ?? carriedProducts[0]?.item.id ?? '';
  }, [npc, carriedProducts]);

  const [selectedItemId, setSelectedItemId] = useState<string>(defaultDealItem);
  const [dealQty, setDealQty] = useState<number>(1);
  const activeItemId = carriedProducts.some((c) => c.item.id === selectedItemId)
    ? selectedItemId
    : defaultDealItem;
  const maxAvailable = activeItemId ? state.backpack[activeItemId] ?? 0 : 0;
  const clampedQty = Math.min(Math.max(1, dealQty), Math.max(1, maxAvailable));

  const fairUnitPrice = useMemo(() => {
    if (!npc || !activeItemId) return 60;
    return computeStreetFairPrice(activeItemId, npc, state);
  }, [npc, activeItemId, state]);

  const [askPerUnit, setAskPerUnit] = useState<number>(fairUnitPrice);
  const effectiveAsk = askPerUnit > 0 ? askPerUnit : fairUnitPrice;
  const acceptanceChance = useMemo(() => {
    if (!npc || !activeItemId) return 0;
    return computeDealAcceptance(activeItemId, effectiveAsk, npc, state);
  }, [npc, activeItemId, effectiveAsk, state]);

  // ATM / Laundering amounts
  const [atmAmount, setAtmAmount] = useState<number>(Math.min(200, Math.max(50, state.cash)));
  const [launderAmount, setLaunderAmount] = useState<number>(250);

  // Property lookup
  const property = useMemo(() => PROPERTIES.find((p) => p.id === target.id), [target.id]);
  const ownedState = property ? state.properties[property.id] : undefined;

  // Supplier lookup
  const supplier = useMemo(() => SUPPLIERS.find((s) => s.id === target.id), [target.id]);
  const [supplierTab, setSupplierTab] = useState<'seeds' | 'supplies'>('seeds');
  const supplierSeedIds = useMemo(
    () => (supplier ? supplier.itemIds.filter((id) => isIllegalDealerSeed(id)) : []),
    [supplier]
  );
  const supplierSupplyIds = useMemo(
    () => (supplier ? supplier.itemIds.filter((id) => !isIllegalDealerSeed(id) && ITEMS[id]?.category !== 'product') : []),
    [supplier]
  );

  // Order lookup
  const order = useMemo(() => state.orders.find((o) => o.id === target.id), [state.orders, target.id]);

  // Benzie Cartel NPC lookup
  const cartelNpc = useMemo(() => CARTEL_NPCS.find((c) => c.id === target.id), [target.id]);
  const activeChapter = useMemo(
    () => BENZIE_STORY_CHAPTERS.find((c) => c.chapter === state.benzieStoryChapter),
    [state.benzieStoryChapter]
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-xl rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-zinc-100">
              {target.label}
            </h2>
            <p className="text-xs text-zinc-400">{target.sublabel}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-white"
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[72vh] overflow-y-auto p-5 space-y-4">
          {/* 1. NPC STREET DEAL */}
          {target.kind === 'npc' && npc && (
            <div className="space-y-4">
              {!isDistrictBusinessUnlocked(state, npc.district) ? (
                <div className="rounded-lg border border-amber-700/70 bg-amber-950/35 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>Dealen in {DISTRICTS[npc.district].name} noch gesperrt</span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-200">
                    {getDistrictNoInfluenceMessage(npc.district)}
                  </p>
                  <div className="rounded border border-zinc-800 bg-zinc-900/90 p-3 text-xs text-zinc-300 space-y-1">
                    <div>
                      <span className="text-zinc-400">Benzies-Fraktion:</span>{' '}
                      <strong className="text-red-300">
                        {DISTRICT_QUESTS[npc.district].benzieFactionName}
                      </strong>
                    </div>
                    <div>
                      <span className="text-zinc-400">Status:</span>{' '}
                      <strong className="text-amber-300">
                        {getDistrictProgressInfo(state, npc.district).statusLabel}
                      </strong>
                    </div>
                  </div>
                  {!getDistrictProgressInfo(state, npc.district).questStarted && (
                    <button
                      onClick={() => onStartDistrictQuest(npc.district)}
                      className="flex w-full items-center justify-center gap-2 rounded bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      <Compass className="h-4 w-4" />
                      Gebietsquest „{DISTRICT_QUESTS[npc.district].questTitle}“ starten
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs">
                    <div>
                      <span className="text-zinc-400">Vorliebe:</span>{' '}
                      <span className="font-semibold text-emerald-400">
                        {ITEMS[npc.preferredItemId]?.name}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-400">Vertrauen:</span>{' '}
                      <span className="font-mono-num font-semibold text-amber-400">
                        {state.npcLoyalty[npc.id] ?? npc.loyalty}%
                      </span>
                    </div>
                  </div>

                  {carriedProducts.length === 0 ? (
                    <div className="rounded border border-zinc-800 bg-zinc-900/70 p-4 text-sm text-zinc-300">
                      Du hast aktuell keine verkaufsfertige Ware im Rucksack. Kaufe Rohstoffe beim
                      Lieferanten und verarbeite sie an der Werkbank deiner Hafen-Garage.
                    </div>
                  ) : (
                <>
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-zinc-400">
                      Produkt aus Rucksack wählen
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {carriedProducts.map(({ item, qty }) => (
                        <button
                          key={item.id}
                          onClick={() => {
                            setSelectedItemId(item.id);
                            setAskPerUnit(computeStreetFairPrice(item.id, npc, state));
                          }}
                          className={`flex items-center justify-between rounded border px-3 py-2 text-left text-xs transition-colors ${
                            activeItemId === item.id
                              ? 'border-emerald-500 bg-emerald-950/50 text-white'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <span className="font-medium truncate">{item.name}</span>
                          <span className="font-mono-num text-zinc-400">{qty}x</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                      <div className="text-xs text-zinc-400 mb-1.5">Menge (max. {maxAvailable})</div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setDealQty(Math.max(1, clampedQty - 1))}
                          className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-sm hover:bg-zinc-700"
                        >
                          -
                        </button>
                        <span className="font-mono-num flex-1 text-center text-sm font-bold">
                          {clampedQty}
                        </span>
                        <button
                          onClick={() => setDealQty(Math.min(maxAvailable, clampedQty + 1))}
                          className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-sm hover:bg-zinc-700"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                      <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                        <span>Stückpreis</span>
                        <span className="font-mono-num text-zinc-300">Richtwert ${fairUnitPrice}</span>
                      </div>
                      <input
                        type="range"
                        min={Math.max(15, Math.round(fairUnitPrice * 0.65))}
                        max={Math.round(fairUnitPrice * 1.55)}
                        value={effectiveAsk}
                        onChange={(e) => setAskPerUnit(Number(e.target.value))}
                        className="w-full accent-emerald-500"
                      />
                      <div className="font-mono-num mt-1 text-right text-sm font-bold text-emerald-400">
                        ${effectiveAsk} / Stk.
                      </div>
                    </div>
                  </div>

                  <div className="rounded border border-zinc-800 bg-zinc-900 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">Erfolgschance</span>
                      <span
                        className={`font-mono-num font-bold ${
                          acceptanceChance >= 75
                            ? 'text-emerald-400'
                            : acceptanceChance >= 45
                              ? 'text-amber-400'
                              : 'text-red-400'
                        }`}
                      >
                        {acceptanceChance}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-zinc-800">
                      <div
                        className={`h-full ${
                          acceptanceChance >= 75
                            ? 'bg-emerald-500'
                            : acceptanceChance >= 45
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${acceptanceChance}%` }}
                      />
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      onExecuteDeal(npc.id, activeItemId, clampedQty, effectiveAsk * clampedQty)
                    }
                    className="flex w-full items-center justify-center gap-2 rounded bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
                  >
                    <DollarSign className="h-4 w-4" />
                    Angebot über ${(effectiveAsk * clampedQty).toLocaleString('de-DE')} machen
                  </button>
                </>
              )}
                </>
              )}
            </div>
          )}

          {/* 2. SUPPLIER WHOLESALE */}
          {target.kind === 'supplier' && supplier && (
            <div className="space-y-3">
              {!isDistrictBusinessUnlocked(state, supplier.district) ? (
                <div className="rounded-lg border border-amber-700/70 bg-amber-950/35 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>Lokaler Lieferant in {DISTRICTS[supplier.district].name} gesperrt</span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-200">
                    {getDistrictNoInfluenceMessage(supplier.district)}
                  </p>
                  {!getDistrictProgressInfo(state, supplier.district).questStarted && (
                    <button
                      onClick={() => onStartDistrictQuest(supplier.district)}
                      className="flex w-full items-center justify-center gap-2 rounded bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      <Compass className="h-4 w-4" />
                      Gebietsquest „{DISTRICT_QUESTS[supplier.district].questTitle}“ starten
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Bargeld: <strong className="font-mono-num text-emerald-400">${state.cash.toLocaleString('de-DE')}</strong></span>
                    <span>Rucksack: <strong className="font-mono-num text-zinc-200">{backpackUsed} / {backpackCap}</strong></span>
                  </div>

                  {/* Dedicated Tabs: Illegale Samen vs. Rohstoffe */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSupplierTab('seeds')}
                      className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                        supplierTab === 'seeds'
                          ? 'border-emerald-500 bg-emerald-600/20 text-emerald-200'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800'
                      }`}
                    >
                      <Sprout className="h-3.5 w-3.5" />
                      Illegale Samen ({supplierSeedIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupplierTab('supplies')}
                      className={`flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                        supplierTab === 'supplies'
                          ? 'border-amber-500 bg-amber-600/20 text-amber-200'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800'
                      }`}
                    >
                      <Package className="h-3.5 w-3.5" />
                      Rohstoffe & Zusätze ({supplierSupplyIds.length})
                    </button>
                  </div>

                  {supplierTab === 'seeds' ? (
                    <div className="space-y-2.5">
                      <div className="rounded border border-emerald-700/50 bg-emerald-950/30 px-3 py-2 text-[11px] text-emerald-200">
                        Samen gibt es <strong>nur hier beim illegalen Händler</strong>. Kaufe Topf &amp; Erde im Gartenshop, pflanze in deiner Wohnung an und ernte nach fester Wachstumsdauer (<strong>10 Min.</strong> normal / <strong>15 Min.</strong> selten).
                      </div>
                      {supplierSeedIds.map((itemId) => {
                        const item = ITEMS[itemId];
                        const cfg = SEED_GROW_CONFIG[itemId];
                        if (!item || !cfg) return null;
                        const locked = state.level < item.minLevel;
                        const canAfford1 = state.cash >= item.buyPrice && backpackUsed < backpackCap;
                        const canAfford5 = state.cash >= item.buyPrice * 5 && backpackUsed + 5 <= backpackCap;
                        const durMin = Math.round(cfg.baseGrowSec / 60);
                        const fruitValStr = cfg.fruitUnitPrice.toLocaleString('de-DE', {
                          minimumFractionDigits: Number.isInteger(cfg.fruitUnitPrice) ? 0 : 2,
                          maximumFractionDigits: 2,
                        });
                        return (
                          <div
                            key={itemId}
                            className="flex flex-col gap-2.5 rounded-lg border border-zinc-800 bg-zinc-900 p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <div
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 shadow-inner"
                                style={{ backgroundColor: `${cfg.color}28`, color: cfg.color }}
                              >
                                {cfg.baseGrowSec === 900 ? (
                                  <Sparkles className="h-5 w-5" />
                                ) : (
                                  <Sprout className="h-5 w-5" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-bold text-white">{item.name}</span>
                                  <span
                                    className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                                    style={{ borderColor: `${cfg.color}80`, color: cfg.color }}
                                  >
                                    {cfg.rarity}
                                  </span>
                                  {locked && (
                                    <span className="text-[11px] font-semibold text-amber-400">
                                      Ab Level {item.minLevel}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-zinc-300">
                                  Pflanze: <strong>{cfg.plantSpecies}</strong> · Frucht:{' '}
                                  <strong className="text-emerald-300">{cfg.fruitName}</strong> (${fruitValStr}/Stk. = 25%)
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                                  <span className="flex items-center gap-1 font-semibold text-amber-300">
                                    <Clock className="h-3 w-3" />
                                    Exakt {durMin} Min.
                                  </span>
                                  <span>Ertrag: {cfg.baseYieldQty} Früchte</span>
                                  <span className="font-mono-num font-bold text-emerald-400">
                                    ${item.buyPrice} / Samen
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                disabled={locked || !canAfford1}
                                onClick={() => onBuyWholesale(itemId, 1, 0, supplier.id)}
                                className="min-h-[38px] rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-40"
                              >
                                +1
                              </button>
                              <button
                                disabled={locked || !canAfford5}
                                onClick={() => onBuyWholesale(itemId, 5, 0, supplier.id)}
                                className="min-h-[38px] rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                              >
                                +5
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {supplierSupplyIds.map((itemId) => {
                        const item = ITEMS[itemId];
                        if (!item) return null;
                        const locked = state.level < item.minLevel;
                        const canAfford1 = state.cash >= item.buyPrice && backpackUsed < backpackCap;
                        const canAfford5 = state.cash >= item.buyPrice * 5 && backpackUsed + 5 <= backpackCap;
                        return (
                          <div
                            key={itemId}
                            className="flex items-center justify-between gap-3 rounded border border-zinc-800 bg-zinc-900 p-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-zinc-100">{item.name}</span>
                                {locked && (
                                  <span className="text-xs text-amber-400">Ab Level {item.minLevel}</span>
                                )}
                              </div>
                              <p className="text-xs text-zinc-400">{item.description}</p>
                              <div className="font-mono-num mt-1 text-xs text-emerald-400">
                                ${item.buyPrice} / Stück
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                disabled={locked || !canAfford1}
                                onClick={() => onBuyWholesale(itemId, 1, 0, supplier.id)}
                                className="min-h-[38px] rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-40"
                              >
                                +1
                              </button>
                              <button
                                disabled={locked || !canAfford5}
                                onClick={() => onBuyWholesale(itemId, 5, 0, supplier.id)}
                                className="min-h-[38px] rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40"
                              >
                                +5
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 3. PROPERTY DOOR (BUY OR MANAGE) */}
          {target.kind === 'property' && property && ownedState && (
            <div className="space-y-4">
              {!ownedState.owned ? (
                <div className="space-y-4">
                  <p className="text-sm text-zinc-300">{property.description}</p>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                      <div className="text-zinc-400">Kaufpreis (Bankkonto)</div>
                      <div className="font-mono-num mt-0.5 text-base font-bold text-amber-400">
                        ${property.price.toLocaleString('de-DE')}
                      </div>
                    </div>
                    <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                      <div className="text-zinc-400">Tagesumsatz / Geldwäsche</div>
                      <div className="font-mono-num mt-0.5 text-base font-bold text-emerald-400">
                        +${property.dailyIncome} / ${property.dailyLaunderCap}
                      </div>
                    </div>
                    <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                      <div className="text-zinc-400">Lager & Werkbänke</div>
                      <div className="font-mono-num mt-0.5 text-sm font-semibold text-zinc-100">
                        {property.storageCapacity} Plätze · {property.workbenches} Bänke
                      </div>
                    </div>
                    <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                      <div className="text-zinc-400">Dein Bankkonto</div>
                      <div className="font-mono-num mt-0.5 text-sm font-semibold text-zinc-100">
                        ${state.bank.toLocaleString('de-DE')} (Lvl {state.level}/{property.minLevel})
                      </div>
                    </div>
                  </div>
                  {!isDistrictBusinessUnlocked(state, property.district) ? (
                    <div className="rounded-lg border border-amber-700/70 bg-amber-950/35 p-3.5 space-y-2 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Erkundung möglich · Kauf in {DISTRICTS[property.district].name} gesperrt</span>
                      </div>
                      <p className="text-zinc-200">{getDistrictNoInfluenceMessage(property.district)}</p>
                      {!getDistrictProgressInfo(state, property.district).questStarted && (
                        <button
                          onClick={() => onStartDistrictQuest(property.district)}
                          className="flex w-full items-center justify-center gap-1.5 rounded bg-amber-600 px-3 py-2 font-semibold text-white hover:bg-amber-500"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          Gebietsquest starten
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      disabled={state.bank < property.price || state.level < property.minLevel}
                      onClick={() => onBuyProperty(property.id)}
                      className="w-full rounded bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      {state.level < property.minLevel
                        ? `Benötigt Level ${property.minLevel}`
                        : state.bank < property.price
                          ? 'Nicht genug Guthaben auf Bankkonto (am ATM einzahlen)'
                          : `Geschäft für $${property.price.toLocaleString('de-DE')} kaufen`}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Workbench Production */}
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                      <Factory className="h-3.5 w-3.5 text-emerald-400" />
                      Werkbank & Verarbeitung ({state.activeBatches.filter((b) => b.propertyId === property.id).length}/{property.workbenches} aktiv)
                    </h3>
                    <div className="space-y-2">
                      {RECIPES.map((rec) => {
                        const hasIn1 = (state.backpack[rec.inputItemId] ?? 0) >= rec.inputQty;
                        const hasIn2 =
                          !rec.secondaryItemId ||
                          (state.backpack[rec.secondaryItemId] ?? 0) >= (rec.secondaryQty ?? 1);
                        const activeCount = state.activeBatches.filter(
                          (b) => b.propertyId === property.id
                        ).length;
                        const locked = state.level < rec.minLevel;
                        const canStart =
                          !locked && hasIn1 && hasIn2 && activeCount < property.workbenches;
                        return (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-zinc-100">{rec.name}</div>
                              <div className="text-zinc-400">
                                {rec.inputQty}x {ITEMS[rec.inputItemId]?.name}
                                {rec.secondaryItemId
                                  ? ` + ${rec.secondaryQty}x ${ITEMS[rec.secondaryItemId]?.name}`
                                  : ''}{' '}
                                → <span className="text-emerald-400">{rec.outputQty}x {ITEMS[rec.outputItemId]?.name}</span>
                              </div>
                            </div>
                            <button
                              disabled={!canStart}
                              onClick={() => onStartCraft(property.id, rec.id)}
                              className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                            >
                              {locked ? `Lvl ${rec.minLevel}` : 'Starten'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cash Laundering */}
                  <div className="rounded border border-zinc-800 bg-zinc-900 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-200">Geldwäsche (Bargeld → Bankkonto)</span>
                      <span className="font-mono-num text-zinc-400">
                        Heute: ${ownedState.launderedToday} / ${property.dailyLaunderCap}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={50}
                        step={50}
                        max={Math.min(state.cash, property.dailyLaunderCap - ownedState.launderedToday)}
                        value={launderAmount}
                        onChange={(e) => setLaunderAmount(Math.max(0, Number(e.target.value)))}
                        className="font-mono-num w-28 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                      />
                      <button
                        disabled={
                          launderAmount <= 0 ||
                          state.cash < launderAmount ||
                          ownedState.launderedToday + launderAmount > property.dailyLaunderCap
                        }
                        onClick={() => onLaunderCash(property.id, launderAmount)}
                        className="flex-1 rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40"
                      >
                        Waschen (5% Gebühr)
                      </button>
                    </div>
                  </div>

                  {/* Warehouse Transfer */}
                  <div className="rounded border border-zinc-800 bg-zinc-900 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-zinc-200">
                        <Package className="h-3.5 w-3.5 text-sky-400" />
                        Lager-Transfer
                      </span>
                      <span className="font-mono-num text-zinc-400">
                        Rucksack {backpackUsed}/{backpackCap}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {Object.keys(ITEMS).map((id) => {
                        const inPack = state.backpack[id] ?? 0;
                        const inStore = ownedState.storedItems[id] ?? 0;
                        if (inPack === 0 && inStore === 0) return null;
                        return (
                          <div
                            key={id}
                            className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5"
                          >
                            <span className="truncate text-zinc-300">
                              {ITEMS[id]?.name ?? id} ({inPack}/{inStore})
                            </span>
                            <div className="flex gap-1">
                              <button
                                disabled={inPack <= 0}
                                onClick={() => onTransferItem(property.id, id, 1, true)}
                                className="rounded bg-zinc-800 px-1.5 py-0.5 hover:bg-zinc-700 disabled:opacity-30"
                                title="Einlagern"
                              >
                                →
                              </button>
                              <button
                                disabled={inStore <= 0 || backpackUsed >= backpackCap}
                                onClick={() => onTransferItem(property.id, id, 1, false)}
                                className="rounded bg-zinc-800 px-1.5 py-0.5 hover:bg-zinc-700 disabled:opacity-30"
                                title="Entnehmen"
                              >
                                ←
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Staff Hiring */}
                  <div className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 p-3 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-200">
                        Personal ({ownedState.staffDealers + ownedState.staffChemists}/{property.maxStaff})
                      </div>
                      <div className="text-zinc-400">
                        Dealer: {ownedState.staffDealers} · Chemiker: {ownedState.staffChemists}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        disabled={
                          state.bank < 650 ||
                          ownedState.staffDealers + ownedState.staffChemists >= property.maxStaff
                        }
                        onClick={() => onHireStaff(property.id, 'dealer')}
                        className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 font-medium hover:bg-zinc-700 disabled:opacity-40"
                      >
                        +Dealer ($650)
                      </button>
                      <button
                        disabled={
                          state.bank < 850 ||
                          ownedState.staffDealers + ownedState.staffChemists >= property.maxStaff
                        }
                        onClick={() => onHireStaff(property.id, 'chemist')}
                        className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 font-medium hover:bg-zinc-700 disabled:opacity-40"
                      >
                        +Chemiker ($850)
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. ATM BANKING */}
          {target.kind === 'atm' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                  <div className="text-zinc-400">Bargeld</div>
                  <div className="font-mono-num text-lg font-bold text-emerald-400">
                    ${state.cash.toLocaleString('de-DE')}
                  </div>
                </div>
                <div className="rounded border border-zinc-800 bg-zinc-900 p-3">
                  <div className="text-zinc-400">Bankkonto</div>
                  <div className="font-mono-num text-lg font-bold text-sky-400">
                    ${state.bank.toLocaleString('de-DE')}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={atmAmount}
                  onChange={(e) => setAtmAmount(Math.max(0, Number(e.target.value)))}
                  className="font-mono-num flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
                <button
                  disabled={atmAmount <= 0 || state.cash < atmAmount}
                  onClick={() => onAtmTransfer(atmAmount, true)}
                  className="flex items-center gap-1.5 rounded bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Einzahlen (10% Steuer)
                </button>
                <button
                  disabled={atmAmount <= 0 || state.bank < atmAmount}
                  onClick={() => onAtmTransfer(atmAmount, false)}
                  className="rounded border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-40"
                >
                  Abheben
                </button>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                Tipp: Eigene Tarn-Geschäfte waschen Bargeld mit nur 5% Verlust aufs Konto.
              </p>
            </div>
          )}

          {/* 5. ORDER DROP-OFF */}
          {target.kind === 'order_drop' && order && (
            <div className="space-y-4">
              {!isDistrictBusinessUnlocked(state, order.district) ? (
                <div className="rounded-lg border border-amber-700/70 bg-amber-950/35 p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <Lock className="h-4 w-4" />
                    <span>Übergabe in {DISTRICTS[order.district].name} gesperrt</span>
                  </div>
                  <p className="text-zinc-200">{getDistrictNoInfluenceMessage(order.district)}</p>
                </div>
              ) : (
                <>
                  <div className="rounded border border-zinc-800 bg-zinc-900 p-4 text-sm">
                    <p className="text-zinc-200">
                      <strong>{order.npcName}</strong> wartet auf{' '}
                      <strong className="text-emerald-400">
                        {order.quantity}x {ITEMS[order.itemId]?.name}
                      </strong>
                      .
                    </p>
                    <div className="font-mono-num mt-2 text-base font-bold text-amber-400">
                      Belohnung: ${order.offerTotal.toLocaleString('de-DE')}
                    </div>
                    {(order.agreedHour ?? order.desiredHour) !== undefined && (
                      <div className="font-mono-num mt-1 text-xs text-sky-300">
                        Vereinbarte Lieferzeit:{' '}
                        {`${String(Math.floor(((order.agreedHour ?? order.desiredHour ?? 18) % 24 + 24) % 24)).padStart(2, '0')}:${String(Math.round(((((order.agreedHour ?? order.desiredHour ?? 18) % 1) + 1) % 1) * 60) % 60).padStart(2, '0')}`}{' '}
                        Uhr
                      </div>
                    )}
                    <div className="mt-1 text-xs text-zinc-400">
                      Im Rucksack: {state.backpack[order.itemId] ?? 0}x
                    </div>
                  </div>
                  <button
                    disabled={(state.backpack[order.itemId] ?? 0) < order.quantity}
                    onClick={() => onDeliverOrder(order.id)}
                    className="w-full rounded bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    {(state.backpack[order.itemId] ?? 0) < order.quantity
                      ? 'Nicht genügend Ware im Rucksack'
                      : 'Lieferung übergeben & kassieren'}
                  </button>
                </>
              )}
            </div>
          )}

          {/* 6. BENZIE CARTEL NPC DIALOG, DISTRICT QUEST & BOSS FIGHT */}
          {target.kind === 'cartel_npc' && cartelNpc && (() => {
            const dqInfo = getDistrictProgressInfo(state, cartelNpc.district);
            return (
              <div className="space-y-4">
                <div className="rounded-lg border border-red-800/70 bg-gradient-to-br from-red-950/60 to-zinc-900 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-amber-300">
                      {cartelNpc.isBoss ? (
                        <Crown className="h-4 w-4 text-amber-400" />
                      ) : (
                        <Skull className="h-4 w-4 text-red-400" />
                      )}
                      {dqInfo.questDef.benzieFactionName} · {getBenzieRankTitle(state.benzieRep)}
                    </span>
                    <span className="font-mono-num font-bold text-red-300">
                      Ruf: {state.benzieRep >= 0 ? `+${state.benzieRep}` : state.benzieRep} / 100
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-200">„{cartelNpc.dialogIntro}“</p>
                </div>

                {/* District Quest & Benzie Boss Takeover */}
                <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3.5 text-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">
                      Gebietsquest ({DISTRICTS[cartelNpc.district].name}): {dqInfo.questDef.questTitle}
                    </span>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                        dqInfo.unlocked
                          ? 'bg-emerald-600/20 text-emerald-300'
                          : dqInfo.status === 'boss_ready'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-red-950 text-red-300'
                      }`}
                    >
                      {dqInfo.shortBadge}
                    </span>
                  </div>
                  <p className="text-zinc-300">{dqInfo.questDef.questDescription}</p>
                  <div className="space-y-1 text-[11px] text-zinc-400">
                    <div className="flex items-center justify-between">
                      <span>1. Gebiet besucht</span>
                      <span className={dqInfo.visited ? 'text-emerald-400 font-semibold' : 'text-zinc-500'}>
                        {dqInfo.visited ? 'Erledigt ✓' : 'Offen'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>2. {dqInfo.questDef.taskLabel}</span>
                      <span
                        className={`font-mono-num ${
                          dqInfo.taskCurrent >= dqInfo.taskTarget ? 'text-emerald-400 font-semibold' : 'text-amber-300'
                        }`}
                      >
                        {Math.min(dqInfo.taskCurrent, dqInfo.taskTarget).toLocaleString('de-DE')}/
                        {dqInfo.taskTarget.toLocaleString('de-DE')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>3. Mindest-Level {dqInfo.questDef.bossMinLevel}</span>
                      <span className={state.level >= dqInfo.questDef.bossMinLevel ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
                        Lvl {state.level}/{dqInfo.questDef.bossMinLevel}
                      </span>
                    </div>
                  </div>

                  {dqInfo.unlocked ? (
                    <div className="flex items-center gap-2 rounded bg-emerald-950/50 border border-emerald-700/60 px-3 py-2 text-emerald-300 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Benzies in {DISTRICTS[cartelNpc.district].name} besiegt — Handel & Geschäfte frei!</span>
                    </div>
                  ) : !dqInfo.questStarted ? (
                    <button
                      onClick={() => onStartDistrictQuest(cartelNpc.district)}
                      className="flex w-full items-center justify-center gap-2 rounded bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      <Compass className="h-4 w-4" />
                      Gebietsquest „{dqInfo.questDef.questTitle}“ starten
                    </button>
                  ) : (
                    <button
                      disabled={!dqInfo.canChallengeBoss}
                      onClick={() => onDefeatDistrictBenzie(cartelNpc.district)}
                      className="flex w-full items-center justify-center gap-2 rounded bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-40"
                    >
                      <Swords className="h-4 w-4" />
                      {dqInfo.canChallengeBoss
                        ? `${cartelNpc.name} besiegen ($${dqInfo.questDef.bossCombatCost} · +$${dqInfo.questDef.rewardCash} Belohnung)`
                        : `Voraussetzungen fehlen (${dqInfo.questDef.bossCombatCost}$ & Aufgaben)`}
                    </button>
                  )}
                </div>

                {activeChapter && (
                  <div className="rounded border border-zinc-800 bg-zinc-900 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-300">{activeChapter.title}</span>
                      <span className="font-mono-num text-zinc-400">
                        {Math.min(
                          getStoryChapterProgress(state, activeChapter),
                          activeChapter.targetValue
                        )}{' '}
                        / {activeChapter.targetValue}
                      </span>
                    </div>
                    <p className="text-zinc-300">{activeChapter.objectiveLabel}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    onClick={() => onCartelAction(cartelNpc.id, 'talk')}
                    className="flex items-center justify-between rounded border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800"
                  >
                    <span>Lagebericht & Respekt erweisen</span>
                    <span className="font-mono-num text-emerald-400">
                      {!state.stats.talkedToBenzie ? 'Story-Kapitel 1 + $250' : '+4 Benzie-Ruf'}
                    </span>
                  </button>

                  <button
                    disabled={state.cash < 300}
                    onClick={() => onCartelAction(cartelNpc.id, 'tribute')}
                    className="flex items-center justify-between rounded bg-red-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
                  >
                    <span>Kartell-Tribut entrichten ($300)</span>
                    <span className="font-mono-num text-amber-300">+12 Ruf · +8% Einfluss</span>
                  </button>

                  <button
                    disabled={carriedProducts.length === 0}
                    onClick={() => onCartelAction(cartelNpc.id, 'deliver_pack')}
                    className="flex items-center justify-between rounded bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    <span>
                      {carriedProducts.length > 0
                        ? `Kartell-Paket liefern (1x ${carriedProducts[0].item.name})`
                        : 'Kartell-Paket liefern (Keine Ware im Rucksack)'}
                    </span>
                    <span className="font-mono-num text-amber-200">+Cash & +18 Ruf</span>
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
