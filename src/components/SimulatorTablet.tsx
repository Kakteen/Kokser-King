import React from 'react';
import {
  X,
  Briefcase,
  Package,
  ShoppingBag,
  Map as MapIcon,
  ClipboardList,
  Save,
  RotateCcw,
  Volume2,
  VolumeX,
  Clock,
  Skull,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  BENZIE_STORY_CHAPTERS,
  DISTRICTS,
  DISTRICT_ORDER,
  FACTIONS,
  ITEMS,
  MISSIONS,
  NPC_CUSTOMERS,
  PROPERTIES,
  RECIPES,
  SUPPLIERS,
  UPGRADES,
  getBackpackCapacity,
  getBackpackCount,
  getBenzieRankTitle,
  getRankTitle,
  xpForLevel,
} from '../game/gameData';
import {
  getActiveScheduleSlot,
  getDistrictProgressInfo,
  getMissionProgress,
  getOwnedPropertyTotalIncome,
  getStoryChapterProgress,
  getUnlockedDistrictCount,
} from '../game/gameLogic';
import { DistrictId, FactionId, GameState, MinimapEntity } from '../game/types';
import { CityMapPanel } from './CityMapPanel';

export type TabletTab = 'orders' | 'factions' | 'empire' | 'inventory' | 'shop' | 'map';

interface SimulatorTabletProps {
  activeTab: TabletTab;
  setActiveTab: (tab: TabletTab) => void;
  state: GameState;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  currentDistrict: DistrictId;
  minimapEntities: MinimapEntity[];
  timeScale: number;
  setTimeScale: (scale: number) => void;
  onClose: () => void;
  onBuyProperty: (propertyId: string) => void;
  onBuyUpgrade: (upgradeId: string) => void;
  onBuyWholesale: (itemId: string, qty: number, surcharge: number) => void;
  onStartCraft: (propertyId: string, recipeId: string) => void;
  onHireStaff: (propertyId: string, role: 'dealer' | 'chemist') => void;
  onLaunderCash: (propertyId: string, amount: number) => void;
  onTerritoryCampaign: (districtId: DistrictId, mode: 'player' | 'benzie') => void;
  onManualSave: () => void;
  onResetSave: () => void;
  onToggleSound: () => void;
  onFastTravel: (x: number, z: number) => void;
}

export const SimulatorTablet: React.FC<SimulatorTabletProps> = ({
  activeTab,
  setActiveTab,
  state,
  playerX,
  playerZ,
  playerYaw,
  currentDistrict,
  minimapEntities,
  timeScale,
  setTimeScale,
  onClose,
  onBuyProperty,
  onBuyUpgrade,
  onBuyWholesale,
  onStartCraft,
  onHireStaff,
  onLaunderCash,
  onTerritoryCampaign,
  onManualSave,
  onResetSave,
  onToggleSound,
  onFastTravel,
}) => {
  const backpackUsed = getBackpackCount(state.backpack);
  const backpackCap = getBackpackCapacity(state);
  const { passiveIncome, dealerIncome, territoryTribute } = getOwnedPropertyTotalIncome(state);
  const activeMission = MISSIONS[state.activeMissionIndex];

  const tabs: { id: TabletTab; label: string; icon: React.ReactNode }[] = [
    { id: 'orders', label: 'Aufträge & NPCs', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'factions', label: 'Benzie-Kartell & Gebiete', icon: <Skull className="h-4 w-4" /> },
    { id: 'empire', label: 'Geschäfte', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'inventory', label: 'Produktion & Lager', icon: <Package className="h-4 w-4" /> },
    { id: 'shop', label: 'Shop & Upgrades', icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'map', label: 'Stadtkarte & System', icon: <MapIcon className="h-4 w-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl">
        {/* Top Tablet Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 bg-zinc-900 px-5 py-3">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-lg font-bold tracking-wide text-white">
              SyndicatOS Tablet
            </h2>
            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span>
                Bargeld <strong className="font-mono-num text-emerald-400">${state.cash.toLocaleString('de-DE')}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Bank <strong className="font-mono-num text-sky-400">${state.bank.toLocaleString('de-DE')}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Level <strong className="font-mono-num text-amber-400">{state.level}</strong> ({getRankTitle(state.level)})
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <X className="h-3.5 w-3.5" />
            Zurück ins Spiel (Tab)
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1 border-b border-zinc-800 bg-zinc-900/60 px-5 py-2 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* TAB 1: MISSIONS, ORDERS & NPC SCHEDULES */}
          {activeTab === 'orders' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <h3 className="font-display text-base font-bold text-zinc-100">Aktuelle Hauptmission</h3>
                {activeMission ? (
                  <div className="rounded-lg border border-emerald-700/60 bg-zinc-900 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-emerald-400">{activeMission.title}</span>
                      <span className="font-mono-num text-xs text-amber-400">
                        +${activeMission.rewardCash} · +{activeMission.rewardXp} XP
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-300">{activeMission.description}</p>
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-zinc-400">
                        <span>Fortschritt</span>
                        <span className="font-mono-num">
                          {Math.min(getMissionProgress(state, activeMission), activeMission.targetValue)} /{' '}
                          {activeMission.targetValue}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded bg-zinc-800">
                        <div
                          className="h-full bg-emerald-500"
                          style={{
                            width: `${Math.min(
                              100,
                              (getMissionProgress(state, activeMission) / activeMission.targetValue) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-emerald-600/50 bg-zinc-900 p-4 text-sm text-emerald-400">
                    Alle Story-Meilensteine abgeschlossen! Du beherrschst die Stadt.
                  </div>
                )}

                <h3 className="font-display pt-2 text-base font-bold text-zinc-100">
                  Offene Lieferaufträge ({state.orders.length})
                </h3>
                {state.orders.length === 0 ? (
                  <div className="rounded border border-zinc-800 bg-zinc-900 p-4 text-xs text-zinc-400">
                    Keine offenen Aufträge. Neue Anfragen treffen laufend ein.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {state.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 p-3.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-zinc-100">
                            {ord.npcName} · {DISTRICTS[ord.district].name}
                          </div>
                          <div className="mt-0.5 text-zinc-400">
                            Bestellung: <span className="text-emerald-400">{ord.quantity}x {ITEMS[ord.itemId]?.name}</span>
                          </div>
                          <div className="font-mono-num mt-1 font-bold text-amber-400">
                            Payout: ${ord.offerTotal}
                          </div>
                        </div>
                        <div className="text-right text-zinc-400">
                          <div>Treffpunkt auf Karte</div>
                          <div className="font-mono-num text-zinc-300">
                            ({Math.round(ord.pickupX)}, {Math.round(ord.pickupZ)})
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-base font-bold text-zinc-100">
                  Kunden & Tagesabläufe ({Math.floor(state.timeOfDay).toString().padStart(2, '0')}:
                  {Math.floor((state.timeOfDay % 1) * 60).toString().padStart(2, '0')})
                </h3>
                <div className="space-y-2">
                  {NPC_CUSTOMERS.map((npc) => {
                    const slot = getActiveScheduleSlot(npc, state.timeOfDay);
                    return (
                      <div
                        key={npc.id}
                        className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-zinc-100">
                            {npc.name} <span className="text-zinc-500">· {npc.role}</span>
                          </div>
                          <div className="text-zinc-400">
                            Aktiv: <span className="text-zinc-200">{slot.activity}</span> · Mag{' '}
                            <span className="text-emerald-400">{ITEMS[npc.preferredItemId]?.name}</span>
                          </div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="text-amber-400">{state.npcLoyalty[npc.id] ?? npc.loyalty}% Treue</div>
                          <div className="text-zinc-500">{DISTRICTS[npc.district].name}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BENZIE-KARTELL, STORY & GEBIETE */}
          {activeTab === 'factions' && (
            <div className="space-y-6">
              {/* Benzie Reputation & Factions Header */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="rounded-xl border border-red-800/70 bg-gradient-to-br from-red-950/60 to-zinc-900 p-4 space-y-3 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display flex items-center gap-2 text-base font-bold text-white">
                      <Skull className="h-4 w-4 text-red-400" />
                      Das Benzie-Kartell
                    </h3>
                    <span className="rounded bg-red-900/70 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                      {getBenzieRankTitle(state.benzieRep)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {FACTIONS.benzie.description} Hauptquartier im{' '}
                    <strong className="text-red-300">Benzie-Viertel (Südosten)</strong>.
                  </p>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Kartell-Ruf</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        {state.benzieRep >= 0 ? `+${state.benzieRep}` : state.benzieRep} / 100
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full bg-red-500"
                        style={{
                          width: `${Math.max(0, Math.min(100, Math.round(((state.benzieRep + 100) / 200) * 100)))}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Tipp: Sprich mit Rico „Viper“ Benzie in Downtown (-71, -188), um Story-Kapitel 1 zu starten.
                  </div>
                </div>

                {/* Faction Relations */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:col-span-7">
                  {(['benzie', 'westside_crew', 'dock_syndicate'] as FactionId[]).map((fid) => {
                    const f = FACTIONS[fid];
                    const rel = state.factionRelations[fid] ?? 0;
                    return (
                      <div
                        key={fid}
                        className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 text-xs space-y-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white">{f.name}</span>
                            <span
                              style={{ backgroundColor: f.color }}
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                            />
                          </div>
                          <div className="mt-0.5 text-[11px] text-zinc-400">Boss: {f.leader}</div>
                          <p className="mt-2 text-[11px] leading-snug text-zinc-300">{f.description}</p>
                        </div>
                        <div className="border-t border-zinc-800 pt-2">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-zinc-400">Beziehung</span>
                            <span
                              className={`font-mono-num font-bold ${
                                rel >= 20
                                  ? 'text-emerald-400'
                                  : rel < 0
                                    ? 'text-red-400'
                                    : 'text-amber-300'
                              }`}
                            >
                              {rel >= 0 ? `+${rel}` : rel}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Benzie Story Chapters */}
              <div className="space-y-2.5">
                <h3 className="font-display text-base font-bold text-white">
                  Benzie-Kartell Story-Kapitel ({state.completedStoryChapters.length}/{BENZIE_STORY_CHAPTERS.length})
                </h3>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                  {BENZIE_STORY_CHAPTERS.map((chap) => {
                    const done = state.completedStoryChapters.includes(chap.chapter);
                    const isCurrent = state.benzieStoryChapter === chap.chapter;
                    const prog = getStoryChapterProgress(state, chap);
                    const pct = done
                      ? 100
                      : Math.min(100, Math.round((prog / chap.targetValue) * 100));
                    return (
                      <div
                        key={chap.chapter}
                        className={`rounded-lg border p-3 text-xs space-y-2 ${
                          done
                            ? 'border-emerald-700/60 bg-emerald-950/20'
                            : isCurrent
                              ? 'border-red-600/80 bg-zinc-900'
                              : 'border-zinc-800 bg-zinc-900/50 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{chap.title}</span>
                          <span className="font-mono-num text-[11px] text-amber-300">
                            +${chap.rewardCash} · +{chap.rewardRep} Ruf
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-zinc-300">{chap.description}</p>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-zinc-400">
                            <span>{chap.objectiveLabel}</span>
                            <span className="font-mono-num text-zinc-200">
                              {done ? 'Abgeschlossen' : `${Math.min(prog, chap.targetValue)}/${chap.targetValue}`}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded bg-zinc-800">
                            <div
                              className={`h-full ${done ? 'bg-emerald-500' : 'bg-red-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 8 Districts Progress Overview */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-white">
                    Stadtgebiete & Fortschritt ({getUnlockedDistrictCount(state)} / {DISTRICT_ORDER.length} freigeschaltet)
                  </h3>
                  <button
                    onClick={() => setActiveTab('map')}
                    className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Auf großer Stadtkarte öffnen
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-4">
                  {DISTRICT_ORDER.map((id) => {
                    const def = DISTRICTS[id];
                    const tc = state.territoryControl[id];
                    const prog = getDistrictProgressInfo(state, id);
                    const owner = FACTIONS[tc.dominantFaction];
                    return (
                      <div
                        key={id}
                        className={`rounded-lg border p-3 text-xs space-y-2 ${
                          prog.unlocked
                            ? 'border-zinc-700 bg-zinc-900'
                            : 'border-zinc-800 bg-zinc-950/90'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-white">{def.name}</span>
                          {prog.unlocked ? (
                            <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 text-red-400" />
                          )}
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            prog.unlocked ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {prog.statusLabel}
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded bg-zinc-800">
                          <div
                            className={`h-full ${prog.unlocked ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            style={{ width: `${prog.progressPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between pt-0.5 text-[11px] text-zinc-400">
                          <span>Kontrolle:</span>
                          <span style={{ color: owner.color }} className="font-semibold">
                            {owner.shortName} ({tc.influences[tc.dominantFaction as 'player'] ?? 0}%)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BUSINESSES & EMPIRE */}
          {activeTab === 'empire' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-xs">
                <div>
                  <span className="text-zinc-400">Passiver Geschäftsumsatz pro Tag:</span>{' '}
                  <strong className="font-mono-num text-emerald-400">+${passiveIncome.toLocaleString('de-DE')}</strong>
                </div>
                <div>
                  <span className="text-zinc-400">Dealer- & Gebiets-Tribut:</span>{' '}
                  <strong className="font-mono-num text-amber-400">
                    +${(dealerIncome + territoryTribute).toLocaleString('de-DE')}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-400">Immobilien im Besitz:</span>{' '}
                  <strong className="font-mono-num text-white">
                    {Object.values(state.properties).filter((p) => p.owned).length} / {PROPERTIES.length}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {PROPERTIES.map((prop) => {
                  const ownedState = state.properties[prop.id];
                  const owned = ownedState?.owned;
                  const districtUnlocked = Boolean(state.territoryControl[prop.district]?.unlocked);
                  const canAfford = districtUnlocked && state.bank >= prop.price && state.level >= prop.minLevel;
                  return (
                    <div
                      key={prop.id}
                      className={`flex flex-col justify-between rounded-lg border p-4 space-y-3 ${
                        owned
                          ? 'border-emerald-700/70 bg-zinc-900'
                          : 'border-zinc-800 bg-zinc-900/60'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <h4 className="font-display text-sm font-bold text-white">{prop.name}</h4>
                          <span className="text-xs font-medium text-zinc-400">
                            {DISTRICTS[prop.district].name}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400">{prop.description}</p>
                        <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
                          <div className="rounded bg-zinc-950 p-2">
                            <div className="text-zinc-500">Tagesumsatz</div>
                            <div className="font-mono-num font-semibold text-emerald-400">
                              ${prop.dailyIncome}
                            </div>
                          </div>
                          <div className="rounded bg-zinc-950 p-2">
                            <div className="text-zinc-500">Wäsche-Limit</div>
                            <div className="font-mono-num font-semibold text-amber-400">
                              ${prop.dailyLaunderCap}
                            </div>
                          </div>
                          <div className="rounded bg-zinc-950 p-2">
                            <div className="text-zinc-500">Lager / Bänke</div>
                            <div className="font-mono-num font-semibold text-zinc-200">
                              {prop.storageCapacity} / {prop.workbenches}
                            </div>
                          </div>
                        </div>
                      </div>

                      {!owned ? (
                        <button
                          disabled={!canAfford}
                          onClick={() => onBuyProperty(prop.id)}
                          className="w-full rounded bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                        >
                          {!districtUnlocked
                            ? `Gebiet ${DISTRICTS[prop.district].name} gesperrt`
                            : state.level < prop.minLevel
                              ? `Freigeschaltet ab Level ${prop.minLevel}`
                              : `Kaufen für $${prop.price.toLocaleString('de-DE')} (Bank)`}
                        </button>
                      ) : (
                        <div className="space-y-2 border-t border-zinc-800 pt-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-zinc-400">
                              Personal ({ownedState.staffDealers + ownedState.staffChemists}/{prop.maxStaff})
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                disabled={
                                  state.bank < 650 ||
                                  ownedState.staffDealers + ownedState.staffChemists >= prop.maxStaff
                                }
                                onClick={() => onHireStaff(prop.id, 'dealer')}
                                className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 disabled:opacity-40"
                              >
                                +Dealer ($650)
                              </button>
                              <button
                                disabled={
                                  state.bank < 850 ||
                                  ownedState.staffDealers + ownedState.staffChemists >= prop.maxStaff
                                }
                                onClick={() => onHireStaff(prop.id, 'chemist')}
                                className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 disabled:opacity-40"
                              >
                                +Chemiker ($850)
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              disabled={
                                state.cash < 200 ||
                                ownedState.launderedToday + 200 > prop.dailyLaunderCap
                              }
                              onClick={() => onLaunderCash(prop.id, 200)}
                              className="flex-1 rounded bg-amber-600/90 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-500 disabled:opacity-40"
                            >
                              $200 waschen ({ownedState.launderedToday}/{prop.dailyLaunderCap})
                            </button>
                            <button
                              onClick={() => {
                                onFastTravel(prop.doorPos.x, prop.doorPos.z);
                                onClose();
                              }}
                              className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 hover:bg-zinc-700"
                            >
                              Hinreisen
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: PRODUCTION & INVENTORY */}
          {activeTab === 'inventory' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-white">Rucksack-Inventar</h3>
                  <span className="font-mono-num text-xs text-zinc-400">
                    {backpackUsed} / {backpackCap} Plätze belegt
                  </span>
                </div>
                <div className="space-y-2">
                  {Object.keys(ITEMS).map((id) => {
                    const qty = state.backpack[id] ?? 0;
                    if (qty === 0) return null;
                    const item = ITEMS[id];
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">{item.name}</div>
                          <div className="text-zinc-400">{item.description}</div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="text-sm font-bold text-emerald-400">{qty}x</div>
                          {item.category === 'product' && (
                            <div className="text-zinc-400">~${item.baseStreetPrice}/Stk</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {backpackUsed === 0 && (
                    <div className="rounded border border-zinc-800 bg-zinc-900 p-4 text-xs text-zinc-400">
                      Dein Rucksack ist leer.
                    </div>
                  )}
                </div>

                <h3 className="font-display pt-2 text-base font-bold text-white">
                  Laufende Produktion ({state.activeBatches.length})
                </h3>
                {state.activeBatches.length === 0 ? (
                  <div className="rounded border border-zinc-800 bg-zinc-900 p-4 text-xs text-zinc-400">
                    Keine laufenden Chargen. Starte rechts eine Verarbeitung in einem deiner Labore.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {state.activeBatches.map((batch) => {
                      const elapsed = (Date.now() - batch.startedAt) / 1000;
                      const pct = Math.min(100, Math.round((elapsed / batch.durationSec) * 100));
                      return (
                        <div
                          key={batch.id}
                          className="rounded border border-zinc-800 bg-zinc-900 p-3 text-xs space-y-1.5"
                        >
                          <div className="flex justify-between">
                            <span className="font-semibold text-emerald-400">
                              {batch.outputQty}x {ITEMS[batch.outputItemId]?.name}
                            </span>
                            <span className="font-mono-num text-zinc-300">{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded bg-zinc-800">
                            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-base font-bold text-white">
                  Schnell-Verarbeitung (Garage / Labore)
                </h3>
                {RECIPES.map((rec) => {
                  const firstOwned = PROPERTIES.find((p) => {
                    const st = state.properties[p.id];
                    if (!st?.owned) return false;
                    const active = state.activeBatches.filter((b) => b.propertyId === p.id).length;
                    return active < p.workbenches;
                  });
                  const has1 = (state.backpack[rec.inputItemId] ?? 0) >= rec.inputQty;
                  const has2 =
                    !rec.secondaryItemId ||
                    (state.backpack[rec.secondaryItemId] ?? 0) >= (rec.secondaryQty ?? 1);
                  const locked = state.level < rec.minLevel;
                  const canCraft = Boolean(firstOwned) && !locked && has1 && has2;
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 p-3.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{rec.name}</div>
                        <div className="mt-0.5 text-zinc-400">
                          Benötigt: {rec.inputQty}x {ITEMS[rec.inputItemId]?.name}
                          {rec.secondaryItemId
                            ? ` + ${rec.secondaryQty}x ${ITEMS[rec.secondaryItemId]?.name}`
                            : ''}
                        </div>
                        <div className="mt-0.5 text-emerald-400">
                          Ertrag: {rec.outputQty}x {ITEMS[rec.outputItemId]?.name} · +{rec.xpReward} XP
                        </div>
                      </div>
                      <button
                        disabled={!canCraft}
                        onClick={() => firstOwned && onStartCraft(firstOwned.id, rec.id)}
                        className="rounded bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        {locked ? `Level ${rec.minLevel}` : firstOwned ? 'Starten' : 'Bänke voll'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: SHOP & UPGRADES */}
          {activeTab === 'shop' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="font-display text-base font-bold text-white">Imperium-Upgrades (Bankkonto)</h3>
                {UPGRADES.map((upg) => {
                  const rank = state.upgrades[upg.id] ?? 0;
                  const maxed = rank >= upg.maxRank;
                  const nextPrice = Math.round(upg.price * Math.pow(1.45, rank));
                  const locked = state.level < upg.minLevel;
                  return (
                    <div
                      key={upg.id}
                      className="flex items-center justify-between gap-3 rounded border border-zinc-800 bg-zinc-900 p-3.5 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">{upg.name}</span>
                          <span className="font-mono-num text-amber-400">
                            Stufe {rank}/{upg.maxRank}
                          </span>
                        </div>
                        <p className="mt-0.5 text-zinc-400">{upg.description}</p>
                        <div className="mt-1 text-emerald-400">{upg.effectLabel}</div>
                      </div>
                      <button
                        disabled={maxed || locked || state.bank < nextPrice}
                        onClick={() => onBuyUpgrade(upg.id)}
                        className="shrink-0 rounded bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        {maxed
                          ? 'Max'
                          : locked
                            ? `Lvl ${upg.minLevel}`
                            : `$${nextPrice.toLocaleString('de-DE')}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-base font-bold text-white">
                  Schwarzmarkt-Kurier (Direktlieferung +15% Gebühr)
                </h3>
                <p className="text-xs text-zinc-400">
                  Bestelle Rohstoffe direkt in deinen Rucksack (Bargeld), oder kaufe vor Ort bei{' '}
                  {SUPPLIERS.map((s) => s.name).join(' / ')} zum Normalpreis.
                </p>
                {Object.values(ITEMS)
                  .filter((i) => i.buyPrice > 0)
                  .map((item) => {
                    const deliveryPrice = Math.round(item.buyPrice * 1.15);
                    const locked = state.level < item.minLevel;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900 p-3.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">{item.name}</div>
                          <div className="text-zinc-400">{item.description}</div>
                          <div className="font-mono-num mt-1 text-amber-400">
                            ${deliveryPrice} / Stück (inkl. Kurier)
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            disabled={locked || state.cash < deliveryPrice || backpackUsed >= backpackCap}
                            onClick={() => onBuyWholesale(item.id, 1, 0.15)}
                            className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 hover:bg-zinc-700 disabled:opacity-40"
                          >
                            +1
                          </button>
                          <button
                            disabled={locked || state.cash < deliveryPrice * 5 || backpackUsed + 5 > backpackCap}
                            onClick={() => onBuyWholesale(item.id, 5, 0.15)}
                            className="rounded bg-amber-600 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-500 disabled:opacity-40"
                          >
                            +5
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 6: INTERACTIVE CITY MAP & SYSTEM */}
          {activeTab === 'map' && (
            <div className="space-y-5">
              <CityMapPanel
                state={state}
                playerX={playerX}
                playerZ={playerZ}
                playerYaw={playerYaw}
                currentDistrict={currentDistrict}
                minimapEntities={minimapEntities}
                onFastTravel={onFastTravel}
                onTerritoryCampaign={onTerritoryCampaign}
                onCloseTablet={onClose}
              />

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-xs">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 text-zinc-300">
                    <Clock className="h-3.5 w-3.5 text-amber-400" />
                    Tag-Nacht:
                  </span>
                  <div className="flex gap-1">
                    {[0, 1, 2.5].map((spd) => (
                      <button
                        key={spd}
                        onClick={() => setTimeScale(spd)}
                        className={`rounded px-2.5 py-1 font-mono-num ${
                          timeScale === spd
                            ? 'bg-emerald-600 text-white'
                            : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                        }`}
                      >
                        {spd === 0 ? 'Pause' : `${spd}x`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-zinc-400">
                  XP bis Level {state.level + 1}:{' '}
                  <span className="font-mono-num text-zinc-200">
                    {state.xp} / {xpForLevel(state.level)}
                  </span>{' '}
                  · Festnahmen: {state.stats.timesArrested}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={onManualSave}
                    className="flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Speichern
                  </button>
                  <button
                    onClick={onToggleSound}
                    className="flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    {state.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                    {state.soundEnabled ? 'Ton An' : 'Ton Aus'}
                  </button>
                  <button
                    onClick={onResetSave}
                    className="flex items-center gap-1.5 rounded border border-red-800/70 bg-red-950/60 px-3 py-1.5 font-medium text-red-300 hover:bg-red-900/60"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Neu starten
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
